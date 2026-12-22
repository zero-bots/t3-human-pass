import test from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { proofMessage, verifyProof } from "../lib/proof.js";

test("wallet proof binds wallet and time", async () => {
  const acct = privateKeyToAccount(generatePrivateKey()), other = privateKeyToAccount(generatePrivateKey()), at = Date.now();
  const signature = await acct.signMessage({ message: proofMessage(acct.address, at) });
  assert.equal(await verifyProof({ address: acct.address, at, signature }), true);
  assert.equal(await verifyProof({ address: other.address, at, signature }), false);
  assert.equal(await verifyProof({ address: acct.address, at: at - 3600e3, signature }), false);
});
