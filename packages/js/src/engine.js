// Practice engine: the rules of contract/src/logic.rs in JavaScript, for the website, the
// sandbox server and tests. It never talks to Terminal 3. spec/vectors.json is replayed
// against both, so a rule changed in one place and not the other fails the tests.
import { sha256 as sha } from "./sha256.js";

export const VERSION = "0.2.0", DAY = 86400, PASS_DAYS = 30, RECEIPT_TTL = 600, LOG_KEEP = 50, MAX_AGENTS = 10;
export const LEVELS = [50, 70, 90], SOURCES = ["zerobots", "human_passport", "world_id", "self"];
const ISSUER_WAIT = 2 * DAY;

export class Refused extends Error {
  constructor(code, detail) { super(detail ? `${code}: ${detail}` : code); this.code = code; }
}
const no = (code, detail) => { throw new Refused(code, detail); };
const bad = (detail) => no("bad_input", detail);
const bytes = (s) => new TextEncoder().encode(s).length;
const uint = (v) => Number.isSafeInteger(v) && v >= 0;

// Same strictness as serde's deny_unknown_fields: unknown or mistyped fields are refused.
const is = {
  bool: (v) => typeof v === "boolean", uint, text: (v) => typeof v === "string",
  texts: (v) => Array.isArray(v) && v.every((x) => typeof x === "string"),
  hours: (v) => Array.isArray(v) && v.length === 2 && v.every(uint), any: () => true, object: (v) => !!v && typeof v === "object" && !Array.isArray(v),
};
function shape(v, fields, required = []) {
  if (!is.object(v)) bad("expected an object");
  for (const k of Object.keys(v)) if (!Object.hasOwn(fields, k)) bad(`unknown field ${k}`); else if (!is[fields[k]](v[k])) bad(`${k} has the wrong type`);
  for (const k of required) if (!Object.hasOwn(v, k)) bad(`missing field ${k}`);
  return v;
}
function short(field, text, max) { if (bytes(text) > max || /[|\n]/.test(text)) bad(`${field} must be up to ${max} bytes, without | or line breaks`); }

export class Engine {
  // `state` is plain JSON, so callers can keep it in localStorage or a file.
  constructor(state) { this.state = state || { pass: {}, policy: {}, log: {}, config: {} }; }

  // Runs one function. Like the host, a refused call leaves no trace in storage.
  call(ctx, fn, input = {}) {
    const before = JSON.stringify(this.state);
    try {
      const f = Object.hasOwn(FUNCTIONS, fn) ? FUNCTIONS[fn] : bad("unknown function");
      return JSON.parse(JSON.stringify(f(this.state, { user: null, caller: null, ...ctx }, input)));
    } catch (e) { this.state = JSON.parse(before); throw e; }
  }
}

const userOf = (c) => c.user ?? no("no_calling_user", "call through an authenticated T3N session");
const delegated = (c) => c.user != null && c.caller != null && c.user !== c.caller;
const ownerOf = (c) => (delegated(c) ? no("owner_only", "only the user can do this for themselves") : userOf(c));

function issuerWait(s, c) {
  const issuer = s.config.issuer ?? no("issuer_not_configured");
  if (c.caller !== issuer) no("not_issuer", "only the issuer service can do this");
  if (!delegated(c)) no("not_delegated", "the issuer must act for a user who granted it");
  if (s.config.issuer_seen?.[0] !== issuer) s.config.issuer_seen = [issuer, s.config.issuer_seen ? c.now + ISSUER_WAIT : c.now];
  const from = s.config.issuer_seen[1];
  return c.now < from ? { issued: false, revoked: false, waiting_until: from, custom: { pass_op: "issuer_waiting" } } : null;
}

const defaults = (now) => ({ until: now + PASS_DAYS * DAY, per_day: 10, once: false, paused: false, hours: null, places: [], parent: null, day: 0, used: 0, level: 0 });
const liveAgents = (p, now) => Object.values(p.agents).filter((r) => r.until > now).length;
const policyOf = (s, u) => structuredClone(s.policy[u] ?? { stopped: false, agents: {} });

function chainHas(p, from, wanted) {
  let at = from;
  for (let i = 0; i <= MAX_AGENTS; i++) { if (at == null) return false; if (at === wanted) return true; at = p.agents[at]?.parent; }
  return true;
}

// Why an agent may not ask right now, or null. Parents are checked too.
export function blocked(p, agent, place, level, now) {
  if (p.stopped) return "stopped";
  const today = Math.floor(now / DAY);
  let r = p.agents[agent], first = true;
  for (let i = 0; i <= MAX_AGENTS; i++) {
    if (!r) return first ? null : "parent_removed";
    if (r.until <= now) return first ? "permission_ended" : "parent_ended";
    if (r.paused) return first ? "paused" : "parent_paused";
    if (first) {
      if ((r.day === today ? r.used : 0) >= r.per_day) return "daily_limit";
      if (r.hours) { const [a, b] = r.hours, h = Math.floor((now % DAY) / 3600); if (!(a < b ? h >= a && h < b : h >= a || h < b)) return "outside_hours"; }
      if (r.places.length && !r.places.includes(place)) return "place_not_allowed";
      if (level != null && r.day === today && r.level !== 0 && r.level !== level) return "score_probing";
    }
    if (!r.parent) return null;
    r = p.agents[r.parent]; first = false;
  }
  return "parent_removed";
}

