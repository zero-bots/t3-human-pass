// POST { wallet } -> { code, valueWei, amountBnb, token }: send exactly amountBnb from the wallet to itself, then POST /api/claim.
import { isAddress } from "viem";
import { challenge } from "../../../lib/txproof.js";

export async function POST(req) {
  const { wallet } = await req.json().catch(() => ({}));
  if (!isAddress(wallet || "")) return Response.json({ error: "Send a BNB Chain wallet address (0x…)." }, { status: 400 });
  const c = challenge(wallet, process.env.CHALLENGE_SECRET);
  return Response.json({ wallet: c.wallet, code: c.code, valueWei: c.valueWei.toString(), amountBnb: (Number(c.valueWei) / 1e18).toFixed(9), token: c.token });
}
