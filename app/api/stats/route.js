// GET: public traction numbers from this app's own register (DIDs and dates only).
import { readPasses, signupsOpen } from "../../../lib/guard.js";
export const dynamic = "force-dynamic";
export async function GET() {
  const all = readPasses(), byDay = {};
  for (const p of all) byDay[p.at.slice(0, 10)] = (byDay[p.at.slice(0, 10)] || 0) + 1;
  return Response.json({ open: signupsOpen(), passes: all.length, byDay, dids: all.map((p) => ({ did: p.did, at: p.at })), updated: new Date().toISOString() }, { headers: { "access-control-allow-origin": "*", "cache-control": "no-store" } });
}
