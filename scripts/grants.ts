// Print the tenant's own delegation rows for our contract.
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput } from "@terminal3/t3n-sdk";
setEnvironment("testnet");
const KEY = process.env.T3N_API_KEY!, address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake(); await t3n.authenticate(createEthAuthInput(address));
console.log(JSON.stringify(await (t3n as any).getMemberDelegation(), null, 1).slice(0, 3000));
