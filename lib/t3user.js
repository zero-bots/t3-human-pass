// Acts as a custodial user DID (see userkey.js): sign in, then grant the issuer service `issue` on our contract.
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, metamask_sign, createEthAuthInput, fanOutGrant } from "@terminal3/t3n-sdk";
import { privateKeyToAccount } from "viem/accounts";
import { userKey } from "./userkey.js";

setEnvironment(process.env.T3N_ENV || "testnet");
let wasm;

export async function userSession(wallet) {
  const key = userKey(process.env.T3N_USER_SEED, wallet), address = privateKeyToAccount(key).address.toLowerCase();
  wasm ??= await loadWasmComponent();
  const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor(process.env.T3N_ENV || "testnet"), wasmComponent: wasm, handlers: { EthSign: metamask_sign(address, undefined, key) } });
  await t3n.handshake();
  const did = (await t3n.authenticate(createEthAuthInput(address))).value;
  return { t3n, did };
}

// The user (custodial) lets our issuer write or withdraw their pass, and nothing else.
export async function grantIssuer(t3n) {
  await t3n.updateMemberDelegation(fanOutGrant({ grantee: process.env.T3N_SERVICE_DID, contract_id: process.env.T3N_CONTRACT_ID, scopes: [], allowed_hosts: [] }, ["issue", "revoke"]));
}
