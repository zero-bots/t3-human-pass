// Ask if a real human is behind an account. Hear yes or no.
//
//   const pass = await connect({ sandbox: true });
//   const r = await pass.ask("ada", { place: "shop.example", minScore: 70 });
//   if (r.ok) { /* a human stands behind this account */ }
import { YesperError } from "./errors.js";
import { createGateway } from "./gateway.js";

export { YesperError, ERRORS } from "./errors.js";
export { verifyReceipt, toSdJwt, readSdJwt } from "./receipt.js";
export * from "./people.js";
export * from "./issuers.js";

const question = (o = {}) => {
  const { place = "", purpose = "", nonce = "", visitor = false, when, ...r } = o, rules = {}, names = { minScore: "min_score", hasPass: "has_pass", minDaysLeft: "min_days_left", minAgeDays: "min_age_days", source: "source", walletYear: "wallet_year" };
  for (const [k, v] of Object.entries(r)) { if (!names[k]) throw new YesperError("bad_input", `Unknown option ${k}.`); if (v !== undefined) rules[names[k]] = v; }
  return { rules, place, purpose, nonce, visitor, ...(when ? { when } : {}) };
};

// sandbox: true          sample people, in this process
// url + key              a sandbox server (yesper sandbox)
// t3n: { apiKey, contractId, env }   the real contract on Terminal 3
export async function connect({ sandbox, url, key, t3n, fetch: f = fetch } = {}) {
  if (t3n) return live(t3n);
  if (sandbox) { const h = await createGateway(); f = (u, o) => h(new Request(u, o)); url = "http://sandbox"; }
  if (!url) throw new YesperError("bad_input", "Pass sandbox: true, a url, or t3n.");
  const call = async (method, path, body, as = key) => {
    const r = await f(url.replace(/\/$/, "") + path, { method, headers: { "content-type": "application/json", ...(as ? { authorization: `Bearer ${as}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new YesperError(j.error?.code || "server_error", j.error?.message?.replace(/^\w+: /, "")); return j;
  };
  if (!key) key = (await call("POST", "/v1/keys", {})).key;
  return {
    key, call,
    ask: (user, o) => call("POST", "/v1/ask", { user, ...question(o) }),
    request: (user, o) => call("POST", "/v1/requests", { user, ...o }),
    publicKey: () => call("GET", "/v1/public-key"),
    usage: () => call("GET", "/v1/usage"),
  };
}

// While a long job runs, ask again now and then. Stops the job when the answer turns to no.
export async function keepAsking(ask, { everyMs = 60_000, signal } = {}) {
  const stop = new AbortController(), end = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const first = await ask(); if (!first.ok) { stop.abort(); return { signal: end, stop: () => stop.abort() }; }
  const timer = setInterval(async () => { const r = await ask().catch(() => ({ ok: false })); if (!r.ok) { clearInterval(timer); stop.abort(); } }, everyMs);
  timer.unref?.(); end.addEventListener("abort", () => clearInterval(timer));
  return { signal: end, stop: () => stop.abort() };
}

// "yes", "no" or "unsure". Unsure means nobody could be asked, so treat it like no for anything that matters.
export async function askOrUnsure(ask, { timeoutMs = 5000 } = {}) {
  let t; try { const r = await Promise.race([ask(), new Promise((_, no) => { t = setTimeout(() => no(new Error("timeout")), timeoutMs); })]); return r.ok ? "yes" : "no"; } catch (e) { if (["bad_input", "bad_key"].includes(e.code)) throw e; return "unsure"; } finally { clearTimeout(t); }
}

async function live({ apiKey, contractId, env = "testnet" }) {
  const sdk = await import("@terminal3/t3n-sdk"); sdk.setEnvironment(env);
  const baseUrl = sdk.getNodeUrl(), contract_version = await sdk.getContractVersion(baseUrl, contractId);
  return {
    ask: async (user, o) => {
      const q = question(o), old = /^0\.1\./.test(contract_version);
      if (old && (q.place || q.purpose || q.nonce || q.visitor || q.when)) throw new YesperError("bad_input", "The contract on Terminal 3 is still version 0.1, which only takes minScore and hasPass.");
      const out = await sdk.invoke({ baseUrl, apiKey, request: { contract_id: contractId, contract_version, function_name: "check", pii_did: user, input: old ? { rules: q.rules } : q } });
      return { ok: out.ok ?? Object.values(out.answers).every(Boolean), ...out };
    },
  };
}
