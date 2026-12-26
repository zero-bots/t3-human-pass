import { $, el } from "./ui.js";
import { Engine, DAY, logIntact } from "./lib/engine.js";
import { verifyReceipt, signReceipt, newKeys } from "./lib/receipt.js";
import { createGateway } from "./lib/gateway.js";
fetch("https://t3app.zerobots.network/api/stats").then((r) => r.json()).then((j) => { if (!Number.isInteger(j.passes)) throw 0; $("rn").textContent = j.passes; $("live").textContent = `Sign-up server answered. Sign-up is ${j.open ? "open" : "paused"}, ${j.passes} real passes.`; }).catch(() => { $("live").textContent = "The sign-up server can't be read from here. The last count, on 26 Dec 2026, was 0."; });
const cost = () => { const n = +$("cp").value; $("cn").textContent = `${(n * 10000).toLocaleString("en")} credits available`; $("cs").textContent = `${n} ${n === 1 ? "person" : "people"}, about ${(n * 440).toLocaleString("en")} of them really spent.`; }; $("cp").oninput = cost; cost();

const N = 1_800_000_000, G = { human: true, score: 82, has_pass: true, salt: "ab".repeat(32) };
const world = () => { const E = new Engine(); E.state.config.issuer = "issuer"; const go = (caller, fn, input = {}, now = N, user = "ann") => { try { return E.call({ user, caller, now }, fn, input); } catch (e) { return { fail: e.code || "crash" }; } }; go("issuer", "issue", G); return { E, go }; };
const receipt = async (place = "a.shop") => { const { go } = world(), k = await newKeys(), now = Math.floor(Date.now() / 1000); const { E } = world(); E.call({ user: "ann", caller: "issuer", now }, "issue", G); const r = E.call({ user: "ann", caller: "bot", now }, "check", { place }).receipt; return [await signReceipt(r, null, k.privateJwk), k.publicJwk, now]; }, rejects = async (p) => { try { await p; return false; } catch (e) { return e.code === "bad_receipt"; } };
const A = [
  ["An agent writes its own pass", () => world().go("bot", "issue", G).fail === "not_issuer"],
  ["A person raises their own score", () => world().go("ann", "issue", G).fail === "not_issuer"],
  ["An agent reads the owner's page", () => world().go("bot", "overview").fail === "owner_only"],
  ["An agent raises its own limit", () => world().go("bot", "limit", { agent: "bot", per_day: 999 }).fail === "owner_only"],
  ["An agent deletes a pass", () => world().go("bot", "forget").fail === "owner_only"],
  ["Asking at 50, 70, 90 to work out the score", () => { const { go } = world(); go("bot", "check", { rules: { min_score: 70 } }); return go("bot", "check", { rules: { min_score: 90 } }).refused === "score_probing"; }],
  ["Asking for an in-between score", () => world().go("bot", "check", { rules: { min_score: 81 } }).fail === "bad_input"],
  ["Asking for a field that doesn't exist", () => world().go("bot", "check", { rules: { wallet: true } }).fail === "bad_input"],
  ["Using a pass after 30 days", () => world().go("bot", "check", {}, N + 30 * DAY).ok === false],
  ["Asking after being stopped", () => { const { go } = world(); go("ann", "limit", { stopped: true }); return go("bot", "check").refused === "stopped"; }],
  ["Coming back after being removed", () => { const { go } = world(); go("ann", "limit", { agent: "bot", remove: true }); return go("bot", "check").refused === "permission_ended"; }],
  ["A helper keeps going after its boss is removed", () => { const { go } = world(); go("ann", "limit", { agent: "boss" }); go("ann", "limit", { agent: "bot", parent: "boss" }); go("ann", "limit", { agent: "boss", remove: true }); return go("bot", "check").refused === "parent_ended"; }],
  ["Flooding with questions", () => { const { go } = world(); for (let i = 0; i < 10; i++) go("bot", "check"); return go("bot", "check").refused === "daily_limit"; }],
  ["Two shops compare codes", () => { const { go } = world(), c = (place) => go("bot", "check", { place, visitor: true }).visitor; const a = c("a"), b = c("b"); return a && b && a !== b; }],
  ["Editing a line in the log", () => { const { E, go } = world(); go("bot", "check"); go("bot", "check"); const l = structuredClone(E.state.log.ann); l[0].result = "no"; return !logIntact(l); }],
  ["Swapping in a new issuer key quietly", () => { const { E, go } = world(); E.state.config.issuer = "thief"; return go("thief", "issue", G).issued === false; }],
  ["Taking a receipt to another shop", async () => { const [t, k] = await receipt(); return rejects(verifyReceipt(t, k, { place: "b.shop" })); }],
  ["Using an old receipt", async () => { const [t, k, now] = await receipt(); return rejects(verifyReceipt(t, k, { now: now + 601 })); }],
  ["Changing one letter of a receipt", async () => { const [t, k] = await receipt(), i = t.indexOf(".") + 12; return rejects(verifyReceipt(t.slice(0, i) + (t[i] === "A" ? "B" : "A") + t.slice(i + 1), k)); }],
  ["Asking about a group of two", async () => { const h = await createGateway(), p = (path, b, key) => h(new Request("http://x" + path, { method: "POST", body: JSON.stringify(b), headers: key ? { authorization: "Bearer " + key } : {} })).then((r) => r.json()); const { key } = await p("/v1/keys", {}); return (await p("/v1/ask-group", { users: ["ada", "bo"] }, key)).error?.code === "group_too_small"; }],
];
const items = A.map(([t]) => el("li", {}, el("span", { textContent: t }), el("span", { className: "tag wait", textContent: "not run" }))); $("att").append(...items);
$("arun").onclick = async () => { let held = 0; for (const [i, [, f]] of A.entries()) { let ok = false; try { ok = !!(await f()); } catch {} held += ok; const tag = items[i].lastChild; tag.className = "tag " + (ok ? "" : "no"); tag.textContent = ok ? "blocked" : "GOT THROUGH"; await new Promise((r) => setTimeout(r, 40)); } $("asum").textContent = `${held} of ${A.length} blocked, just now, in your browser.`; };

{ const D = 86_400_000, today = Math.floor(Date.now() / D), by = {}, said = (t) => { $("dsay").textContent = t; };
  fetch("https://api.github.com/repos/zero-bots/t3-human-pass/actions/workflows/tests.yml/runs?branch=main&status=completed&per_page=100").then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => {
    for (const r of j.workflow_runs) { const d = Math.floor(Date.parse(r.created_at) / D); by[d] ??= r.conclusion; }
    const n = Object.keys(by).filter((d) => d > today - 90).length; said(n ? `${n} day${n > 1 ? "s" : ""} with a run so far. Last run: ${Object.entries(by).sort((a, b) => b[0] - a[0])[0][1]}.` : "No runs yet.");
  }).catch(() => said("GitHub can't be read from here, so the squares stay empty.")).finally(() => { $("dgrid").replaceChildren(...Array.from({ length: 90 }, (_, i) => { const d = today - 89 + i, v = by[d]; return el("i", { className: v === "success" ? "ok" : v ? "bad" : "", title: `${new Date(d * D).toISOString().slice(0, 10)}: ${v || "no run"}` }); })); }); }
