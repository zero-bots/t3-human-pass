// Writes vectors.json: a scripted run plus a seeded random one. The expected results come from the
// JavaScript engine; contract/tests/vectors.rs then checks that the Rust contract says the same.
import { writeFileSync } from "node:fs";
import { Engine, DAY } from "../packages/js/src/engine.js";

const U = "11".repeat(20), I = "22".repeat(20), A = "33".repeat(20), B = "44".repeat(20), V = "55".repeat(20), I2 = "66".repeat(20);
const T = 1_800_000_000, steps = [];
const at = (now, user, caller, fn, input) => steps.push({ now, user, caller, fn, input: input ?? {} });
const good = { human: true, score: 82, has_pass: true, sources: ["zerobots"], wallet_year: true, salt: "ab".repeat(32) };
const set = (key, value) => steps.push({ config: [key, value] });

at(T, U, I, "issue", good);                                   // issuer_not_configured
set("issuer", I);
at(T, U, A, "issue", good); at(T, I, I, "issue", good);        // not_issuer, not_delegated
at(T, U, I, "issue", { ...good, score: 101 }); at(T, U, I, "issue", { ...good, wallet: "0x1" }); at(T, U, I, "issue", { ...good, days: 31 });
at(T, U, I, "issue", good);
at(T, U, A, "check", { rules: { min_score: 70, has_pass: true }, place: "shop.example", purpose: "member price", nonce: "n1", visitor: true });
at(T + 5, U, A, "check", { rules: { min_score: 90 } });        // score_probing
at(T + 5, U, A, "check", { rules: { min_score: 71 } });        // bad_input
at(T + 6, U, B, "check", { rules: { min_score: 90, min_days_left: 7, min_age_days: 1, source: "world_id", wallet_year: true }, when: { any: ["min_score", { all: ["min_days_left", { not: "source" }] }] } });
at(T + DAY + 1, U, A, "check", { rules: { min_age_days: 1 }, place: "other.example", visitor: true });
at(T + DAY + 2, U, U, "limit", { agent: A, per_day: 1, days: 1, places: ["shop.example"], hours: [0, 24] });
at(T + DAY + 3, U, A, "check", {}); at(T + 2 * DAY, U, A, "check", { place: "x" });
at(T + 2 * DAY, U, U, "limit", { agent: B, parent: A }); at(T + 2 * DAY, U, U, "limit", { agent: A, parent: B });
at(T + 2 * DAY, U, B, "check", {}); at(T + 3 * DAY, U, B, "check", {});
at(T + 3 * DAY, U, U, "limit", { agent: A, once: true }); at(T + 3 * DAY, U, A, "check", {}); at(T + 3 * DAY, U, A, "check", {});
at(T + 3 * DAY, U, U, "limit", { stopped: true }); at(T + 3 * DAY, U, B, "check", {}); at(T + 3 * DAY, U, U, "limit", { stopped: false, agent: B, remove: true }); at(T + 3 * DAY, U, B, "check", {});
at(T + 3 * DAY, U, A, "limit", { agent: A, per_day: 1000 }); at(T + 3 * DAY, U, A, "overview"); at(T + 3 * DAY, U, U, "overview");
at(T + 31 * DAY, U, U, "check", { rules: { has_pass: false } }); at(T + 31 * DAY, U, I, "issue", { ...good, salt: "cd".repeat(32) }); at(T + 31 * DAY, U, U, "overview");
set("issuer", I2); at(T + 32 * DAY, U, I, "revoke"); at(T + 32 * DAY, U, I2, "revoke"); at(T + 33 * DAY, U, I2, "revoke"); at(T + 34 * DAY, U, I2, "revoke");
at(T + 34 * DAY, U, A, "forget"); at(T + 34 * DAY, U, U, "forget"); at(T + 34 * DAY, U, U, "overview"); at(T, null, null, "check"); at(T, U, U, "nope");

let seed = 7; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; }, pick = (l) => l[rnd(l.length)];
let now = T + 40 * DAY; const agents = [A, B, ..."789abcdef012".split("").map((c) => c.repeat(40))], places = ["", "a.example", "b.example"];
const maybe = (o, k, f) => { if (rnd(2)) o[k] = f(); };
for (let i = 0; i < 1500; i++) {
  now += rnd(9000); const u = pick([U, V]), kind = rnd(20);
  if (kind < 2) at(now, u, I2, "issue", { human: rnd(8) > 0, score: rnd(101), has_pass: rnd(2) > 0, sources: rnd(2) ? ["zerobots"] : ["self", "world_id"], wallet_year: rnd(2) > 0, salt: "ef".repeat(32), days: 1 + rnd(30) });
  else if (kind === 2) at(now, u, pick([u, I2, A]), pick(["forget", "revoke", "overview", "overview"]));
  else if (kind < 8) {
    const o = { agent: pick(agents) };
    if (!rnd(12)) o.remove = true; else { maybe(o, "days", () => rnd(33)); maybe(o, "per_day", () => rnd(6)); if (!rnd(6)) o.once = true; if (!rnd(3)) o.paused = rnd(3) === 0; if (!rnd(4)) o.hours = [rnd(24), rnd(25)]; if (!rnd(4)) o.places = [pick(places.slice(1))]; if (!rnd(4)) o.parent = pick([...agents, ""]); }
    if (!rnd(10)) o.stopped = rnd(4) === 0; at(now, u, u, "limit", o);
  } else {
    const rules = {}, q = { rules, place: pick(places) };
    maybe(rules, "min_score", () => pick([50, 70, 70, 90])); if (!rnd(3)) rules.min_days_left = rnd(12); if (!rnd(3)) rules.min_age_days = rnd(20); if (!rnd(4)) rules.has_pass = rnd(3) > 0; if (!rnd(4)) rules.source = pick(["zerobots", "self"]);
    if (!rnd(4)) q.when = { any: ["verified_human", { not: { all: ["verified_human", pick(["min_score", "verified_human"])] } }] }; if (!rnd(3)) q.visitor = true; if (!rnd(3)) q.purpose = "café order";
    at(now, u, pick(agents), "check", q);
  }
}

const e = new Engine(), out = [];
for (const s of steps) {
  if (s.config) { e.state.config[s.config[0]] = s.config[1]; out.push(s); continue; }
  let want; try { want = { ok: e.call(s, s.fn, s.input) }; } catch (x) { if (!x.code) throw x; want = { fail: x.code }; }
  out.push({ ...s, want });
}
writeFileSync(new URL("vectors.json", import.meta.url), "[\n" + out.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n");
const n = {}; for (const o of out) { const k = o.want?.fail || o.want?.ok?.refused || (o.want ? o.fn : "config"); n[k] = (n[k] || 0) + 1; } console.log(out.length, n);
