// Admin: attach a custodial user DID to the ZeroBots org and fund it from the organisation balance.
// The app does this by itself (lib/sponsor.js); this is for repairs by hand.
// usage: tsx scripts/fund-user.ts <userDid> <credits>
import { readFileSync } from "fs";
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput, toBaseUnits, formatTokens } from "@terminal3/t3n-sdk";
setEnvironment("testnet");
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
const KEY = process.env.T3N_API_KEY!, address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent: await loadWasmComponent(), handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake(); await t3n.authenticate(createEthAuthInput(address));
const [userDid, credits] = process.argv.slice(2);
if (!process.argv.includes("--no-member")) try { await t3n.addOrganisationMember(ids.orgDid, userDid); console.log("member added"); } catch (e) { console.log("add member:", (e as Error).message.slice(0, 200)); }
await t3n.fundAgent(userDid, toBaseUnits(Number(credits)), { note: "user start", fromOrg: ids.orgDid });
console.log(`funded ${userDid} with ${credits}; my balance:`, formatTokens((await t3n.getBalance()).available));
