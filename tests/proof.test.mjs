import test from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { proofMessage, verifyProof } from "../lib/proof.js";

test("wallet proof binds wallet, DID and time", async () => {
  const acct = privateKeyToAccount(generatePrivateKey()), did = "did:t3n:" + "ab".repeat(20), at = Date.now();
  const signature = await acct.signMessage({ message: proofMessage(acct.address, did, at) });
  assert.equal(await verifyProof({ address: acct.address, did, at, signature }), true);
  assert.equal(await verifyProof({ address: acct.address, did: "did:t3n:" + "cd".repeat(20), at, signature }), false);
  assert.equal(await verifyProof({ address: acct.address, did, at: at - 3600e3, signature }), false);
});
