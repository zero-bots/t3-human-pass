import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { Engine, logIntact, DAY } from "../src/engine.js";
import { connect, limitFromWords, ruleWords, logWords, reviewRequest, unusual, verifyReceipt, toSdJwt, readSdJwt, keepAsking } from "../src/index.js";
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
  assert.ok(!JSON.stringify(forged).includes("ada"));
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
  await call("POST", "/v1/me/ada", { revoke: true }); assert.equal(sent[0].type, "pass.revoked"); assert.ok(!JSON.stringify(sent).includes("ada")); assert.equal((await p.ask("ada", { place: "eat.example" })).ok, false);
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
