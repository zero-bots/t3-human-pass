import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { Engine, logIntact, DAY } from "../src/engine.js";
import { connect, limitFromWords, ruleWords, logWords, reviewRequest, unusual, verifyReceipt, toSdJwt, readSdJwt, keepAsking, askOrUnsure, trustLevel, companyLimits, offboard, renewReminder, askIssuers, issuerScore, humanPassport, holdsToken, cosign, bothSigned, recheckReason } from "../src/index.js";
import { newKeys } from "../src/receipt.js";
import { busy, freeSlots } from "../../../examples/meeting-agent.mjs";
import { watcher } from "../../bots/alert.mjs";
import { createGateway } from "../src/gateway.js";
import { createGate, fetchAsHuman, next } from "../src/gate.js";

const vectors = JSON.parse(readFileSync(new URL("../../../spec/vectors.json", import.meta.url)));
test("engine matches the shared vectors", () => {
  const e = new Engine();
  for (const s of vectors) {
    if (s.config) { e.state.config[s.config[0]] = s.config[1]; continue; }
    let got; try { got = { ok: e.call(s, s.fn, s.input) }; } catch (x) { got = { fail: x.code }; }
    assert.deepEqual(got, s.want);
  }
  for (const l of Object.values(e.state.log)) assert.ok(logIntact(l));
  const l = structuredClone(Object.values(e.state.log)[0]); l[3].result = "yes!"; assert.equal(logIntact(l), false);
});

test("sample people answer as described", async () => {
  const p = await connect({ sandbox: true }), got = {};
  for (const u of ["ada", "bo", "cy", "dee"]) got[u] = (await p.ask(u)).ok;
  assert.deepEqual(got, { ada: true, bo: false, cy: false, dee: false });
  await assert.rejects(p.ask("zed"), { code: "not_found" });
  await assert.rejects(p.ask("ada", { minScore: 71 }), { code: "bad_input" });
  assert.equal((await p.ask("ada", { minScore: 70 })).ok, true); assert.equal((await p.ask("ada", { minScore: 90 })).refused, "score_probing");
  assert.equal((await p.usage()).refused.score_probing, 1);
});

test("two shops can't match their visitor codes", async () => {
  const p = await connect({ sandbox: true }), a = await p.ask("ada", { place: "a.example", visitor: true }), a2 = await p.ask("ada", { place: "a.example", visitor: true }), b = await p.ask("ada", { place: "b.example", visitor: true });
  assert.equal(a.visitor, a2.visitor); assert.notEqual(a.visitor, b.visitor);
});

test("receipts: place, time, tampering, SD-JWT", async () => {
  const h = await createGateway(), p = await connect({ url: "http://x", fetch: (u, o) => h(new Request(u, o)) }), key = await p.publicKey(), r = await p.ask("ada", { place: "a.example", nonce: "7", minScore: 70 });
  assert.equal((await verifyReceipt(r.receipt, key, { place: "a.example", nonce: "7" })).answers.min_score, true);
  await assert.rejects(verifyReceipt(r.receipt, key, { place: "b.example" }), { code: "bad_receipt" });
  await assert.rejects(verifyReceipt(r.receipt, key, { now: Date.now() / 1000 + 601 }), { code: "bad_receipt" });
  const [a, b, c] = r.receipt.split("."), forged = JSON.parse(Buffer.from(b, "base64url")); forged.place = "b.example";
  await assert.rejects(verifyReceipt([a, Buffer.from(JSON.stringify(forged)).toString("base64url"), c].join("."), key), { code: "bad_receipt" });
  assert.doesNotMatch(JSON.stringify(forged), /\bada\b/); // whole word: "ada" can turn up inside a hex hash
  const { newKeys } = await import("../src/receipt.js"), k = await newKeys(), sd = await toSdJwt({ answers: "min_score=true,verified_human=true", place: "a.example", expires: Date.now() / 1000 + 60 }, k.privateJwk);
  assert.deepEqual(await readSdJwt(sd.present("verified_human"), k.publicJwk, { place: "a.example" }), { verified_human: true });
  await assert.rejects(readSdJwt(sd.present("verified_human"), k.publicJwk, { place: "b.example" }));
});

