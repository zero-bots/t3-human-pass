// Server-side T3N calls as the ZeroBots issuer service (stateless invoke with the service's API key).
import { invoke, getContractVersion, getNodeUrl, setEnvironment } from "@terminal3/t3n-sdk";

setEnvironment(process.env.T3N_ENV || "testnet");
const CONTRACT = () => process.env.T3N_CONTRACT_ID;

export async function issuePass(userDid, pass) {
  const baseUrl = getNodeUrl();
  return invoke({
    baseUrl,
    apiKey: process.env.T3N_SERVICE_API_KEY,
    request: { contract_id: CONTRACT(), contract_version: await getContractVersion(baseUrl, CONTRACT()), function_name: "issue", pii_did: userDid, input: pass },
  });
}

// The ZeroBots checker agent asks the yes/no question for this user (it was granted `check` only).
export async function agentCheck(userDid) {
  const baseUrl = getNodeUrl();
  return invoke({
    baseUrl,
    apiKey: process.env.T3N_AGENT_API_KEY,
    request: { contract_id: CONTRACT(), contract_version: await getContractVersion(baseUrl, CONTRACT()), function_name: "check", pii_did: userDid, input: { rules: { min_score: 50, has_pass: true } } },
  });
}