// No pass, or an expired one, answers false to everything asked.
export function evaluate(pass, rules, now) {
  const p = pass && pass.expires_at > now ? pass : null, out = {}, put = (k, f) => { out[k] = p ? f() : false; };
  if (rules.has_pass != null) put("has_pass", () => p.has_pass === rules.has_pass);
  if (rules.min_age_days != null) put("min_age_days", () => (p.since || p.issued_at) + rules.min_age_days * DAY <= now);
  if (rules.min_days_left != null) put("min_days_left", () => p.expires_at >= now + rules.min_days_left * DAY);
  if (rules.min_score != null) put("min_score", () => p.human && p.score >= rules.min_score);
  if (rules.source != null) put("source", () => p.sources.includes(rules.source));
  put("verified_human", () => p.human);
  if (rules.wallet_year != null) put("wallet_year", () => p.wallet_year === rules.wallet_year);
  return out;
}

export function combine(e, a, depth = 0) {
  if (depth > 6) bad("when is nested too deeply");
  if (typeof e === "string") return Object.hasOwn(a, e) ? a[e] : bad(`when uses ${e}, which was not asked`);
  if (!is.object(e) || Object.keys(e).length !== 1) bad("when must be a name, all, any or not");
  const [k, v] = Object.entries(e)[0];
  if (k === "not") return !combine(v, a, depth + 1);
  if (!Array.isArray(v) || !v.length || v.length > 10) bad("all and any need 1-10 items");
  const r = v.map((x) => combine(x, a, depth + 1));
  return k === "all" ? r.every(Boolean) : k === "any" ? r.some(Boolean) : bad("when must be a name, all, any or not");
}

export const receiptDigest = (r) => sha(`receipt|1|${r.agent}|${r.place}|${r.purpose}|${r.nonce}|${r.answers}|${r.ok}|${r.expires}`);
export const entryHash = (e) => sha(`log|${e.n}|${e.at}|${e.agent}|${e.place}|${e.purpose}|${e.result}|${e.prev}`);

// The first entry of a trimmed log points at one that is gone, so checking starts from there.
export function logIntact(log) { return log.every((e, i) => e.hash === entryHash(e) && (i === 0 || e.prev === log[i - 1].hash)); }

const RULES = { min_score: "uint", has_pass: "bool", min_days_left: "uint", min_age_days: "uint", source: "text", wallet_year: "bool" };
const dropNull = (o) => (is.object(o) ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)) : o);

