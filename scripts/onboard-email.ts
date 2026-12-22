// Testnet: can a brand-new user DID be registered (email OTP) so our org can fund it, then grant + issue + check?
// Interactive: asks for an email and the OTP code that Terminal 3 emails. Prints no keys.
// usage: npx tsx scripts/onboard-email.ts <wallet 0x...>
import { readFileSync } from "fs";
import { createInterface } from "readline/promises";
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2].trim(); }
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
Object.assign(process.env, { T3N_CONTRACT_ID: ids.contractName, T3N_SERVICE_DID: ids.serviceDid });
const sdk = await import("@terminal3/t3n-sdk");
const { userSession, grantIssuer } = await import("../lib/t3user.js");
const rl = createInterface({ input: process.stdin, output: process.stdout });
const step = (s: string, v?: unknown) => console.log(`\n== ${s}`, v === undefined ? "" : JSON.stringify(v));

const wallet = process.argv[2] || "0x000000000000000000000000000000000000bEEF";
const { t3n, did } = await userSession(wallet);
step("user DID", did);

const email = (await rl.question("Email to register this test user (you will get a code): ")).trim();
const request = { emailChannel: { emailAddress: email } };
await t3n.otpRequest(request); step("code sent");
const otpCode = (await rl.question("Code from the email: ")).trim();
const v = await t3n.otpVerify({ otpCode, request });
step("otpVerify", { status: v.status, isNewProfile: v.isNewProfile, mergeSuggestion: !!v.mergeSuggestion });
try { step("submitUserInput", await t3n.submitUserInput({ profile: { email_address: email }, organisationDid: ids.orgDid.replace("did:t3n:", "") })); }
catch (e) { step("submitUserInput FAILED", (e as Error).message.slice(0, 300)); }

// Admin side: attach to the org and fund from the developer balance.
const KEY = process.env.T3N_API_KEY!, address = sdk.eth_get_address(KEY);
const admin = new sdk.T3nClient({ trustAnchor: await sdk.resolveTrustAnchor("testnet"), wasmComponent: await sdk.loadWasmComponent(), handlers: { EthSign: sdk.metamask_sign(address, undefined, KEY) } });
await admin.handshake(); await admin.authenticate(sdk.createEthAuthInput(address));
try { await admin.addOrganisationMember(ids.orgDid, did); step("addOrganisationMember ok"); } catch (e) { step("addOrganisationMember FAILED", (e as Error).message.slice(0, 300)); }
try { await admin.fundAgent(did, sdk.toBaseUnits(10050), { note: "user start" }); step("funded 10050"); } catch (e) { step("fund FAILED", (e as Error).message.slice(0, 300)); }

try { await grantIssuer(t3n); await t3n.updateMemberDelegation(sdk.fanOutGrant({ grantee: ids.agentDid, contract_id: ids.contractName, scopes: [], allowed_hosts: [] }, ["check"])); step("grants ok"); }
catch (e) { step("grants FAILED", (e as Error).message.slice(0, 300)); }
rl.close();