test("gate: one use per receipt, free tries per person, x402 terms", async () => {
  const h = await createGateway(), p = await connect({ url: "http://x", fetch: (u, o) => h(new Request(u, o)) });
  const price = { scheme: "exact", network: "base", maxAmountRequired: "10000" };
  const page = next({ place: "shop.example", publicKey: await p.publicKey(), secret: "a long enough secret", trial: 2, price }, async (req, { human }) => Response.json({ left: human.left }));
  let last; const f = async (u, o) => { last = new Request(u, o); return page(last.clone(), {}); };
  const go = (user) => fetchAsHuman("https://shop.example/x", { pass: p, user }, f);
  assert.deepEqual(await (await go("ada")).json(), { left: 1 }); assert.equal((await page(last.clone(), {})).status, 401, "replay");
  assert.deepEqual(await (await go("ada")).json(), { left: 0 }); assert.equal((await go("ada")).status, 402);
  const no = await go("dee"), body = await no.json(); assert.equal(no.status, 403); assert.deepEqual(body.accepts, [price]);
  await assert.rejects(fetchAsHuman("https://evil.example/x", { pass: p, user: "ada" }, f), /made out to shop.example/);
  assert.throws(() => createGate({ place: "x", publicKey: {}, secret: "short" }));
});

test("gateway: permission requests, group, mutual, sealed, revoke event", async () => {
  let now = 1_800_000_000; const sent = [], h = await createGateway({ clock: () => now, webhooks: true, send: async (u, o) => { sent.push(JSON.parse(o.body)); } }), p = await connect({ url: "http://x", fetch: (u, o) => h(new Request(u, o)) }), call = p.call;
  await call("PUT", "/v1/webhook", { url: "http://127.0.0.1:1/hook" });
  const r = await p.request("ada", { purpose: "book a table", days: 2, places: ["eat.example"] }); assert.equal(r.review.level, "narrow");
  assert.equal((await call("POST", "/v1/me/ada")).requests.length, 1); await call("POST", "/v1/me/ada", { answer_request: r.id, allow: true }); assert.equal((await call("GET", `/v1/requests/${r.id}`)).state, "allowed");
  assert.equal((await p.ask("ada", { place: "other.example" })).refused, "place_not_allowed"); assert.equal((await p.ask("ada", { place: "eat.example" })).ok, true);
  await assert.rejects(call("POST", "/v1/ask-group", { users: ["ada", "bo"] }), { code: "group_too_small" });
  assert.deepEqual(await call("POST", "/v1/ask-group", { users: ["ada", "bo", "cy", "dee", "x"], place: "eat.example" }), { asked: 5, humans: 1 });
  assert.deepEqual(await call("POST", "/v1/mutual", { a: "ada", b: "bo", place: "eat.example" }), { both: false });
  const s = await call("POST", "/v1/sealed", { user: "ada", place: "eat.example", open_at: now + 60 }); assert.equal((await call("GET", `/v1/sealed/${s.id}`)).open, false); now += 61; assert.equal((await call("GET", `/v1/sealed/${s.id}`)).ok, true);
  await call("POST", "/v1/me/ada", { revoke: true }); assert.equal(sent[0].type, "pass.revoked"); assert.doesNotMatch(JSON.stringify(sent), /\bada\b/); assert.equal((await p.ask("ada", { place: "eat.example" })).ok, false);
});

test("bad HTTP input never becomes a 500", async () => {
  const h = await createGateway(), go = (m, path, body, auth) => h(new Request("http://x" + path, { method: m, body, headers: auth ? { authorization: auth } : {} })), { key } = await (await go("POST", "/v1/keys", "{}")).json();
  for (const [m, path, body] of [["POST", "/v1/ask", "nope"], ["POST", "/v1/ask", "[]"], ["POST", "/v1/ask", '{"user":"__proto__"}'], ["POST", "/v1/ask", '{"user":"ada","rules":7}'], ["POST", "/v1/me/constructor", "{}"], ["POST", "/v1/me/ada", '{"limit":5}'], ["GET", "/v1/sealed/x"], ["POST", "/v1/receipts/verify", '{"receipt":{}}'], ["DELETE", "/v1/ask", "{}"], ["GET", "/"]]) { const r = await go(m, path, body, "Bearer " + key); assert.ok(r.status >= 400 && r.status < 500, `${m} ${path} ${body} ${r.status}`); }
  assert.equal((await go("POST", "/v1/ask", "{}")).status, 401);
});

test("words", () => {
  const sat = Date.UTC(2026, 11, 26) / 1000;
  assert.deepEqual(limitFromWords("let it ask 5 times a day until the weekend, 9 to 17, for shop.example", sat), { per_day: 5, days: 1, hours: [9, 17], places: ["shop.example"] });
  assert.deepEqual(limitFromWords("just once, for a week"), { once: true, days: 7 }); assert.deepEqual(limitFromWords("stop it"), { remove: true });
  assert.equal(ruleWords({ until: sat + 3 * DAY, per_day: 5, places: ["shop.example"], hours: null }, sat), "Can ask up to 5 questions a day, only for shop.example, for 3 more days.");
  assert.match(logWords({ at: sat, agent: "a", place: "s", purpose: "", result: "daily_limit" }), /Refused, because it had asked too often/);
  assert.equal(reviewRequest({ days: 30, per_day: 500 }).level, "wide"); assert.equal(unusual(Array.from({ length: 5 }, () => ({ agent: "a", at: 0, result: "yes" }))).length, 1);
});

