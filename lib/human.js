// Reads a wallet's ZeroBots status from the public read-only API (BNB Chain mainnet). Never writes.
const BASE = process.env.ZEROBOTS_HUMAN_API || "https://zerobots.network/api/human";

export async function humanOf(address) {
  const r = await fetch(`${BASE}/${address}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`ZeroBots API ${r.status}`);
  const j = await r.json();
  return { human: !!j.isHuman, score: Math.max(0, Math.min(100, Number(j.score) || 0)), has_pass: !!j.hasPass };
}
