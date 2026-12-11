// POST { token, txHash }: Agentic Wallet path. Proves control by the self-transfer, reads ZeroBots status on BNB Chain,
// provisions the wallet's custodial did:t3n, lets the issuer write, and issues the pass.
import { isHash } from "viem";
import { readToken, txMatches } from "../../../lib/txproof.js";
import { bscClient } from "../../../lib/bsc.js";
import { humanOf } from "../../../lib/human.js";
import { userSession, grantIssuer } from "../../../lib/t3user.js";
import { issuePass } from "../../../lib/t3.js";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req) {
  const { token, txHash } = await req.json().catch(() => ({}));
  const c = readToken(token, process.env.CHALLENGE_SECRET);
  if (!c) return Response.json({ error: "Challenge expired or invalid. Start again." }, { status: 400 });
  const hash = String(txHash || "").match(/0x[0-9a-fA-F]{64}/)?.[0];
  if (!hash || !isHash(hash)) return Response.json({ error: "Paste the transaction hash or BscScan link." }, { status: 400 });
  const tx = await bscClient.getTransaction({ hash }).catch(() => null);
  const block = tx?.blockNumber != null ? await bscClient.getBlock({ blockNumber: tx.blockNumber }).catch(() => null) : null;
  if (!tx || !block) return Response.json({ error: "Transaction not found or not confirmed yet. Try again in a few seconds." }, { status: 404 });
  if (!txMatches(c, tx, Number(block.timestamp))) return Response.json({ error: "That transaction is not the self-transfer of the exact amount from this wallet." }, { status: 400 });
  // shortcut: a tx hash can be replayed within its 30-min challenge window by the same wallet only; harmless (same DID, same pass).
  const h = await humanOf(c.wallet);
  if (!h.human) return Response.json({ issued: false, reason: "This wallet is not a verified human on ZeroBots yet.", ...h });
  try {
    const { t3n, did } = await userSession(c.wallet);
    await grantIssuer(t3n);
    await issuePass(did, h);
    return Response.json({ issued: true, did, ...h });
  } catch (e) {
    return Response.json({ error: "Terminal 3 refused the request. Try again later.", status: e?.status ?? null }, { status: 502 });
  }
}
