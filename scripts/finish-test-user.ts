// Developer test (not a real user): finish the flow for the email-registered test DID of a test wallet.
// Balances before/after show whether the 10,000-credit grant hold is returned. Prints no keys, no email.
// usage: npx tsx scripts/finish-test-user.ts [wallet]
import { readFileSync } from "fs";
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2].trim(); }
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
Object.assign(process.env, { T3N_CONTRACT_ID: ids.contractName, T3N_SERVICE_DID: ids.serviceDid });
const sdk = await import("@terminal3/t3n-sdk");
const { userSession } = await import("../lib/t3user.js");
const { issuePass } = await import("../lib/t3.js");
const fmt = (b: any) => `available ${sdk.formatTokens(b.available)}, reserved ${sdk.formatTokens(b.reserved)}`;

const wallet = process.argv[2] || "0x000000000000000000000000000000000000bEEF";
const { t3n, did } = await userSession(wallet);
console.log("test user DID:", did, "| balance:", fmt(await t3n.getBalance()));
try { await t3n.submitUserInput({ profile: {}, organisationDid: ids.orgDid.replace("did:t3n:", "") }); console.log("org attribution: ok"); }
catch (e) { console.log("org attribution:", (e as Error).message.slice(0, 200)); }

console.log("issue (developer test pass):", JSON.stringify(await issuePass(did, { human: true, score: 80, has_pass: true })));
const v = await sdk.getContractVersion(sdk.getNodeUrl(), ids.contractName);
const r = await sdk.invoke({ baseUrl: sdk.getNodeUrl(), apiKey: process.env.AGENT_API_KEY!, request: { contract_id: ids.contractName, contract_version: v, function_name: "check", pii_did: did, input: { rules: { min_score: 70, has_pass: true } } } });
console.log("agent check:", JSON.stringify(r));
console.log("test user balance after:", fmt(await t3n.getBalance()));

const KEY = process.env.T3N_API_KEY!, address = sdk.eth_get_address(KEY);
const admin = new sdk.T3nClient({ trustAnchor: await sdk.resolveTrustAnchor("testnet"), wasmComponent: await sdk.loadWasmComponent(), handlers: { EthSign: sdk.metamask_sign(address, undefined, KEY) } });
await admin.handshake(); await admin.authenticate(sdk.createEthAuthInput(address));
console.log("developer balance:", fmt(await admin.getBalance()));
