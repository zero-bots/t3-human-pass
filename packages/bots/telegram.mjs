// Telegram door bot. Someone asks to join, the bot sends one question, a receipt opens the door.
// It asks for no wallet, photo or phone number, and forgets the answer once the person is in.
//   TELEGRAM_BOT_TOKEN=... YESPER_URL=http://127.0.0.1:8787 node packages/bots/telegram.mjs
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { verifyReceipt } from "../js/src/receipt.js";

export function createDoor({ api, publicKey, walletUrl, now = () => Date.now() / 1000 }) {
  const waiting = new Map(); // private chat -> what we are waiting for
  return async function onUpdate(u) {
    const j = u.chat_join_request;
    if (j) {
      const place = `telegram:${j.chat.id}`, nonce = randomUUID();
      waiting.set(j.user_chat_id, { chat: j.chat.id, user: j.from.id, place, nonce, until: now() + 300 });
      const link = `${walletUrl}?ask=1&place=${encodeURIComponent(place)}&nonce=${nonce}`;
      return api("sendMessage", { chat_id: j.user_chat_id, text: `${j.chat.title} lets humans in. Open your pass, allow one question, and paste the receipt here within 5 minutes.\n\nThe group sees only that you got in.`, reply_markup: { inline_keyboard: [[{ text: "Open my pass", url: link }]] } });
    }
    const m = u.message, w = m && waiting.get(m.chat.id);
    if (!m?.text || !w) return;
    if (w.until < now()) { waiting.delete(m.chat.id); await api("declineChatJoinRequest", { chat_id: w.chat, user_id: w.user }); return api("sendMessage", { chat_id: m.chat.id, text: "Time is up. Ask to join again when you're ready." }); }
    try {
      const r = await verifyReceipt(m.text.trim(), publicKey, { place: w.place, nonce: w.nonce, now: now() });
      if (!r.ok || !r.answers.verified_human) throw new Error("no");
    } catch { return api("sendMessage", { chat_id: m.chat.id, text: "That receipt doesn't open this door. Open your pass again and paste the new one." }); }
    waiting.delete(m.chat.id);
    await api("approveChatJoinRequest", { chat_id: w.chat, user_id: w.user });
    return api("sendMessage", { chat_id: m.chat.id, text: "You're in." });
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const token = process.env.TELEGRAM_BOT_TOKEN, base = process.env.YESPER_URL; if (!token || !base) throw new Error("Set TELEGRAM_BOT_TOKEN and YESPER_URL.");
  const api = async (method, body) => { const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), j = await r.json(); if (!j.ok) throw new Error(`${method}: ${j.description}`); return j.result; };
  const door = createDoor({ api, publicKey: await (await fetch(`${base}/v1/public-key`)).json(), walletUrl: process.env.WALLET_URL || "https://yesper.gmcrypto.work/wallet.html" });
  if (process.env.MENU) await api("setChatMenuButton", { menu_button: { type: "web_app", text: "My pass", web_app: { url: process.env.WALLET_URL || "https://yesper.gmcrypto.work/wallet.html" } } });
  console.log("Door bot is running. Make it an admin with permission to add members, and turn on join requests.");
  for (let offset = 0; ;) { try { for (const u of await api("getUpdates", { offset, timeout: 50, allowed_updates: ["chat_join_request", "message"] })) { offset = u.update_id + 1; await door(u).catch((e) => console.error(e.message)); } } catch (e) { console.error(e.message); await new Promise((r) => setTimeout(r, 3000)); } }
}
