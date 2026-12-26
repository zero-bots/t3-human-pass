// POST { wallet }: only verified ZeroBots humans continue. Returns both ways to prove the wallet.
import { isAddress, getAddress } from "viem";
import { humanOf } from "../../../lib/human.js";
import { challenge } from "../../../lib/txproof.js";
import { allow, ipOf } from "../../../lib/guard.js";

export const runtime = "nodejs";
export async function POST(req) {
  if (!allow("start:" + ipOf(req), 20, 10 * 60e3)) return Response.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const { wallet } = await req.json().catch(() => ({}));
  if (!isAddress(wallet || "")) return Response.json({ error: "Enter a BNB Chain wallet address (0x…)." }, { status: 400 });
  const h = await humanOf(wallet).catch(() => null);
  if (!h) return Response.json({ error: "Could not reach ZeroBots. Try again." }, { status: 502 });
  if (!h.human) return Response.json({ human: false, why: "no_pass", error: "This wallet has no ZeroBots Human Pass on BNB Chain. Get one at zerobots.network, or try another wallet." }, { status: 403 });
  const c = challenge(wallet, process.env.CHALLENGE_SECRET);
  return Response.json({ human: true, wallet: getAddress(wallet), at: Date.now(), transfer: { amountBnb: (Number(c.valueWei) / 1e18).toFixed(9), token: c.token } });
}
