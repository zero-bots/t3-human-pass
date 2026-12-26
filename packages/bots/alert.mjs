// Tells the team on Telegram when something stops answering, and once more when it is back.
//   TELEGRAM_BOT_TOKEN=… TELEGRAM_CHAT_ID=… node packages/bots/alert.mjs https://t3app.zerobots.network/api/stats
import { pathToFileURL } from "node:url";
export function watcher({ urls, send, fetch: f = fetch, misses = 2 }) {
  const bad = new Map();
  return async () => { for (const u of urls) { let ok = false; try { ok = (await f(u, { signal: AbortSignal.timeout(10_000) })).ok; } catch {} const n = bad.get(u) || 0; if (ok) { bad.set(u, 0); if (n >= misses) await send(`Back: ${u}`); } else { bad.set(u, n + 1); if (n + 1 === misses) await send(`Not answering: ${u}`); } } };
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { TELEGRAM_BOT_TOKEN: t, TELEGRAM_CHAT_ID: chat_id } = process.env, urls = process.argv.slice(2); if (!t || !chat_id || !urls.length) { console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, then pass one or more addresses."); process.exit(1); }
  const run = watcher({ urls, send: (text) => fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id, text }) }).catch(() => console.error("Telegram did not take the message.")) });
  await run(); setInterval(run, 60_000);
}
