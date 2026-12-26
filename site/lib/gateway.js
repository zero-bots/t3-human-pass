// The sandbox as a plain web API: `handler(request) -> response`, so it runs in Node, Hono, Next.js or a worker.
// Everything here is practice data. It never calls Terminal 3.
import { Engine, DAY } from "./engine.js";
import { ERRORS, YesperError } from "./errors.js";
import { newKeys, signReceipt, verifyReceipt, toSdJwt } from "./receipt.js";
import { sha256 } from "./sha256.js";
import { reviewRequest } from "./people.js";

const ISSUER = "sandbox-issuer";
export const SAMPLES = {
  ada: "Valid pass, score 82",
  bo: "Pass ran out yesterday",
  cy: "Pass was revoked",
  dee: "Never had a pass",
};
const random = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");

export function seed(engine, now) {
  engine.state.config.issuer = ISSUER;
  const issue = (user, at, x) => engine.call({ user, caller: ISSUER, now: at }, "issue", { human: true, has_pass: true, sources: ["zerobots"], salt: sha256("sample " + user), ...x });
  issue("ada", now - 5 * DAY, { score: 82, wallet_year: true });
  issue("bo", now - 31 * DAY, { score: 74 });
  issue("cy", now - 9 * DAY, { score: 60 }); engine.call({ user: "cy", caller: ISSUER, now: now - DAY }, "revoke");
  return engine;
}

