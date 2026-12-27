// Admin: are we ready to open sign-up? Without --pay it only reads. With --pay it moves 12,000 credits from the
// organisation to the issuer and to the checker, which also proves the organisation has credits. Prints no keys.
// usage: npx tsx scripts/batch-ready.ts [--pay]
import { readFileSync } from "fs";
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2].trim(); }
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
const sdk = await import("@terminal3/t3n-sdk");
sdk.setEnvironment("testnet");
const KEY = process.env.T3N_API_KEY!, address = sdk.eth_get_address(KEY);
const t3n = new sdk.T3nClient({ trustAnchor: await sdk.resolveTrustAnchor("testnet"), wasmComponent: await sdk.loadWasmComponent(), handlers: { EthSign: sdk.metamask_sign(address, undefined, KEY) } });
await t3n.handshake(); const me = (await t3n.authenticate(sdk.createEthAuthInput(address))).value;
const own = await t3n.getBalance();
console.log("signed in as", me, "| own balance:", sdk.formatTokens(own.available), "| contract version:", await sdk.getContractVersion(sdk.getNodeUrl(), ids.contractName));
if (process.argv.includes("--pay")) for (const [name, did] of [["issuer", ids.serviceDid], ["checker", ids.agentDid]])
  try { const r = await t3n.fundAgent(did, Number(sdk.toBaseUnits(12_000)), { fromOrg: ids.orgDid, note: `${name} batch 1` }); console.log(name, "funded 12000 from the organisation, ledger", r.seqNo); }
  catch (e: any) { console.log(name, "NOT funded:", e.reason ?? "", String(e.message).slice(0, 250)); }
