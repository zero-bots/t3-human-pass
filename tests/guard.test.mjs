import test from "node:test";
import assert from "node:assert/strict";
process.env.CHALLENGE_SECRET = "x".repeat(32);
process.env.PASS_DB = "data/test-passes.json";
const { walletToken, readWalletToken, allow, recordPass, readPasses, signupsOpen } = await import("../lib/guard.js");
const W = "0x000000000000000000000000000000000000bEEF";

test("wallet token: valid, tamper-proof, expires", () => {
  const t = walletToken(W);
  assert.equal(readWalletToken(t), W);
  assert.equal(readWalletToken(t.replace(/.$/, (c) => (c === "0" ? "1" : "0"))), null);
  assert.equal(readWalletToken(walletToken(W, Date.now() - 31 * 60e3)), null);
});
test("rate limit", () => {
  for (let i = 0; i < 3; i++) assert.equal(allow("k", 3, 1000), true);
  assert.equal(allow("k", 3, 1000), false);
});
test("one register entry per DID, no wallet stored in clear", async () => {
  const { rmSync } = await import("node:fs"); rmSync("data/test-passes.json", { force: true });
  recordPass("did:t3n:aa", W); recordPass("did:t3n:aa", W);
  const all = readPasses();
  assert.equal(all.length, 1);
  assert.ok(!JSON.stringify(all).toLowerCase().includes("beef"));
  rmSync("data/test-passes.json", { force: true });
});
test("waiting list keeps places, stores no wallet, and moves up when someone is served", async () => {
  const { rmSync } = await import("node:fs"); process.env.WAIT_DB = "data/test-wait.json";
  const g = await import("../lib/guard.js?wait"), B = "0x000000000000000000000000000000000000dEaD"; rmSync("data/test-wait.json", { force: true });
  assert.equal(g.joinWaiting(W).place, 1); assert.deepEqual(g.joinWaiting(B), { place: 2, waiting: 2 }); assert.equal(g.joinWaiting(W).place, 1);
  g.recordPass("did:t3n:aa", W); assert.deepEqual(g.joinWaiting(B), { place: 1, waiting: 1 }); assert.ok(g.passOf(W)); g.forgetPass(W); assert.equal(g.passOf(W), null);
  rmSync("data/test-wait.json", { force: true }); rmSync("data/test-passes.json", { force: true });
});
test("a full batch closes sign-up", () => { process.env.SIGNUPS_OPEN = "true"; process.env.SIGNUPS_MAX = "0"; assert.equal(signupsOpen(false), false); delete process.env.SIGNUPS_MAX; assert.equal(signupsOpen(false), true); assert.equal(signupsOpen(true), false); });
