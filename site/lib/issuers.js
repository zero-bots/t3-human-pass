// More than one issuer. The place decides whom it believes, and hears yes, no or unsure.
// An issuer is { id, ask(user) } where ask returns true or false, or throws when its source is down.
import { YesperError } from "./errors.js";
import { DAY } from "./engine.js";

export async function askIssuers(issuers, user, { trust, need = 1, timeoutMs = 5000 } = {}) {
  const asked = trust ? issuers.filter((i) => trust.includes(i.id)) : issuers;
  if (!Number.isInteger(need) || need < 1 || need > asked.length) throw new YesperError("bad_input", "need must be between 1 and the number of issuers you trust.");
  const one = async (i) => { let t; try { return (await Promise.race([i.ask(user), new Promise((_, no) => { t = setTimeout(() => no(new Error("timeout")), timeoutMs); })])) === true ? "yes" : "no"; } catch { return "unsure"; } finally { clearTimeout(t); } };
  const from = Object.fromEntries(await Promise.all(asked.map(async (i) => [i.id, await one(i)]))), count = (w) => Object.values(from).filter((x) => x === w).length;
  return { answer: count("yes") >= need ? "yes" : count("yes") + count("unsure") >= need ? "unsure" : "no", from };
}

// 0 to 100, from what happened to the passes an issuer wrote. Under 20 passes there is nothing to judge.
export function issuerScore({ issued, revoked = 0, disputed = 0, upheld = 0 }) {
  if (issued < 20) return { score: null, why: "Fewer than 20 passes so far." };
  const bad = (revoked + 2 * upheld) / issued, open = Math.max(0, disputed - upheld) / issued;
  return { score: Math.max(0, Math.round(100 - 400 * bad - 100 * open)), why: `${revoked} of ${issued} revoked, ${upheld} complaints upheld.` };
}

// Human Passport (Stamps API v2). Runs on the issuer's server, because it needs the wallet and an API key.
export const humanPassport = ({ apiKey, scorerId, fetch: f = fetch }) => ({
  id: "human_passport",
  async ask(wallet) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) throw new YesperError("bad_input", "Wallet address expected.");
    const r = await f(`https://api.passport.xyz/v2/stamps/${encodeURIComponent(scorerId)}/score/${wallet}`, { headers: { "X-API-KEY": apiKey } });
    if (!r.ok) throw new Error(`Human Passport answered ${r.status}`);
    const j = await r.json(); if (j.error || typeof j.passing_score !== "boolean") throw new Error("Human Passport gave no score"); return j.passing_score;
  },
});

// Does this wallet hold any of a token? Yes or no, never how many. Also for the issuer's server.
export const holdsToken = ({ rpc, token, atLeast = 1n, fetch: f = fetch }) => ({
  id: "token",
  async ask(wallet) {
    if (![wallet, token].every((a) => /^0x[0-9a-fA-F]{40}$/.test(a))) throw new YesperError("bad_input", "Addresses expected.");
    const r = await f(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: token, data: "0x70a08231" + wallet.slice(2).toLowerCase().padStart(64, "0") }, "latest"] }) });
    const j = await r.json(); if (!r.ok || !/^0x[0-9a-fA-F]{1,64}$/.test(j.result ?? "")) throw new Error("The chain gave no balance"); return BigInt(j.result) >= atLeast;
  },
});

// Two keys, two machines. A grant counts only when both signed exactly the same bytes.
const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), dec = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const bytes = (g) => new TextEncoder().encode("yesper-grant:" + JSON.stringify(Object.fromEntries(Object.entries(g).sort(([a], [b]) => (a < b ? -1 : 1))))), EC = { name: "ECDSA", namedCurve: "P-256" }, HOW = { name: "ECDSA", hash: "SHA-256" };
export const cosign = async (grant, privateJwk) => enc(await crypto.subtle.sign(HOW, await crypto.subtle.importKey("jwk", privateJwk, EC, false, ["sign"]), bytes(grant)));
export async function bothSigned(grant, sigs, publicJwks) {
  if (publicJwks.length !== 2 || sigs.length !== 2 || publicJwks[0].x === publicJwks[1].x) return false;
  const ok = await Promise.all(publicJwks.map(async (k, i) => { try { return await crypto.subtle.verify(HOW, await crypto.subtle.importKey("jwk", k, EC, false, ["verify"]), dec(sigs[i]), bytes(grant)); } catch { return false; } })); return ok.every(Boolean);
}

// A sold or sleeping wallet shouldn't keep its pass. Returns the reason to check again, or null.
export function recheckReason({ issuedAt, lastActive, controlsMovedAt = 0 }, now) {
  if (controlsMovedAt > issuedAt) return "The wallet's control changed after the pass was written.";
  if (now - lastActive > 60 * DAY) return "The wallet has been quiet for 60 days.";
  return null;
}
