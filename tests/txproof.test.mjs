import test from "node:test";
import assert from "node:assert/strict";
import { challenge, readToken, txMatches } from "../lib/txproof.js";
import { userKey, userAddress } from "../lib/userkey.js";

const S = "x".repeat(32), W = "0x1111111111111111111111111111111111111111", O = "0x2222222222222222222222222222222222222222";

test("self-transfer of the exact code proves control", () => {
  const now = 1_700_000_000_000, c = readToken(challenge(W, S, now).token, S, now + 1000);
  const tx = { from: W, to: W, value: c.valueWei };
  assert.equal(txMatches(c, tx, (now + 5000) / 1000), true);
  assert.equal(txMatches(c, { ...tx, value: c.valueWei + 1n }, now / 1000), false);   // wrong amount
  assert.equal(txMatches(c, { ...tx, to: O }, now / 1000), false);                    // not to self
  assert.equal(txMatches(c, { ...tx, from: O, to: O }, now / 1000), false);           // other wallet
  assert.equal(txMatches(c, tx, (now - 3600e3) / 1000), false);                       // older than the challenge
});

test("token is tamper-proof and expires", () => {
  const now = 1_700_000_000_000, t = challenge(W, S, now).token;
  assert.equal(readToken(t, "y".repeat(32), now), null);
  assert.equal(readToken(t.replace(/\.(\d{6})\./, ".123456."), S, now), null);
  assert.equal(readToken(t, S, now + 31 * 60e3), null);
});

test("user key is stable per wallet and differs across wallets", () => {
  assert.equal(userKey(S, W), userKey(S, W.toLowerCase()));
  assert.notEqual(userAddress(S, W), userAddress(S, O));
  assert.throws(() => userKey("short", W));
});
