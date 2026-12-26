// POST { proof, do }: the owner's page. see, renew, limit and forget, only for a wallet that already has a pass here.
// see and limit need contract 0.2. On 0.1 they answer with needs: "0.2".
import { readWalletToken, allow, ipOf, passOf, forgetPass } from "../../../lib/guard.js";
import { asUser } from "../../../lib/t3user.js";
import { issuePass } from "../../../lib/t3.js";
import { humanOf } from "../../../lib/human.js";

export const runtime = "nodejs";
export const maxDuration = 60;
const LIMIT = ["agent", "days", "per_day", "once", "paused", "remove", "hours", "places", "parent", "stopped"];

export async function POST(req) {
  if (!allow("me:" + ipOf(req), 30, 10 * 60e3)) return Response.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const b = await req.json().catch(() => ({})), wallet = readWalletToken(b.proof);
  if (!wallet) return Response.json({ error: "Wallet proof expired. Start again." }, { status: 400 });
  const pass = passOf(wallet);
  if (!pass) return Response.json({ error: "This wallet has no pass here yet." }, { status: 404 });
  try {
    if (b.do === "renew") {
      const h = await humanOf(wallet);
      if (!h.human) return Response.json({ error: "ZeroBots no longer counts this wallet as human, so the pass can't be renewed." }, { status: 403 });
      await issuePass(pass.did, h); return Response.json({ renewed: true, days: 30 });
    }
    if (b.do === "forget") { await asUser(wallet, "forget"); forgetPass(wallet); return Response.json({ forgotten: true }); }
    if (process.env.CONTRACT_V !== "0.2") return Response.json({ did: pass.did, since: pass.at, needs: "0.2" });
    if (b.do === "limit") return Response.json((await asUser(wallet, "limit", Object.fromEntries(LIMIT.filter((k) => b.limit?.[k] !== undefined).map((k) => [k, b.limit[k]])))).result);
    return Response.json({ did: pass.did, since: pass.at, ...(await asUser(wallet, "overview")).result });
  } catch { return Response.json({ error: "Terminal 3 didn't answer. Nothing changed. Try again in a few minutes." }, { status: 502 }); }
}
