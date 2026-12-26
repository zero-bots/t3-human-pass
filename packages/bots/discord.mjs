// Discord door: /human <receipt> gives a role, and the role goes away when it is no longer backed by a fresh answer.
//   DISCORD_BOT_TOKEN, DISCORD_PUBLIC_KEY, DISCORD_ROLE_ID, HUMAN_PASS_URL, then set the interactions URL in Discord.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { verifyReceipt } from "../js/src/receipt.js";

const hex = (s) => Uint8Array.from(String(s).match(/../g) || [], (x) => parseInt(x, 16));

export function createDiscordDoor({ api, publicKey, discordKey, role, keepDays = 30, now = () => Date.now() / 1000, members = new Map(), used = new Set() }) {
  const say = (content) => ({ type: 4, data: { content, flags: 64 } });
  return {
    // Discord signs every call. Anything unsigned is refused.
    async trusted(headers, body) {
      try {
        const key = await crypto.subtle.importKey("raw", hex(discordKey), "Ed25519", false, ["verify"]);
        return await crypto.subtle.verify("Ed25519", key, hex(headers["x-signature-ed25519"]), new TextEncoder().encode(headers["x-signature-timestamp"] + body));
      } catch { return false; }
    },
    async interaction(i) {
      if (i.type === 1) return { type: 1 };
      if (i.data?.name !== "human" || !i.member) return say("Use /human inside the server.");
      try {
        const r = await verifyReceipt(i.data.options?.[0]?.value, publicKey, { place: `discord:${i.guild_id}`, now: now() });
        if (!r.ok || !r.answers.verified_human || used.has(r.digest)) throw new Error("no");
        used.add(r.digest);
      } catch { return say("That receipt doesn't work here. Make a new one for this server."); }
      await api("PUT", `/guilds/${i.guild_id}/members/${i.member.user.id}/roles/${role}`);
      members.set(`${i.guild_id}/${i.member.user.id}`, now() + keepDays * 86400);
      return say(`Done. The role lasts ${keepDays} days.`);
    },
    async sweep() { for (const [k, until] of members) if (until <= now()) { const [g, m] = k.split("/"); await api("DELETE", `/guilds/${g}/members/${m}/roles/${role}`); members.delete(k); } },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const e = process.env; for (const k of ["DISCORD_BOT_TOKEN", "DISCORD_PUBLIC_KEY", "DISCORD_ROLE_ID", "HUMAN_PASS_URL"]) if (!e[k]) throw new Error(`Set ${k}.`);
  const api = async (method, path) => { const r = await fetch(`https://discord.com/api/v10${path}`, { method, headers: { authorization: `Bot ${e.DISCORD_BOT_TOKEN}` } }); if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); };
  const door = createDiscordDoor({ api, publicKey: await (await fetch(`${e.HUMAN_PASS_URL}/v1/public-key`)).json(), discordKey: e.DISCORD_PUBLIC_KEY, role: e.DISCORD_ROLE_ID });
  setInterval(() => door.sweep().catch((x) => console.error(x.message)), 3600e3);
  createServer(async (req, res) => {
    let body = ""; for await (const c of req) { body += c; if (body.length > 1e5) return res.writeHead(413).end(); }
    if (!(await door.trusted(req.headers, body))) return res.writeHead(401).end();
    const out = await door.interaction(JSON.parse(body)).catch((x) => { console.error(x.message); return { type: 4, data: { content: "Discord refused the role change. Check the bot's permissions.", flags: 64 } }; });
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
  }).listen(+(e.PORT || 8790));
}
