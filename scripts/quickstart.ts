// Step 3 of the T3 guide: one authenticated call on testnet. Reads T3N_API_KEY from the environment; never prints it.
import { T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, eth_get_address, metamask_sign, createEthAuthInput, TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

setEnvironment("testnet");
const KEY = process.env.T3N_API_KEY;
if (!KEY) { console.error("T3N_API_KEY is not set in this shell."); process.exit(1); }
const wasmComponent = await loadWasmComponent();
const address = eth_get_address(KEY);
const t3n = new T3nClient({ trustAnchor: await resolveTrustAnchor("testnet"), wasmComponent, handlers: { EthSign: metamask_sign(address, undefined, KEY) } });
await t3n.handshake();
const did = await t3n.authenticate(createEthAuthInput(address));
console.log("Connected as:", did.value);
const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid: did.value });
await tenant.tenant.me();
console.log("TenantClient ready.");

// Step 3: register the Human Pass contract (tail "pass") and its two private maps.
import { readFile, writeFile } from "fs/promises";
import { getContractVersion } from "@terminal3/t3n-sdk";

const WASM_PATH = "contract/target/wasm32-wasip2/release/human_pass.wasm";
const CONTRACT_TAIL = "pass";
const CONTRACT_VERSION = process.env.CONTRACT_VERSION || "0.2.0";
const tenantDid = did.value;
const tenantId = tenantDid.slice("did:t3n:".length);
const contractName = `z:${tenantId}:${CONTRACT_TAIL}`;

if (process.argv.includes("--register")) {
  let contractId: number | undefined;
  try {
    const r = await tenant.contracts.register({ tail: CONTRACT_TAIL, version: CONTRACT_VERSION, wasm: await readFile(WASM_PATH) });
    contractId = r.contract_id; // returned only here: keep it
    console.log(`registered ${contractName} as contract id ${contractId}`);
    await writeFile("t3n-ids.local.json", JSON.stringify({ tenantDid, contractName, contractId, version: CONTRACT_VERSION }, null, 2));
  } catch (err) {
    if (!/not higher than current version/i.test(String((err as Error).message))) throw err;
    console.log(`${contractName} ${CONTRACT_VERSION} already registered; raise CONTRACT_VERSION for a new build.`);
  }
  if (contractId !== undefined) {
    const acl = { writers: { only: [contractId] }, readers: { only: [contractId] } };
    for (const tail of ["pass", "policy", "log", "config"]) {
      try { await tenant.maps.create({ tail, visibility: "private", ...acl }); console.log(`created map z:${tenantId}:${tail}`); }
      catch (err) {
        if (!/already.?exists/i.test(String((err as Error).message))) throw err;
        await tenant.maps.update(tail, acl); console.log(`map z:${tenantId}:${tail} now granted to ${contractId}`);
      }
    }
  }
}

// Self call: the tenant asks about its own (absent) pass. Expect verified_human=false.
if (process.argv.includes("--self-check")) {
  const contractVersion = await getContractVersion(getNodeUrl(), contractName);
  const r = await t3n.executeAndDecode({ contract_id: contractName, contract_version: contractVersion, function_name: "check", input: { rules: { min_score: 50 } } });
  console.log("check (self):", JSON.stringify(r));
}