test("keepAsking stops the job when the answer turns to no", async () => {
  let n = 0; const j = await keepAsking(async () => ({ ok: ++n < 3 }), { everyMs: 5 }); assert.equal(j.signal.aborted, false); await new Promise((r) => { const w = setInterval(() => {}, 50); j.signal.addEventListener("abort", () => { clearInterval(w); r(); }); }); assert.equal(n, 3);
});

const run = (args, input) => new Promise((done) => { const c = spawn(process.execPath, [new URL("../bin/cli.js", import.meta.url).pathname, ...args], { env: { PATH: process.env.PATH } }); let out = ""; c.stdout.on("data", (d) => { out += d; }); c.stderr.on("data", (d) => { out += d; }); c.on("close", (code) => done({ out, code })); if (input) c.stdin.end(input); });
test("command line and MCP", async () => {
  const [a, b, d, m] = await Promise.all([run(["ask", "ada", "--score", "70"]), run(["agent", "Shopper"]), run(["doctor"]), run(["mcp"], ['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}', '{"jsonrpc":"2.0","method":"notifications/initialized"}', '{"jsonrpc":"2.0","id":2,"method":"tools/list"}', '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"ask_human","arguments":{"user":"ada","minScore":70}}}'].join("\n") + "\n")]);
  assert.match(a.out, /^YES/); assert.match(b.out, /4\. Asked the question: YES/); assert.equal(d.code, 0, d.out);
  const lines = m.out.trim().split("\n").map((x) => JSON.parse(x)); assert.equal(lines.length, 3); assert.equal(JSON.parse(lines[2].result.content[0].text).ok, true);
});

test("presence, messages, guardian and guest passes", async () => {
  let now = 1_800_000_000; const h = await createGateway({ clock: () => now }), p = await connect({ url: "http://x", fetch: (u, o) => h(new Request(u, o)) }), c = p.call, me = (id, b = {}) => c("POST", `/v1/me/${id}`, b);
  assert.equal((await c("POST", "/v1/presence", { user: "bo" })).state, "no");
  const a = await c("POST", "/v1/presence", { user: "ada" }), late = await c("POST", "/v1/presence", { user: "ada" }); assert.equal((await me("ada")).presence.length, 2);
  await me("ada", { presence: a.id, here: true }); assert.equal((await c("GET", `/v1/presence/${a.id}`)).state, "here");
  now += 121; assert.equal((await c("GET", `/v1/presence/${late.id}`)).state, "no"); await assert.rejects(me("ada", { presence: late.id, here: true }), { code: "not_found" });
  const r = await p.ask("ada", { place: "s" }), m = await c("POST", "/v1/reports", { receipt: r.receipt, message: "Your agent sent 40 orders." }); assert.deepEqual(Object.keys(m).sort(), ["delivered", "id"]);
  await assert.rejects(c("POST", "/v1/reports", { receipt: r.receipt, message: "x" }, (await c("POST", "/v1/keys", {})).key), { code: "bad_receipt" });
  await me("ada", { reply_to: m.id, text: "Stopped it." }); assert.equal((await c("GET", `/v1/reports/${m.id}`)).reply, "Stopped it.");
  await me("ada", { guardian: "bo" }); await assert.rejects(me("ada", { guardian: null }), { code: "owner_only" }); const q = await p.request("ada", { purpose: "book", days: 2, per_day: 2 });
  assert.equal((await me("ada", { answer_request: q.id, allow: true })).state, "waiting_guardian"); await assert.rejects(me("cy", { guard_request: q.id, allow: true }), { code: "not_found" });
  assert.ok(!("pass" in (await me("bo")).to_guard[0])); await me("bo", { guard_request: q.id, allow: true }); assert.equal((await c("GET", `/v1/requests/${q.id}`)).state, "allowed");
  await me("dee", { guest: true }); assert.equal((await p.ask("dee")).ok, true); assert.equal((await p.ask("dee", { minScore: 70 })).ok, false); now += DAY; assert.equal((await p.ask("dee")).ok, false);
});

