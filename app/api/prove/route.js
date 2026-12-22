// POST { wallet, at, signature } (normal wallet) or { token, txHash } (Binance Agentic Wallet self-transfer).
// Returns a 30-minute token saying this browser controls the wallet.
import { isHash } from "viem";
import { verifyProof } from "../../../lib/proof.js";
import { readToken, txMatches } from "../../../lib/txproof.js";
import { bscClient } from "../../../lib/bsc.js";
import { walletToken, allow, ipOf } from "../../../lib/guard.js";

export const runtime = "nodejs";
export async function POST(req) {
  if (!allow("prove:" + ipOf(req), 20, 10 * 60e3)) return Response.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (b.signature) {
    if (!(await verifyProof({ address: b.wallet, at: Number(b.at), signature: b.signature }))) return Response.json({ error: "Signature doesn't match this wallet, or it expired." }, { status: 400 });
    return Response.json({ proof: walletToken(b.wallet) });
  }
  const c = readToken(b.token, process.env.CHALLENGE_SECRET);
  if (!c) return Response.json({ error: "The transfer code expired. Start again." }, { status: 400 });
  const hash = String(b.txHash || "").match(/0x[0-9a-fA-F]{64}/)?.[0];
  if (!hash || !isHash(hash)) return Response.json({ error: "Paste the transaction hash or BscScan link." }, { status: 400 });
  const tx = await bscClient.getTransaction({ hash }).catch(() => null);
  const block = tx?.blockNumber != null ? await bscClient.getBlock({ blockNumber: tx.blockNumber }).catch(() => null) : null;
  if (!tx || !block) return Response.json({ error: "Transaction not found or not confirmed yet. Try again in a few seconds." }, { status: 404 });
  if (!txMatches(c, tx, Number(block.timestamp))) return Response.json({ error: "That isn't the self-transfer of the exact amount from this wallet." }, { status: 400 });
  return Response.json({ proof: walletToken(c.wallet) });
}
