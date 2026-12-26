// Testnet end-to-end: a custodial user DID grants the issuer `issue` and the checker agent `check`; the issuer writes a
// pass; the agent asks yes/no; the agent is refused `issue`; the issuer revokes; the agent gets no.
// Uses a throwaway test wallet address, not a real user. Reads keys from .env.local, prints none.
import { readFileSync } from "fs";
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2]; }
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
Object.assign(process.env, { T3N_CONTRACT_ID: ids.contractName, T3N_SERVICE_DID: ids.serviceDid });

const { invoke, getNodeUrl, getContractVersion, fanOutGrant } = await import("@terminal3/t3n-sdk");
const { userSession, grantIssuer } = await import("../lib/t3user.js");
const { issuePass } = await import("../lib/t3.js");
async function tenantSession() {
  const { T3nClient, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput } = await import("@terminal3/t3n-sdk");
  const KEY = process.env.T3N_API_KEY!, address = eth_get_address(KEY);
  const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
  await t3n.handshake();
  return { t3n, did: (await t3n.authenticate(createEthAuthInput(address))).value };
}

const WALLET = "0x000000000000000000000000000000000000dEaD"; // test only
// --as-tenant: the developer's own DID plays the user (it has credits); otherwise a custodial DID for WALLET.
const { t3n, did } = process.argv.includes("--as-tenant") ? await tenantSession() : await userSession(WALLET);
console.log("user DID:", did);
await grantIssuer(t3n);
await t3n.updateMemberDelegation(fanOutGrant({ grantee: ids.agentDid, contract_id: ids.contractName, scopes: [], allowed_hosts: [] }, ["check"]));
console.log("granted issuer:issue+revoke, agent:check");

const version = await getContractVersion(getNodeUrl(), ids.contractName);
const call = (apiKey: string, function_name: string, input: unknown) =>
  invoke({ baseUrl: getNodeUrl(), apiKey, request: { contract_id: ids.contractName, contract_version: version, function_name, pii_did: did, input } });
const agent = (fn: string, input: unknown) => call(process.env.AGENT_API_KEY!, fn, input);

console.log("issue:", JSON.stringify(await issuePass(did, { human: true, score: 80, has_pass: true })));
console.log("agent check:", JSON.stringify(await agent("check", { rules: { min_score: 70, has_pass: true } })));
try { await agent("issue", { human: true, score: 100, has_pass: true }); console.log("UNEXPECTED: agent could issue"); }
catch (e) { console.log("agent issue refused, as expected:", (e as any).status); }
if (!version.startsWith("0.1")) { // limits, log and places arrived in 0.2
  const me = (function_name: string, input: unknown) => t3n.executeAndDecode({ contract_id: ids.contractName, contract_version: version, function_name, input });
  const agentId = ids.agentDid.slice("did:t3n:".length);
  console.log("limit to shop.example:", JSON.stringify(await me("limit", { agent: agentId, days: 1, per_day: 3, places: ["shop.example"] })));
  console.log("ask for shop.example:", JSON.stringify(await agent("check", { place: "shop.example", visitor: true })));
  console.log("ask for other.example, expect refused:", JSON.stringify(await agent("check", { place: "other.example" })));
  console.log("stop all:", JSON.stringify(await me("limit", { stopped: true })));
  console.log("ask while stopped, expect refused:", JSON.stringify(await agent("check", { place: "shop.example" })));
  console.log("start again:", JSON.stringify(await me("limit", { stopped: false })));
  console.log("owner's page:", JSON.stringify(await me("overview", {})));
}
console.log("revoke:", JSON.stringify(await call(process.env.T3N_SERVICE_API_KEY!, "revoke", {})));
console.log("agent check after revoke:", JSON.stringify(await agent("check", {})));
const { formatTokens } = await import("@terminal3/t3n-sdk");
if (process.argv.includes("--as-tenant")) console.log("balance after:", formatTokens((await t3n.getBalance()).available));
