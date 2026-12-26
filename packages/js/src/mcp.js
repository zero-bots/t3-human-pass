// MCP server over stdin/stdout, so Claude and other MCP clients can ask directly.
import { createInterface } from "node:readline";
import { connect } from "./index.js";

const TOOLS = [
  { name: "ask_human", description: "Ask if a real human stands behind an account. Returns yes or no answers, never who the person is.", inputSchema: { type: "object", required: ["user"], properties: { user: { type: "string", description: "The person's DID. In the sandbox: ada, bo, cy or dee." }, place: { type: "string", description: "The shop or site this is for" }, purpose: { type: "string", description: "Why you are asking. The person can read this." }, minScore: { type: "integer", enum: [50, 70, 90] } } } },
  { name: "check_usage", description: "How many questions this agent has asked, and why some were refused.", inputSchema: { type: "object", properties: {} } },
];

export async function serveMcp(options = {}, input = process.stdin, output = process.stdout) {
  let pass; const reply = (id, x) => output.write(JSON.stringify({ jsonrpc: "2.0", id, ...x }) + "\n");
  for await (const line of createInterface({ input })) {
    if (!line.trim()) continue;
    let m; try { m = JSON.parse(line); } catch { reply(null, { error: { code: -32700, message: "Not JSON" } }); continue; }
    if (m.id === undefined) continue;
    if (m.method === "initialize") reply(m.id, { result: { protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "human-pass", version: "0.2.0" } } });
    else if (m.method === "ping") reply(m.id, { result: {} });
    else if (m.method === "tools/list") reply(m.id, { result: { tools: TOOLS } });
    else if (m.method === "tools/call") {
      try {
        pass ??= await connect(options); const { name, arguments: a = {} } = m.params || {}; let out;
        if (name === "ask_human") { const { user, ...o } = a; out = await pass.ask(user, o); } else if (name === "check_usage") out = pass.usage ? await pass.usage() : { note: "Read usage from Terminal 3's own report." }; else throw new Error(`No tool called ${name}`);
        reply(m.id, { result: { content: [{ type: "text", text: JSON.stringify(out) }] } });
      } catch (e) { reply(m.id, { result: { isError: true, content: [{ type: "text", text: e.message }] } }); }
    } else reply(m.id, { error: { code: -32601, message: "Unknown method" } });
  }
}
