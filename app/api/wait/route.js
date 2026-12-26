// POST { proof }: keep a place in line while sign-up is paused. Stores a salted hash and a date, nothing else.
import { readWalletToken, allow, ipOf, joinWaiting, passOf } from "../../../lib/guard.js";

export const runtime = "nodejs";
export async function POST(req) {
  if (!allow("wait:" + ipOf(req), 20, 10 * 60e3)) return Response.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const wallet = readWalletToken((await req.json().catch(() => ({}))).proof);
  if (!wallet) return Response.json({ error: "Wallet proof expired. Start again." }, { status: 400 });
  if (passOf(wallet)) return Response.json({ has: true });
  return Response.json(joinWaiting(wallet));
}
