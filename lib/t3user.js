// Acts as a custodial user DID (see userkey.js): sign in, then grant the issuer service `issue` on our contract.
import { getContractVersion, getNodeUrl, T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, metamask_sign, createEthAuthInput, fanOutGrant } from "@terminal3/t3n-sdk";
import { privateKeyToAccount } from "viem/accounts";
import { userKey } from "./userkey.js";
import { sponsor } from "./sponsor.js";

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

// Sign-up sessions live in memory for 15 minutes so the OTP request and verify use the same T3N session.
const live = new Map();
async function cachedSession(wallet) {
  const k = wallet.toLowerCase(), hit = live.get(k);
  if (hit && Date.now() - hit.at < 15 * 60e3) return hit;
  const s = { ...(await userSession(wallet)), at: Date.now() };
  live.set(k, s);
  for (const [key, v] of live) if (Date.now() - v.at > 15 * 60e3) live.delete(key);
  return s;
}

// Step 1: Terminal 3 emails a code to the user. The email goes only to T3N; we never store or log it.
export async function requestOtp(wallet, email) {
  const { t3n, did } = await cachedSession(wallet);
  await t3n.otpRequest({ emailChannel: { emailAddress: email } });
  return did;
}

// The person's own calls, signed with the key we hold for them: overview, limit and forget.
export async function asUser(wallet, function_name, input = {}) {
  const { t3n, did } = await cachedSession(wallet), contract_id = process.env.T3N_CONTRACT_ID;
  return { did, result: await t3n.executeAndDecode({ contract_id, contract_version: await getContractVersion(getNodeUrl(), contract_id), function_name, input }) };
}

// Step 2: verify the code, register the DID with Terminal 3, then grant our issuer `issue`+`revoke` and the ZeroBots checker agent `check`.
export async function verifyAndRegister(wallet, email, otpCode, firstName, lastName, step = () => {}) {
  const { t3n, did } = await cachedSession(wallet);
  const v = await t3n.otpVerify({ otpCode, request: { emailChannel: { emailAddress: email } } });
  if (v.status === "otp_failed" || v.status === "otp_expired") return { did, error: v.status };
  if (v.mergeSuggestion) return { did, error: "email_in_use" };
  step("account");
  // Testnet self-admit claims T3 welcome credits for the user; off unless Terminal 3 approves (T3N_SELF_ADMIT=true).
  const selfAdmit = process.env.T3N_SELF_ADMIT === "true";
  const r = await t3n.submitUserInput({ profile: { first_name: firstName, last_name: lastName }, ...(selfAdmit ? { becomeDevTenant: true } : { organisationDid: process.env.T3N_ORG_DID?.replace("did:t3n:", "") }) });
  if (!selfAdmit) { step("credits"); await sponsor(did); }
  step("permissions");
  await grantIssuer(t3n);
  await t3n.updateMemberDelegation(fanOutGrant({ grantee: process.env.T3N_AGENT_DID, contract_id: process.env.T3N_CONTRACT_ID, scopes: [], allowed_hosts: [] }, ["check"]));
  live.delete(wallet.toLowerCase());
  return { did, admitted: r.tenantAdmit?.status || null };
}
