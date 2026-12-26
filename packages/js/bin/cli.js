#!/usr/bin/env node
import { createServer } from "node:http";
import { connect } from "../src/index.js";
import { createGateway, SAMPLES } from "../src/gateway.js";

const [cmd = "help", ...rest] = process.argv.slice(2), flag = (n, d) => { const i = rest.indexOf("--" + n); return i < 0 ? d : rest[i + 1]?.startsWith("--") || rest[i + 1] === undefined ? true : rest[i + 1]; };
const env = process.env, options = env.T3N_AGENT_API_KEY && env.T3N_CONTRACT_ID && !rest.includes("--sandbox") ? { t3n: { apiKey: env.T3N_AGENT_API_KEY, contractId: env.T3N_CONTRACT_ID, env: env.T3N_ENV } } : env.HUMAN_PASS_URL ? { url: env.HUMAN_PASS_URL, key: env.HUMAN_PASS_KEY } : { sandbox: true };
const mode = options.t3n ? "Terminal 3" : options.url ? options.url : "sandbox, sample people";

const commands = {
  async sandbox() {
    const port = +flag("port", 8787), handler = await createGateway({ webhooks: true });
    createServer(async (req, res) => {
      const chunks = []; let size = 0; for await (const c of req) { size += c.length; if (size > 1e5) { res.writeHead(413).end(); return; } chunks.push(c); }
      const r = await handler(new Request(`http://${req.headers.host || "localhost"}${req.url}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(chunks) }));
      res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    }).listen(port, "127.0.0.1", () => console.log(`Sandbox on http://127.0.0.1:${port}\nSample people: ${Object.entries(SAMPLES).map(([k, v]) => `${k} (${v})`).join(", ")}`));
  },
  async ask() {
    const user = rest[0]; if (!user || user.startsWith("--")) return console.log("Usage: human-pass ask <person> [--score 70] [--place shop.example] [--purpose text]");
    const p = await connect(options), r = await p.ask(user, { minScore: flag("score") ? +flag("score") : undefined, place: flag("place", ""), purpose: flag("purpose", "") });
    console.log(r.ok ? "YES" : "NO", r.refused ? `(refused: ${r.refused})` : "", `\n${JSON.stringify(r.answers)}\nSource: ${mode}`); process.exitCode = r.ok ? 0 : 1;
  },
  async agent() {
    const t = performance.now(), p = await connect(options.t3n ? { sandbox: true } : options), name = rest[0] && !rest[0].startsWith("--") ? rest[0] : "My agent";
    const mine = await p.call("POST", "/v1/keys", { name }), as = await connect({ url: "http://x", key: mine.key, fetch: (u, o) => relay(p, u, o, mine.key) });
    const q = await as.request("ada", { purpose: "trying the sandbox", days: 1, per_day: 5, places: ["demo.example"] }); console.log(`1. Created ${mine.agent}\n2. Asked ada for permission (${q.review.level} request)`);
    await p.call("POST", "/v1/me/ada", { answer_request: q.id, allow: true }); console.log("3. ada said yes");
    const r = await as.ask("ada", { place: "demo.example" }); console.log(`4. Asked the question: ${r.ok ? "YES" : "NO"}\nDone in ${Math.round(performance.now() - t)} ms, all in the sandbox.\nYour key: ${mine.key}`);
  },
  // Checks the setup and says what to fix.
  async doctor() {
    const say = (ok, what, fix) => { console.log(`${ok ? "ok  " : "FIX "} ${what}${ok ? "" : `\n     ${fix}`}`); if (!ok) process.exitCode = 1; };
    say(+process.versions.node.split(".")[0] >= 20, `Node ${process.versions.node}`, "Install Node 20 or newer.");
    console.log(`     Using: ${mode}`);
    if (env.T3N_AGENT_API_KEY || env.T3N_CONTRACT_ID) {
      say(!!env.T3N_AGENT_API_KEY, "T3N_AGENT_API_KEY is set", "Create an agent on Terminal 3 and set its key.");
      say(/^z:[0-9a-f]+:[a-z-]+$/.test(env.T3N_CONTRACT_ID || ""), "T3N_CONTRACT_ID looks right", "It should look like z:52928ef6…:pass.");
      say(["testnet", "production", undefined].includes(env.T3N_ENV), "T3N_ENV", "Use testnet or production.");
    }
    try { const p = await connect(options); if (options.t3n) say(true, "Terminal 3 answered", ""); else { const r = await p.ask("ada"); say(r.ok, "A sample question gets a yes", "Restart the sandbox."); } } catch (e) { say(false, "Connection", e.message); }
  },
  async mcp() { const { serveMcp } = await import("../src/mcp.js"); await serveMcp(options); },
  async help() { console.log("human-pass <command>\n\n  agent [name]   create a sample agent, get permission and ask, in one go\n  ask <person>   ask one question\n  sandbox        run the practice API on your machine (--port 8787)\n  mcp            serve the question to Claude and other MCP clients\n  doctor         check your setup"); },
};
const relay = (p, u, o, key) => p.call(o.method, new URL(u).pathname, o.body ? JSON.parse(o.body) : undefined, key).then((j) => Response.json(j));
(commands[cmd] || commands.help)().catch((e) => { console.error(e.message); process.exitCode = 1; });
