// Stateless signed tokens, in-memory rate limits and the pass register. One pm2 process, so memory is shared.
// shortcut: rate limits reset on restart; fine for one small server, move to Redis if it ever runs more than one process.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { getAddress } from "viem";
import { ENDED } from "./ended.js";

const mac = (s) => createHmac("sha256", process.env.CHALLENGE_SECRET).update(s).digest("hex");

// Sign-ups stay paused until there are credits to pay for them (SIGNUPS_OPEN=true once Terminal 3 adds credits).
// SIGNUPS_MAX caps the batch: 10 people first, then 50, then everyone.
export const signupsOpen = (ended = ENDED) => !ended && process.env.SIGNUPS_OPEN === "true" && readPasses().length < Number(process.env.SIGNUPS_MAX || Infinity);
export const PAUSED = "Sign-up is paused. This batch is full or our test credits have run out.";

// "This browser proved control of this wallet", valid 30 minutes.
export function walletToken(wallet, now = Date.now()) { const b = `w.${getAddress(wallet)}.${now}`; return `${b}.${mac(b)}`; }
export function readWalletToken(t, now = Date.now()) {
  const [k, w, at, sig] = String(t || "").split("."), b = `${k}.${w}.${at}`, want = mac(b);
  if (k !== "w" || !sig || sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  return now - Number(at) <= 30 * 60e3 ? w : null;
}

const hits = new Map();
// true if allowed: at most `max` hits per `windowMs` for this key.
export function allow(key, max, windowMs, now = Date.now()) {
  const a = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (a.length >= max) { hits.set(key, a); return false; }
  a.push(now); hits.set(key, a);
  if (hits.size > 50000) hits.clear(); // memory guard
  return true;
}
export const ipOf = (req) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";

// Register of passes issued by this app: DID + time + a salted hash of the wallet (never the wallet, never the email).
const FILE = process.env.PASS_DB || "data/passes.json";
export const walletHash = (w) => createHash("sha256").update(`${process.env.CHALLENGE_SECRET}|${getAddress(w)}`).digest("hex").slice(0, 16);
const load = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return []; } };
const save = (f, all) => { mkdirSync(f.replace(/[^/]+$/, "") || ".", { recursive: true }); writeFileSync(f + ".tmp", JSON.stringify(all, null, 1)); renameSync(f + ".tmp", f); };
export const readPasses = () => load(FILE);
export const passOf = (wallet) => readPasses().find((p) => p.wallet === walletHash(wallet)) || null;
export function forgetPass(wallet) { save(FILE, readPasses().filter((p) => p.wallet !== walletHash(wallet))); }

// Waiting list: a salted hash and a date. No email, so people come back to see their place.
const WAIT = process.env.WAIT_DB || "data/waiting.json";
export function joinWaiting(wallet) {
  const all = load(WAIT), h = walletHash(wallet); let i = all.findIndex((p) => p.wallet === h);
  if (i < 0) { i = all.push({ wallet: h, at: new Date().toISOString() }) - 1; save(WAIT, all); }
  const served = new Set(readPasses().map((p) => p.wallet));
  return { place: all.slice(0, i).filter((p) => !served.has(p.wallet)).length + 1, waiting: all.filter((p) => !served.has(p.wallet)).length };
}
export function recordPass(did, wallet) {
  const all = readPasses().filter((p) => p.did !== did);
  all.push({ did, wallet: walletHash(wallet), at: new Date().toISOString() });
  save(FILE, all);
  return all.length;
}
