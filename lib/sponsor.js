// Pays a new person's Terminal 3 start-up credits from our organisation, once per DID and up to a fixed number of people.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";

export const START = 11_000; // 10,000 must be available before a first grant, plus room for about 440 of real use
const file = () => process.env.SPONSOR_DB || "data/sponsored.json";
export function readSponsored() {
  try { return JSON.parse(readFileSync(file(), "utf8")); }
  catch (e) { if (e.code === "ENOENT") return []; throw e; } // a damaged file must stop payments, not restart the count
}
const save = (all) => { mkdirSync(dirname(file()), { recursive: true }); writeFileSync(file() + ".tmp", JSON.stringify(all, null, 1)); renameSync(file() + ".tmp", file()); };

async function openAdmin() {
  const sdk = await import("@terminal3/t3n-sdk"), env = process.env.T3N_ENV || "testnet", key = process.env.T3N_ADMIN_KEY;
  if (!key || !process.env.T3N_ORG_DID) throw new Error("T3N_ADMIN_KEY or T3N_ORG_DID missing");
  sdk.setEnvironment(env);
  const address = sdk.eth_get_address(key);
  const t3n = new sdk.T3nClient({ trustAnchor: await sdk.resolveTrustAnchor(env), wasmComponent: await sdk.loadWasmComponent(), handlers: { EthSign: sdk.metamask_sign(address, undefined, key) } });
  await t3n.handshake(); await t3n.authenticate(sdk.createEthAuthInput(address));
  return { member: (org, did) => t3n.addOrganisationMember(org, did), fund: (org, did) => t3n.fundAgent(did, Number(sdk.toBaseUnits(START)), { fromOrg: org, note: "user start" }) };
}

let line = Promise.resolve();
// One at a time, so two sign-ups can never both take the last place.
export function sponsor(did, open = openAdmin) { const p = line.then(() => pay(did, open)); line = p.catch(() => {}); return p; }

async function pay(did, open) {
  const all = readSponsored(), org = process.env.T3N_ORG_DID;
  if (all.some((x) => x.did === did && x.state !== "failed")) return "already";
  if (all.filter((x) => x.state !== "failed").length >= Number(process.env.SIGNUPS_MAX || 10)) throw Object.assign(new Error("batch full"), { reason: "insufficient_credit" });
  const admin = await open();
  try { await admin.member(org, did); } catch (e) { if (!/already/i.test(String(e?.message))) throw e; }
  // Written down before the transfer: after a crash we would rather check by hand than pay twice.
  const row = { did, credits: START, at: new Date().toISOString(), state: "sending" }, rest = all.filter((x) => x.did !== did);
  save([...rest, row]);
  try { await admin.fund(org, did); } catch (e) {
    if (/insufficient|not a member|cannot fund/i.test(`${e?.reason} ${e?.message}`)) save([...rest, { ...row, state: "failed" }]); // refused for certain, nothing moved
    throw e;
  }
  save([...rest, { ...row, state: "paid" }]);
  return "paid";
}
