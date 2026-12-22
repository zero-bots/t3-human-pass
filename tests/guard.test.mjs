import test from "node:test";
import assert from "node:assert/strict";
process.env.CHALLENGE_SECRET = "x".repeat(32);
process.env.PASS_DB = "data/test-passes.json";
const { walletToken, readWalletToken, allow, recordPass, readPasses } = await import("../lib/guard.js");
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