const FUNCTIONS = {
  issue(s, c, input) {
    const wait = issuerWait(s, c); if (wait) return wait;
    const u = userOf(c), i = shape(dropNull(input), { human: "bool", score: "uint", has_pass: "bool", sources: "texts", wallet_year: "bool", salt: "text", days: "uint" }, ["human", "score", "has_pass"]);
    if (i.score > 100) bad("score must be 0-100");
    if ((i.sources || []).some((x) => !SOURCES.includes(x))) bad("unknown source");
    if (i.salt && !/^[0-9a-f]{64}$/i.test(i.salt)) bad("salt must be 32 bytes of hex");
    const days = i.days ?? PASS_DAYS; if (!days || days > PASS_DAYS) bad("days must be 1-30");
    const old = s.pass[u];
    s.pass[u] = {
      human: i.human, score: i.score, has_pass: i.has_pass, issued_at: c.now, expires_at: c.now + days * DAY,
      since: old ? old.since || old.issued_at : c.now, sources: i.sources || [], wallet_year: i.wallet_year || false, salt: old?.salt || i.salt || "",
    };
    return { issued: true, renewed: !!old, expires_at: s.pass[u].expires_at, custom: { pass_op: "issue", human: String(i.human) } };
  },
  revoke(s, c) {
    const wait = issuerWait(s, c); if (wait) return wait;
    const u = userOf(c), had = u in s.pass; delete s.pass[u];
    return { revoked: had, custom: { pass_op: "revoke" } };
  },
  forget(s, c) {
    const u = ownerOf(c), had = u in s.pass; delete s.pass[u]; delete s.policy[u]; delete s.log[u];
    return { deleted: had, custom: { pass_op: "forget" } };
  },
  limit(s, c, input) {
    const u = ownerOf(c), p = policyOf(s, u);
    const i = shape(dropNull(input), { stopped: "bool", agent: "text", remove: "bool", days: "uint", per_day: "uint", once: "bool", paused: "bool", hours: "hours", places: "texts", parent: "text" });
    if (i.stopped != null) p.stopped = i.stopped;
    if (i.agent != null) {
      short("agent", i.agent, 80);
      if (i.remove) p.agents[i.agent] = { ...(p.agents[i.agent] ?? defaults(c.now)), until: 0 };
      else {
        const known = p.agents[i.agent]?.until > c.now ? p.agents[i.agent] : null;
        if (!known && liveAgents(p, c.now) >= MAX_AGENTS) no("too_many_agents", "remove one first");
        const r = known ?? defaults(c.now);
        if (i.days != null) { if (!i.days || i.days > PASS_DAYS) bad("days must be 1-30"); r.until = c.now + i.days * DAY; }
        if (i.per_day != null) { if (!i.per_day || i.per_day > 1000) bad("per_day must be 1-1000"); r.per_day = i.per_day; }
        if (i.once != null) r.once = i.once;
        if (i.paused != null) r.paused = i.paused;
        if (i.hours) { const [a, b] = i.hours; if (a > 23 || b > 24) bad("hours must be 0-24"); r.hours = a === b ? null : [a, b]; }
        if (i.places) { if (i.places.length > 20) bad("at most 20 places"); i.places.forEach((x) => short("place", x, 80)); r.places = i.places; }
        if (i.parent != null) {
          if (i.parent && (i.parent === i.agent || !(i.parent in p.agents) || chainHas(p, i.parent, i.agent))) bad("parent must be another agent you allowed");
          r.parent = i.parent || null;
        }
        p.agents[i.agent] = r;
      }
    }
    s.policy[u] = p;
    return { saved: true, stopped: p.stopped, agents: p.agents, custom: { pass_op: "limit" } };
  },
  check(s, c, input) {
    const u = userOf(c), today = Math.floor(c.now / DAY);
    const q = { rules: {}, when: null, purpose: "", place: "", nonce: "", visitor: false, ...shape(input, { rules: "object", when: "any", purpose: "text", place: "text", nonce: "text", visitor: "bool" }) };
    q.rules = shape(dropNull(q.rules), RULES);
    short("purpose", q.purpose, 120); short("place", q.place, 80); short("nonce", q.nonce, 80);
    if (q.rules.min_score != null && !LEVELS.includes(q.rules.min_score)) bad("min_score must be 50, 70 or 90");
    if ((q.rules.min_days_left || 0) > PASS_DAYS || (q.rules.min_age_days || 0) > 3650) bad("too many days");
    if (q.rules.source != null && !SOURCES.includes(q.rules.source)) bad("unknown source");
    if (q.visitor && !q.place) bad("visitor needs a place");
    const agent = delegated(c) ? c.caller : ""; let refused = null;
    if (agent) {
      const p = policyOf(s, u);
      if (!p.agents[agent]) { if (liveAgents(p, c.now) >= MAX_AGENTS) no("too_many_agents", "remove one first"); p.agents[agent] = defaults(c.now); }
      refused = blocked(p, agent, q.place, q.rules.min_score, c.now);
      if (!refused) {
        const r = p.agents[agent];
        if (r.day !== today) Object.assign(r, { day: today, used: 0, level: 0 });
        r.used++; if (q.rules.min_score != null) r.level = q.rules.min_score; if (r.once) r.until = 0;
      }
      s.policy[u] = p;
    }
    const pass = refused ? null : s.pass[u], answers = evaluate(pass, q.rules, c.now);
    const ok = q.when != null ? combine(q.when, answers) && !refused : Object.values(answers).every(Boolean);
    const out = { ok, answers }, result = refused || (ok ? "yes" : "no");
    if (refused) out.refused = refused;
    if (q.visitor) out.visitor = pass && pass.expires_at > c.now && pass.human && pass.salt ? sha(`visitor|${pass.salt}|${q.place}`).slice(0, 24) : null;
    if (!refused) {
      const r = { v: 1, agent, place: q.place, purpose: q.purpose, nonce: q.nonce, answers: Object.entries(answers).map(([k, v]) => `${k}=${v}`).join(","), ok, expires: c.now + RECEIPT_TTL };
      out.receipt = { ...r, digest: receiptDigest(r) };
    }
    if (agent) {
      const log = s.log[u] || [], last = log.at(-1);
      const e = { n: last ? last.n + 1 : 1, at: c.now - (c.now % 3600), agent, place: q.place, purpose: q.purpose, result, prev: last ? last.hash : "" };
      s.log[u] = [...log, { ...e, hash: entryHash(e) }].slice(-LOG_KEEP);
    }
    out.custom = { pass_op: "check", verified_human: String(answers.verified_human) };
    return out;
  },
  overview(s, c) {
    const u = ownerOf(c), x = s.pass[u], p = policyOf(s, u);
    const pass = x ? (({ salt, ...rest }) => ({ ...rest, live: x.expires_at > c.now }))(x) : null;
    return { version: VERSION, pass, stopped: p.stopped, agents: p.agents, log: s.log[u] || [], custom: { pass_op: "overview" } };
  },
};
