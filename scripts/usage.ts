// Admin: signed per-organisation usage report for the last 24 h (this is the traction proof T3 asks for).
import { readFileSync } from "fs";
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput, getNodeUrl, createUsageReportClientFromSession } from "@terminal3/t3n-sdk";
setEnvironment("testnet");
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
const KEY = process.env.T3N_API_KEY!, address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake(); await t3n.authenticate(createEthAuthInput(address));
const r = await createUsageReportClientFromSession(t3n, getNodeUrl()).getOrgUsageReport({ orgDid: ids.orgDid, fromMs: Date.now() - 86400e3, toMs: Date.now() });
console.log(JSON.stringify(r, (k, v) => typeof v === "bigint" ? v.toString() : v, 1).slice(0, 4000));
