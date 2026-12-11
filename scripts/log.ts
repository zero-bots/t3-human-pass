// Admin: last activity-log rows for the org (who called what, for whom, outcome).
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput, formatTokens } from "@terminal3/t3n-sdk";
setEnvironment("testnet");
const KEY = process.env.T3N_API_KEY!, address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake(); await t3n.authenticate(createEthAuthInput(address));
const page = await t3n.getActivityLog({ limit: 15 });
for (const e of page.entries) console.log(e.seq_no, e.caller_type, e.actor.slice(-8), "for", e.on_behalf_of.slice(-8), e.function, e.outcome, JSON.stringify(e.custom ?? {}));
console.log("my balance:", formatTokens((await t3n.getBalance()).available));
