// Stateless signed tokens, in-memory rate limits and the pass register. One pm2 process, so memory is shared.
// shortcut: rate limits reset on restart; fine for one small server, move to Redis if it ever runs more than one process.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { getAddress } from "viem";

const mac = (s) => createHmac("sha256", process.env.CHALLENGE_SECRET).update(s).digest("hex");

// Sign-ups stay paused until there are credits to pay for them (SIGNUPS_OPEN=true once Terminal 3 adds credits).
export const signupsOpen = () => process.env.SIGNUPS_OPEN === "true";
export const PAUSED = "Sign-ups open once Terminal 3 adds credits.";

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
export function readPasses() { try { return JSON.parse(readFileSync(FILE, "utf8")); } catch { return []; } }
export function recordPass(did, wallet) {
  const all = readPasses().filter((p) => p.did !== did);
  all.push({ did, wallet: walletHash(wallet), at: new Date().toISOString() });
  mkdirSync(FILE.replace(/[^/]+$/, "") || ".", { recursive: true });
  writeFileSync(FILE + ".tmp", JSON.stringify(all, null, 1)); renameSync(FILE + ".tmp", FILE);
  return all.length;
}
