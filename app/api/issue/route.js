// POST { address, did, at, signature }: the wallet proves it asked for this DID; we read its ZeroBots status
// on BNB Chain and write (or refresh) the pass in the T3N contract for that DID.
// The user must already have granted the issuer service `issue` on the contract (done in the browser).
import { verifyProof } from "../../../lib/proof.js";
import { humanOf } from "../../../lib/human.js";
import { issuePass } from "../../../lib/t3.js";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  if (!(await verifyProof(body))) return Response.json({ error: "Bad or expired wallet signature." }, { status: 400 });
  // shortcut: no per-wallet lock yet (one DID per wallet); add a KV map before launch so one human pass cannot be lent to many DIDs.
  const h = await humanOf(body.address);
  if (!h.human) return Response.json({ issued: false, reason: "This wallet is not a verified human on ZeroBots yet.", ...h });
  try {
    const r = await issuePass(body.did, h);
    return Response.json({ issued: true, ...h, result: r });
  } catch (e) {
    return Response.json({ error: "T3N refused the pass. Did you grant the ZeroBots issuer?", status: e?.status ?? null }, { status: 502 });
  }
}
