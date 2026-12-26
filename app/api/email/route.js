// POST { proof, email }: Terminal 3 sends a sign-in code to the email. We don't store or log the email.
import { readWalletToken, allow, ipOf, readPasses, walletHash } from "../../../lib/guard.js";
import { signupsOpen, PAUSED } from "../../../lib/guard.js";
import { requestOtp } from "../../../lib/t3user.js";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(req) {
  if (!signupsOpen()) return Response.json({ paused: true, error: PAUSED }, { status: 503 });
  const { proof, email } = await req.json().catch(() => ({}));
  const wallet = readWalletToken(proof);
  if (!wallet) return Response.json({ error: "Wallet proof expired. Start again." }, { status: 400 });
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(email || "")) return Response.json({ error: "Enter a valid email." }, { status: 400 });
  if (!allow("email:" + ipOf(req), 5, 60 * 60e3) || !allow("email-w:" + wallet, 3, 60 * 60e3)) return Response.json({ error: "Too many codes requested. Wait an hour." }, { status: 429 });
  if (readPasses().some((p) => p.wallet === walletHash(wallet))) return Response.json({ error: "This wallet already has a pass on Terminal 3." }, { status: 409 });
  try { await requestOtp(wallet, email.trim()); return Response.json({ sent: true }); }
  catch (e) { return Response.json({ error: "Terminal 3 couldn't send the code. Check the address, then try again in a few minutes." }, { status: 502 }); }
}
