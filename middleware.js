// While sign-up has ended: no wallet checks, emails, accounts or credits. /api/stats stays public.
import { ENDED } from "./lib/ended.js";
export const config = { matcher: ["/api/start", "/api/prove", "/api/wait", "/api/email", "/api/verify", "/api/me"] };
export default function middleware() { if (ENDED) return Response.json({ ended: true, error: "Yesper sign-up ended on 27 December 2026." }, { status: 410 }); }
