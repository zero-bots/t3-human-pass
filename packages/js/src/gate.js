// Put this in front of a route and only agents with a human behind them get through.
// The shop sends a one-time number, the agent answers with a receipt made for this shop.
// The shop never learns who the person is.
import { verifyReceipt } from "./receipt.js";
import { sha256 } from "./sha256.js";

const HEADER = "human-pass-receipt";
/**
 * place      the name in every receipt, usually your domain
 * publicKey  the key that signs receipts (GET /v1/public-key)
 * secret     any long random text; signs the one-time numbers
 * need       answers that must be true, e.g. { min_score: true }
 * trial      free uses per person (asks for the shop's own visitor code)
 * price      x402 payment terms offered to agents without a receipt
 * paid       async (request) => boolean, checks an x402 payment
 */
export function createGate({ place, publicKey, secret, need = {}, trial, price, paid, used = new Map(), now = () => Date.now() / 1000 }) {
  if (!place || !publicKey || !secret || secret.length < 16) throw new Error("The gate needs place, publicKey and a secret of 16 characters or more.");
  const seen = new Map(), mac = (t) => sha256(`${secret}|${t}|${secret}`).slice(0, 32), nonce = () => { const t = `${Math.floor(now())}.${crypto.randomUUID()}`; return `${t}.${mac(t)}`; };
  const fresh = (n) => { const [t, id, m] = String(n).split("."); return !!m && m === mac(`${t}.${id}`) && now() - +t < 600; };
  const deny = (status, error, extra = {}) => ({ pass: false, status, body: { error, human_pass: { place, nonce: nonce(), need: Object.keys(need), visitor: !!trial }, ...extra } });

  return async function gate(headers, request) {
    const token = headers.get(HEADER), pay = price ? { x402Version: 1, accepts: [price] } : {};
    if (price && paid && headers.get("x-payment") && (await paid(request))) return { pass: true, paid: true };
    if (!token) return deny(price ? 402 : 401, price ? "Show a human pass or pay." : "Show a human pass.", pay);
    let r; try { r = await verifyReceipt(token, publicKey, { place, now: now() }); } catch (e) { return deny(401, e.message, pay); }
    for (const [n, at] of seen) if (now() - at > 600) seen.delete(n);
    if (!fresh(r.nonce) || seen.has(r.nonce)) return deny(401, "That receipt was already used or answers another request.", pay);
    if (!r.answers.verified_human || !r.ok || Object.entries(need).some(([k, v]) => r.answers[k] !== v)) return deny(403, "The answer was no.", pay);
    seen.set(r.nonce, now());
    if (trial) {
      if (!r.visitor) return deny(401, "Ask with visitor: true, so free uses can be counted.", pay);
      const n = used.get(r.visitor) || 0; if (n >= trial) return deny(price ? 402 : 429, `This person has used all ${trial} free tries.`, pay); used.set(r.visitor, n + 1);
      return { pass: true, visitor: r.visitor, left: trial - n - 1 };
    }
    return { pass: true, visitor: r.visitor };
  };
}

export const express = (o) => { const g = createGate(o); return async (req, res, next) => { const r = await g(new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)])), req); if (r.pass) { req.human = r; next(); } else res.status(r.status).json(r.body); }; };
export const hono = (o) => { const g = createGate(o); return async (c, next) => { const r = await g(c.req.raw.headers, c.req.raw); if (!r.pass) return c.json(r.body, r.status); c.set("human", r); await next(); }; };
export const next = (o, handler) => { const g = createGate(o); return async (req, ctx) => { const r = await g(req.headers, req); return r.pass ? handler(req, { ...ctx, human: r }) : Response.json(r.body, { status: r.status }); }; };

// The agent's side: calls a gated page, answers its question once, tries again.
export async function fetchAsHuman(url, { pass, user, ...init } = {}, f = fetch) {
  const first = await f(url, init); if (![401, 402].includes(first.status)) return first;
  const ask = (await first.clone().json().catch(() => ({}))).human_pass; if (!ask) return first;
  // Answer only for the host that was really called, or a page could collect receipts meant for others.
  if (new URL(url).host !== ask.place) throw new Error(`${new URL(url).host} asked for a receipt made out to ${ask.place}.`);
  const levels = ask.need.includes("min_score") ? { minScore: 70 } : {}, r = await pass.ask(user, { place: ask.place, nonce: ask.nonce, visitor: ask.visitor, ...levels, ...(ask.need.includes("has_pass") ? { hasPass: true } : {}) });
  return r.receipt ? f(url, { ...init, headers: { ...init.headers, [HEADER]: r.receipt } }) : first;
}
