// One-time T3N setup on top of quickstart (path B): ZeroBots organisation, issuer service, checker agent, funding,
// and config.issuer in the contract's map. Not idempotent on T3N, so every created DID is saved to
// t3n-ids.local.json and reused. API keys go only to .env.local (gitignored); this script never prints them.
import { readFile, writeFile, appendFile } from "fs/promises";
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput, TenantClient, getNodeUrl, toBaseUnits, formatTokens } from "@terminal3/t3n-sdk";

setEnvironment("testnet");
const KEY = process.env.T3N_API_KEY!;
const address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake();
const tenantDid = (await t3n.authenticate(createEthAuthInput(address))).value;
const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });

const IDS = "t3n-ids.local.json";
const ids = JSON.parse(await readFile(IDS, "utf8"));
const save = () => writeFile(IDS, JSON.stringify(ids, null, 2));
const secret = (name: string, value: string) => appendFile(".env.local", `${name}=${value}\n`);

if (!ids.orgDid) {
  ids.orgDid = (await t3n.createOrganisation("ZeroBots")).value; await save();
  console.log("created organisation", ids.orgDid);
}
if (!ids.serviceDid) {
  const s = await t3n.createService(ids.orgDid, "ZeroBots issuer");
  ids.serviceDid = s.serviceDid.value ?? s.serviceDid; await save();
  await secret("T3N_SERVICE_API_KEY", s.apiKey);
  console.log("created issuer service", ids.serviceDid, "(key saved to .env.local)");
}
if (!ids.agentDid) {
  const a = await t3n.createAgent(ids.orgDid, "ZeroBots human check");
  ids.agentDid = a.agentDid.value; await save();
  await secret("AGENT_API_KEY", a.apiKey);
  console.log("created checker agent", ids.agentDid, "(key saved to .env.local)");
}
if (process.argv.includes("--fund")) {
  await t3n.fundAgent(ids.serviceDid, toBaseUnits(20), { note: "issuer start" });
  await t3n.fundAgent(ids.agentDid, toBaseUnits(5), { note: "checker start" });
  console.log("funded issuer 20, checker 5");
}
if (process.argv.includes("--config")) {
  await tenant.executeControl("map-entry-set", { map_name: tenant.canonicalName("config"), key: "issuer", value: ids.serviceDid.slice("did:t3n:".length) });
  console.log("config.issuer set to", ids.serviceDid);
}
console.log("my balance:", formatTokens((await t3n.getBalance()).available));
