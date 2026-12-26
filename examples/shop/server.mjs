// A shop where agents with a human behind them see the member price. Run: node examples/shop/server.mjs
import { createServer } from "node:http";
import { connect } from "../../packages/js/src/index.js";
import { next, fetchAsHuman } from "../../packages/js/src/gate.js";

const pass = await connect({ sandbox: true }), host = "127.0.0.1:8801";
const member = next({ place: host, publicKey: await pass.publicKey(), secret: crypto.randomUUID() }, async () => Response.json({ item: "Desk lamp", price: 24, note: "member price" }));

const server = createServer(async (req, res) => {
  const r = req.url === "/lamp/member" ? await member(new Request(`http://${host}${req.url}`, { headers: req.headers }), {}) : Response.json({ item: "Desk lamp", price: 30 });
  res.writeHead(r.status, { "content-type": "application/json" }).end(await r.text());
}).listen(8801, "127.0.0.1", async () => {
  for (const user of ["ada", "dee"]) { const r = await fetchAsHuman(`http://${host}/lamp/member`, { pass, user }); console.log(user, r.status, await r.json()); }
  if (process.argv.includes("--once")) server.close();
});
