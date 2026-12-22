// Local test server: maps .env.local names to the app's names and starts next on :3004. Prints no values.
import { readFileSync } from "fs";
import { spawn } from "child_process";
const env = { ...process.env };
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) env[m[1]] ??= m[2].trim(); }
const ids = JSON.parse(readFileSync("t3n-ids.local.json", "utf8"));
Object.assign(env, { T3N_CONTRACT_ID: ids.contractName, T3N_SERVICE_DID: ids.serviceDid, T3N_AGENT_DID: ids.agentDid, T3N_AGENT_API_KEY: env.T3N_AGENT_API_KEY || env.AGENT_API_KEY, PORT: "3004" });
spawn("npx", ["next", "start", "-p", "3004"], { env, stdio: "inherit", shell: true });