export async function createGateway({ clock = () => Math.floor(Date.now() / 1000), webhooks = false, send = fetch, perMinute = 120, maxKeys = 5000 } = {}) {
  const engine = seed(new Engine(), clock()), keys = await newKeys(), started = clock();
  const apps = new Map(), requests = new Map(), sealed = new Map(), hits = new Map(), presence = new Map(), reports = new Map(), askedBy = new Map(), guardians = new Map();
  const fail = (code, detail) => { throw new YesperError(code, detail); };
  const person = (id) => (Object.hasOwn(SAMPLES, id) ? id : fail("not_found", `No sample person called ${String(id).slice(0, 40)}.`));
  const slow = (k, max) => { const m = Math.floor(clock() / 60), h = hits.get(k); if (h?.m === m) { if (++h.n > max) fail("rate_limited"); } else { if (hits.size > 20000) hits.clear(); hits.set(k, { m, n: 1 }); } };
  const appOf = (req) => { const a = apps.get((req.headers.get("authorization") || "").replace(/^Bearer /, "")); if (!a) fail("bad_key"); slow(a.id, perMinute); return a; };

  async function emit(type, user) {
    if (!webhooks) return;
    for (const a of apps.values()) if (a.hook && a.people.has(user)) {
      const body = JSON.stringify({ type, at: clock(), visitor: sha256(`event|${a.id}|${user}`).slice(0, 24) });
      send(a.hook, { method: "POST", headers: { "content-type": "application/json", "yesper-signature": sha256(`${a.secret}|${body}`) }, body }).catch(() => { a.failed++; });
    }
  }
  async function ask(app, b) {
    const { user, ...question } = b, t0 = performance.now(), out = engine.call({ user: person(user), caller: app.id, now: clock() }, "check", question);
    app.people.add(user); app.asked++; if (out.refused) app.refused[out.refused] = (app.refused[out.refused] || 0) + 1; else if (out.ok) app.yes++;
    app.ms.push(performance.now() - t0); if (app.ms.length > 200) app.ms.shift();
    if (out.receipt) { if (askedBy.size > 5000) askedBy.delete(askedBy.keys().next().value); askedBy.set(out.receipt.digest, user); }
    const token = out.receipt ? await signReceipt(out.receipt, out.visitor, keys.privateJwk) : null;
    return { ok: out.ok, answers: out.answers, ...(out.refused ? { refused: out.refused } : {}), ...("visitor" in out ? { visitor: out.visitor } : {}), receipt: token };
  }

  const routes = {
    "POST /v1/keys": async (b, req) => {
      slow("keys:" + (req.headers.get("x-forwarded-for") || "").split(",")[0], 10);
      if (apps.size >= maxKeys) apps.delete(apps.keys().next().value);
      const key = "hp_test_" + random(), app = { id: "agent-" + random(4), name: String(b.name || "My agent").slice(0, 40), secret: random(), people: new Set(), asked: 0, yes: 0, refused: {}, ms: [], failed: 0, hook: null };
      apps.set(key, app); return { key, agent: app.id, signing_secret: app.secret };
    },
    "POST /v1/ask": async (b, req) => ask(appOf(req), b),
    // Only a count comes back, and never for a group so small that it points at someone.
    "POST /v1/ask-group": async (b, req) => {
      const app = appOf(req), list = Array.isArray(b.users) ? b.users.slice(0, 100) : []; if (new Set(list).size < 5) fail("group_too_small");
      let humans = 0; for (const u of new Set(list)) if (Object.hasOwn(SAMPLES, u) && (await ask(app, { user: u, place: b.place || "" })).ok) humans++;
      return { asked: new Set(list).size, humans };
    },
    // Two sides ask about each other. Neither learns anything unless both are human.
    "POST /v1/mutual": async (b, req) => {
      const app = appOf(req), [x, y] = [await ask(app, { user: b.a, place: b.place || "" }), await ask(app, { user: b.b, place: b.place || "" })];
      return { both: x.ok && y.ok };
    },
    // The answer is fixed now and can be read later.
    "POST /v1/sealed": async (b, req) => {
      const app = appOf(req), { open_at, ...q } = b; if (!Number.isInteger(open_at) || open_at <= clock() || open_at > clock() + 30 * DAY) fail("bad_input", "open_at must be a time in the next 30 days.");
      const id = random(8), answer = await ask(app, q), salt = random(); sealed.set(id, { app: app.id, open_at, answer, salt });
      return { id, open_at, commitment: sha256(`${salt}|${answer.ok}`) };
    },
    "GET /v1/sealed/:id": async (b, req, id) => {
      const s = sealed.get(id); if (!s || s.app !== appOf(req).id) fail("not_found");
      return clock() < s.open_at ? { open: false, open_at: s.open_at } : { open: true, ok: s.answer.ok, salt: s.salt };
    },
    "POST /v1/receipts/verify": async (b) => ({ valid: true, receipt: await verifyReceipt(b.receipt, keys.publicJwk, { place: b.place, nonce: b.nonce, now: clock() }) }),
    "POST /v1/receipts/sd-jwt": async (b) => {
      const r = await verifyReceipt(b.receipt, keys.publicJwk, { now: clock() }), v = await toSdJwt({ ...r, answers: Object.entries(r.answers).map(([k, x]) => `${k}=${x}`).join(",") }, keys.privateJwk);
      return { sd_jwt: v.present(...(Array.isArray(b.show) ? b.show : Object.keys(r.answers))) };
    },
    "GET /v1/public-key": async () => keys.publicJwk,
    "POST /v1/requests": async (b, req) => {
      const app = appOf(req), id = random(8), r = { user: person(b.user), agent: app.id, name: app.name, purpose: String(b.purpose || "").slice(0, 120), days: b.days ?? 30, per_day: b.per_day ?? 10, places: Array.isArray(b.places) ? b.places : [] };
      requests.set(id, { ...r, state: "waiting" }); return { id, state: "waiting", review: reviewRequest(r) };
    },
    "GET /v1/requests/:id": async (b, req, id) => { const r = requests.get(id); if (!r || r.agent !== appOf(req).id) fail("not_found"); return { id, state: r.state }; },
    // "Are you still there?" The person has two minutes to press yes.
    "POST /v1/presence": async (b, req) => {
      const app = appOf(req), user = person(b.user); if (!(await ask(app, { user, place: b.place || "" })).ok) return { state: "no" };
      const id = random(8), ends = clock() + 120; presence.set(id, { app: app.id, name: app.name, user, ends, state: "waiting" }); return { id, state: "waiting", ends };
    },
    "GET /v1/presence/:id": async (b, req, id) => {
      const p = presence.get(id); if (!p || p.app !== appOf(req).id) fail("not_found");
      return { state: p.state === "waiting" && clock() >= p.ends ? "no" : p.state };
    },
    // Reach the person behind an answer without learning who they are. Needs a receipt from that answer.
    "POST /v1/reports": async (b, req) => {
      const app = appOf(req), text = String(b.message || "").trim().slice(0, 500); if (!text) fail("bad_input", "Write a message.");
      const r = await verifyReceipt(b.receipt, keys.publicJwk, { now: clock() }), user = askedBy.get(r.digest); if (r.agent !== app.id || !user) fail("bad_receipt");
      const id = random(8); reports.set(id, { app: app.id, name: app.name, user, text, at: clock(), reply: null }); return { id, delivered: true };
    },
    "GET /v1/reports/:id": async (b, req, id) => { const r = reports.get(id); if (!r || r.app !== appOf(req).id) fail("not_found"); return { reply: r.reply }; },
    "GET /v1/usage": async (b, req) => {
      const a = appOf(req), ms = [...a.ms].sort((x, y) => x - y);
      return { agent: a.id, asked: a.asked, yes: a.yes, refused: a.refused, engine_ms_p95: ms.length ? +ms[Math.floor(ms.length * .95)].toFixed(2) : null, webhook_failures: a.failed };
    },
    "PUT /v1/webhook": async (b, req) => {
      const a = appOf(req); if (!webhooks) fail("bad_input", "Webhooks only run in your own sandbox (yesper sandbox).");
      if (b.url && !/^https?:\/\//.test(b.url)) fail("bad_input", "url must start with http."); a.hook = b.url || null; return { url: a.hook };
    },
    // What an outsider can learn about an agent. Never who, only whether.
    "GET /v1/agents/:id": async (b, req, id) => {
      const app = [...apps.values()].find((a) => a.id === id); if (!app) fail("not_found");
      const human = Object.entries(engine.state.policy).some(([u, p]) => p.agents[id]?.until > clock() && !p.agents[id].paused && !p.stopped && engine.state.pass[u]?.human && engine.state.pass[u].expires_at > clock());
      return { agent: id, name: app.name, human_behind: human };
    },
    "GET /v1/errors": async () => Object.fromEntries(Object.entries(ERRORS).map(([k, [why, fix]]) => [k, { why, fix }])),
    "GET /v1/status": async () => ({ mode: "sandbox", up_since: started, keys: apps.size, samples: SAMPLES }),
    // The sample person's own side.
    "POST /v1/me/:id": async (b, req, id) => {
      person(id); const ctx = { user: id, caller: id, now: clock() };
      if (b.answer_request) { const r = requests.get(b.answer_request); if (!r || r.user !== id || r.state !== "waiting") fail("not_found");
        if (b.allow && guardians.has(id)) { r.state = "waiting_guardian"; return { state: r.state }; }
        r.state = b.allow ? "allowed" : "refused"; return b.allow ? engine.call(ctx, "limit", { agent: r.agent, days: r.days, per_day: r.per_day, places: r.places }) : { state: r.state }; }
      // A trusted person can hold the second yes for new agents. They see the request, never the pass.
      if ("guardian" in b) { if (b.guardian === null) { if (guardians.has(id)) fail("owner_only", "Your guardian has to step down first."); } else { if (person(b.guardian) === id) fail("bad_input", "Pick someone else."); if (guardians.has(id)) fail("owner_only", "Your guardian has to step down first."); guardians.set(id, b.guardian); } return { guardian: guardians.get(id) ?? null }; }
      if (b.step_down) { if (guardians.get(person(b.step_down)) !== id) fail("not_found"); guardians.delete(b.step_down); return { guardian: null }; }
      if (b.guard_request) { const r = requests.get(b.guard_request); if (!r || r.state !== "waiting_guardian" || guardians.get(r.user) !== id) fail("not_found"); r.state = b.allow ? "allowed" : "refused"; if (b.allow) engine.call({ user: r.user, caller: r.user, now: clock() }, "limit", { agent: r.agent, days: r.days, per_day: r.per_day, places: r.places }); return { state: r.state }; }
      if (b.presence) { const p = presence.get(b.presence); if (!p || p.user !== id || p.state !== "waiting" || clock() >= p.ends) fail("not_found"); p.state = b.here ? "here" : "no"; return { state: p.state }; }
      if (b.reply_to) { const r = reports.get(b.reply_to); if (!r || r.user !== id) fail("not_found"); r.reply = String(b.text || "").slice(0, 500); return { sent: true }; }
      if (b.guest) return engine.call({ ...ctx, caller: ISSUER }, "issue", { human: true, score: 50, has_pass: false, days: 1, sources: ["zerobots"], salt: random(32) });
      if (b.forget) { const r = engine.call(ctx, "forget"); await emit("pass.deleted", id); return r; }
      if (b.revoke) { const r = engine.call({ ...ctx, caller: ISSUER }, "revoke"); await emit("pass.revoked", id); return r; }
      if (b.reset) { const now = clock(); for (const m of ["pass", "policy", "log"]) delete engine.state[m][id]; guardians.delete(id); const fresh = seed(new Engine(), now); if (fresh.state.pass[id]) engine.state.pass[id] = fresh.state.pass[id]; return { reset: true }; }
      if (b.limit) return engine.call(ctx, "limit", b.limit);
      return { ...engine.call(ctx, "overview"), presence: [...presence].filter(([, p]) => p.user === id && p.state === "waiting" && clock() < p.ends).map(([pid, p]) => ({ id: pid, name: p.name, ends: p.ends })), messages: [...reports].filter(([, r]) => r.user === id).map(([rid, r]) => ({ id: rid, name: r.name, text: r.text, at: r.at, reply: r.reply })), to_guard: [...requests].filter(([, r]) => r.state === "waiting_guardian" && guardians.get(r.user) === id).map(([rid, r]) => ({ id: rid, name: r.name, purpose: r.purpose, days: r.days, per_day: r.per_day })), requests: [...requests].filter(([, r]) => r.user === id && r.state === "waiting").map(([rid, r]) => ({ id: rid, ...r, review: reviewRequest(r) })) };
    },
  };

  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, PUT", "cache-control": "no-store", "yesper-mode": "sandbox" };
  return async function handler(req) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      const path = new URL(req.url).pathname.replace(/^\/api(?=\/v1)/, ""), id = path.split("/")[3];
      const route = routes[`${req.method} ${path}`] || routes[`${req.method} ${path.replace(/^(\/v1\/[^/]+)\/[^/]+$/, "$1/:id")}`]; if (!route) fail("not_found");
      let body = {};
      if (req.method !== "GET") { const raw = await req.text(); if (raw.length > 20000) fail("bad_input", "The body is too large."); try { body = raw ? JSON.parse(raw) : {}; } catch { fail("bad_input", "The body isn't JSON."); } if (!body || typeof body !== "object" || Array.isArray(body)) fail("bad_input", "The body must be an object."); }
      return Response.json(await route(body, req, id), { headers: cors });
    } catch (e) {
      const known = e.code && ERRORS[e.code]; if (!known) console.error(e);
      const code = known ? e.code : "server_error", status = { bad_key: 401, not_found: 404, rate_limited: 429, owner_only: 403 }[code] || (known ? 400 : 500);
      return Response.json({ error: { code, message: known ? e.message : "Something broke on our side.", fix: known ? ERRORS[code][1] : "Try again." } }, { status, headers: cors });
    }
  };
}
