// Signed receipts. A receipt says what was asked, where, and the answer. It never says who.
// Signed as a compact ES256 token with WebCrypto, so it can be checked in a browser, offline.
import { receiptDigest } from "./engine.js";
import { sha256 } from "./sha256.js";
import { HumanPassError } from "./errors.js";

const ALG = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const enc = (v) => b64(new TextEncoder().encode(JSON.stringify(v)));
const dec = (s) => JSON.parse(new TextDecoder().decode(unb64(s)));

export const newKeys = async () => {
  const k = await crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
  return { privateJwk: await crypto.subtle.exportKey("jwk", k.privateKey), publicJwk: await crypto.subtle.exportKey("jwk", k.publicKey) };
};

async function sign(header, body, privateJwk) {
  const key = await crypto.subtle.importKey("jwk", privateJwk, ALG, false, ["sign"]), head = `${enc({ alg: "ES256", ...header })}.${enc(body)}`;
  return `${head}.${b64(await crypto.subtle.sign(SIGN, key, new TextEncoder().encode(head)))}`;
}
async function open(token, publicJwk) {
  try {
    const [h, b, s, more] = String(token).split(".");
    if (!s || more !== undefined || dec(h).alg !== "ES256") return null;
    const key = await crypto.subtle.importKey("jwk", publicJwk, ALG, false, ["verify"]);
    return (await crypto.subtle.verify(SIGN, key, unb64(s), new TextEncoder().encode(`${h}.${b}`))) ? dec(b) : null;
  } catch { return null; }
}

export const signReceipt = (receipt, visitor, privateJwk) => sign({ typ: "human-pass-receipt" }, { ...receipt, ...(visitor ? { visitor } : {}) }, privateJwk);

// Returns the receipt, or throws bad_receipt. Always pass `place`: a receipt for one shop is worthless at another.
export async function verifyReceipt(token, publicJwk, { place, nonce, now = Date.now() / 1000 } = {}) {
  const r = await open(token, publicJwk), fail = (why) => { throw new HumanPassError("bad_receipt", why); };
  if (!r || r.v !== 1) fail("The signature doesn't match.");
  if (r.digest !== receiptDigest(r)) fail("The contents don't match the digest.");
  if (r.expires <= now) fail("The receipt is out of date.");
  if (place !== undefined && r.place !== place) fail(`The receipt is for ${r.place || "no place"}.`);
  if (nonce !== undefined && r.nonce !== nonce) fail("The receipt answers a different request.");
  return { ...r, answers: Object.fromEntries(r.answers.split(",").map((x) => { const [k, v] = x.split("="); return [k, v === "true"]; })) };
}

// The same answers as an SD-JWT: each answer is hidden behind a hash until the holder chooses to show it.
export async function toSdJwt(receipt, privateJwk) {
  const shown = receipt.answers.split(",").map((x) => { const [k, v] = x.split("="); return enc([b64(crypto.getRandomValues(new Uint8Array(16))), k, v === "true"]); });
  const digest = (d) => b64(Uint8Array.from(sha256(d).match(/../g), (x) => parseInt(x, 16)));
  const jwt = await sign({ typ: "dc+sd-jwt" }, { vct: "human-pass/answers", aud: receipt.place, exp: receipt.expires, _sd_alg: "sha-256", _sd: shown.map(digest).sort() }, privateJwk);
  return { jwt, disclosures: Object.fromEntries(shown.map((d) => [dec(d)[1], d])), present: (...names) => [jwt, ...shown.filter((d) => names.includes(dec(d)[1])), ""].join("~") };
}
export async function readSdJwt(text, publicJwk, { place, now = Date.now() / 1000 } = {}) {
  const [jwt, ...rest] = String(text).split("~"), body = await open(jwt, publicJwk);
  if (!body || body.exp <= now || (place !== undefined && body.aud !== place)) throw new HumanPassError("bad_receipt");
  const digest = (d) => b64(Uint8Array.from(sha256(d).match(/../g), (x) => parseInt(x, 16)));
  return Object.fromEntries(rest.filter(Boolean).map((d) => { if (!body._sd.includes(digest(d))) throw new HumanPassError("bad_receipt"); const [, k, v] = dec(d); return [k, v]; }));
}