test("company, trust, reminder and unsure", async () => {
  const E = new Engine(), now = 1_800_000_000; E.state.config.issuer = "i"; E.call({ user: "co", caller: "i", now }, "issue", { human: true, score: 90, has_pass: true });
  for (const l of companyLimits("mia", ["bot1", "bot2"])) E.call({ user: "co", caller: "co", now }, "limit", l);
  const ask = (a) => E.call({ user: "co", caller: a, now }, "check"); assert.equal(ask("bot1").ok, true); E.call({ user: "co", caller: "co", now }, "limit", offboard("mia")); assert.equal(ask("bot1").refused, "parent_ended"); assert.equal(ask("bot2").refused, "parent_ended");
  const log = (n, bad) => Array.from({ length: n }, (_, i) => ({ agent: "a", at: i * DAY, result: i === bad ? "daily_limit" : "yes" })); assert.equal(trustLevel(log(1), "a").level, 0); assert.equal(trustLevel(log(15), "a").level, 3); assert.equal(trustLevel(log(15, 13), "a").level, 0);
  assert.match(renewReminder(now), /BEGIN:VEVENT\r\nUID/); assert.equal(await askOrUnsure(async () => ({ ok: true })), "yes"); assert.equal(await askOrUnsure(async () => { throw new Error("down"); }), "unsure"); assert.equal(await askOrUnsure(() => new Promise(() => {}), { timeoutMs: 5 }), "unsure");
});

test("several issuers, two keys, and when to check again", async () => {
  const I = (id, f) => ({ id, ask: f }), y = I("a", async () => true), n = I("b", async () => false), down = I("c", async () => { throw new Error("x"); });
  assert.equal((await askIssuers([y, n], "u")).answer, "yes"); assert.equal((await askIssuers([n, down], "u")).answer, "unsure"); assert.equal((await askIssuers([y, n], "u", { trust: ["b"] })).answer, "no"); assert.equal((await askIssuers([y, down], "u", { need: 2 })).answer, "unsure"); await assert.rejects(askIssuers([y], "u", { trust: [] }), { code: "bad_input" });
  assert.equal(issuerScore({ issued: 5 }).score, null); assert.ok(issuerScore({ issued: 100, revoked: 10 }).score < issuerScore({ issued: 100, revoked: 1 }).score);
  const W = "0x" + "a1".repeat(20), J = (b, ok = true) => async () => ({ ok, status: 500, json: async () => b });
  assert.equal(await humanPassport({ apiKey: "k", scorerId: 1, fetch: J({ passing_score: true, error: null }) }).ask(W), true); await assert.rejects(humanPassport({ apiKey: "k", scorerId: 1, fetch: J({}, false) }).ask(W));
  assert.equal(await holdsToken({ rpc: "x", token: W, fetch: J({ result: "0x0" }) }).ask(W), false); assert.equal(await holdsToken({ rpc: "x", token: W, fetch: J({ result: "0x5" }) }).ask(W), true); await assert.rejects(holdsToken({ rpc: "x", token: W, fetch: J({ result: "0x" }) }).ask(W));
  const [k, l] = [await newKeys(), await newKeys()], g = { did: "u", score: 70 }, s = [await cosign(g, k.privateJwk), await cosign(g, l.privateJwk)], pub = [k.publicJwk, l.publicJwk];
  assert.equal(await bothSigned(g, s, pub), true); assert.equal(await bothSigned({ ...g, score: 90 }, s, pub), false); assert.equal(await bothSigned(g, [s[0], s[0]], pub), false); assert.equal(await bothSigned(g, [s[0], s[0]], [pub[0], pub[0]]), false);
  assert.match(recheckReason({ issuedAt: 10, lastActive: 20, controlsMovedAt: 15 }, 30), /control/); assert.match(recheckReason({ issuedAt: 0, lastActive: 0 }, 61 * DAY), /quiet/); assert.equal(recheckReason({ issuedAt: 0, lastActive: 5 }, 10), null);
});

test("meeting agent and team alert", async () => {
  const ev = (a, b) => `BEGIN:VEVENT\r\nDTSTART:${a}\r\nDTEND:${b}\r\nEND:VEVENT\r\n`, from = Date.UTC(2027, 0, 4, 9);
  assert.deepEqual(freeSlots([busy(ev("20270104T090000Z", "20270104T100000Z")), busy(ev("20270104T103000Z", "20270104T170000Z"))], { from, days: 1 }), ["2027-01-04T10:00:00.000Z"]);
  assert.throws(() => busy(ev("20270104T090000", "20270104T100000")), /UTC/); let up = true; const said = [], w = watcher({ urls: ["u"], send: async (m) => said.push(m), fetch: async () => ({ ok: up }) });
  await w(); up = false; await w(); assert.equal(said.length, 0); await w(); await w(); up = true; await w(); assert.deepEqual(said, ["Not answering: u", "Back: u"]);
});
