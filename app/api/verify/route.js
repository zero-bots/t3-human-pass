// POST { proof, email, code, firstName, lastName, consent }: verify the code, register the user's T3N DID,
// read ZeroBots on BNB Chain, issue the pass, and let the ZeroBots checker agent ask the yes/no question.
import { readWalletToken, allow, ipOf, recordPass } from "../../../lib/guard.js";
import { signupsOpen, PAUSED } from "../../../lib/guard.js";
import { verifyAndRegister } from "../../../lib/t3user.js";
import { humanOf } from "../../../lib/human.js";
import { issuePass, agentCheck } from "../../../lib/t3.js";

export const runtime = "nodejs";
export const maxDuration = 120;
const name = (s) => String(s || "").trim().slice(0, 40);
const outOfCredit = (e) => e?.reason === "insufficient_credit" || /InsufficientCredit/i.test(String(e?.message));

export async function POST(req) {
  if (!signupsOpen()) return Response.json({ paused: true, error: PAUSED }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const wallet = readWalletToken(b.proof);
  if (!wallet) return Response.json({ error: "Wallet proof expired. Start again." }, { status: 400 });
  if (b.consent !== true) return Response.json({ error: "Please tick the consent box." }, { status: 400 });
  const first = name(b.firstName), last = name(b.lastName), code = String(b.code || "").trim();
  if (!first || !last) return Response.json({ error: "Enter a first and last name (a nickname is fine)." }, { status: 400 });
  if (!/^[0-9A-Za-z]{4,10}$/.test(code)) return Response.json({ error: "Enter the code from the email." }, { status: 400 });
  if (!allow("verify-w:" + wallet, 6, 60 * 60e3) || !allow("verify:" + ipOf(req), 15, 60 * 60e3)) return Response.json({ error: "Too many tries. Wait an hour." }, { status: 429 });
  // One JSON line per finished step, so the page shows real progress.
  const enc = new TextEncoder(), t0 = Date.now();
  return new Response(new ReadableStream({
    async start(out) {
      const send = (o) => out.enqueue(enc.encode(JSON.stringify({ ms: Date.now() - t0, ...o }) + "\n")), step = (s) => send({ step: s });
      try {
        step("wallet");
        const h = await humanOf(wallet);
        if (!h.human) return send({ error: "ZeroBots no longer counts this wallet as human. Nothing was created." });
        step("code");
        const r = await verifyAndRegister(wallet, String(b.email || "").trim(), code, first, last, step);
        if (r.error === "email_in_use") return send({ error: "That email already belongs to another Terminal 3 account. Use a different email." });
        if (r.error) return send({ error: "The code is wrong or too old. Go back and ask for a new one." });
        step("pass");
        await issuePass(r.did, h);
        const count = recordPass(r.did, wallet);
        step("question");
        const check = await agentCheck(r.did).catch(() => null);
        send({ issued: true, did: r.did, answers: check?.answers ?? null, passes: count });
      } catch (e) {
        send({ error: outOfCredit(e) ? "We ran out of Terminal 3 credits. Your place is kept, and sign-up opens again when more arrive." : "Terminal 3 refused the request. Try again in a few minutes." });
      } finally { out.close(); }
    },
  }), { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
