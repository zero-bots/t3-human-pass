import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../js/src/index.js";
import { createGateway } from "../js/src/gateway.js";
import { createDoor } from "./telegram.mjs";
import { createDiscordDoor } from "./discord.mjs";

const setup = async () => { const h = await createGateway(), p = await connect({ url: "http://x", fetch: (u, o) => h(new Request(u, o)) }); return [p, await p.publicKey()]; };
const join = { chat_join_request: { chat: { id: -5, title: "Club" }, from: { id: 9 }, user_chat_id: 9 } };

test("Telegram: a fresh receipt for this group opens the door, others don't", async () => {
  const [p, publicKey] = await setup(), sent = []; let t = Date.now() / 1000;
  const door = createDoor({ api: async (m, b) => { sent.push([m, b]); }, publicKey, walletUrl: "https://w.example", now: () => t }), say = (text) => door({ message: { chat: { id: 9 }, text } });
  await door(join); const nonce = new URL(sent[0][1].reply_markup.inline_keyboard[0][0].url).searchParams.get("nonce");
  await say((await p.ask("ada", { place: "telegram:-6", nonce })).receipt); await say((await p.ask("dee", { place: "telegram:-5", nonce })).receipt); await say("hello");
  assert.ok(!sent.some(([m]) => m === "approveChatJoinRequest"));
  await say((await p.ask("ada", { place: "telegram:-5", nonce })).receipt); assert.deepEqual(sent.at(-2), ["approveChatJoinRequest", { chat_id: -5, user_id: 9 }]);
  await door(join); t += 301; await say("late"); assert.equal(sent.at(-2)[0], "declineChatJoinRequest");
});

test("Discord: role on, one use per receipt, role off after 30 days, unsigned calls refused", async () => {
  const [p, publicKey] = await setup(), calls = []; let t = Date.now() / 1000;
  const pair = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]), toHex = (b) => Buffer.from(b).toString("hex");
  const door = createDiscordDoor({ api: async (...a) => { calls.push(a.join(" ")); }, publicKey, discordKey: toHex(await crypto.subtle.exportKey("raw", pair.publicKey)), role: "7", now: () => t });
  const headers = { "x-signature-timestamp": "1", "x-signature-ed25519": toHex(await crypto.subtle.sign("Ed25519", pair.privateKey, Buffer.from("1{}"))) };
  assert.equal(await door.trusted(headers, "{}"), true); assert.equal(await door.trusted(headers, "{ }"), false); assert.equal(await door.trusted({}, "{}"), false);
  const { receipt } = await p.ask("ada", { place: "discord:1" }), i = (u) => ({ type: 2, guild_id: "1", member: { user: { id: u } }, data: { name: "human", options: [{ value: receipt }] } });
  await door.interaction(i("2")); await door.interaction(i("3")); assert.deepEqual(calls, ["PUT /guilds/1/members/2/roles/7"]);
  t += 31 * 86400; await door.sweep(); assert.equal(calls[1], "DELETE /guilds/1/members/2/roles/7");
});
