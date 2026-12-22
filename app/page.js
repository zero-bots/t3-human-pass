"use client";
import { useEffect, useState } from "react";

const post = async (url, body) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong.");
  return j;
};
const proofText = (w, at) => `ZeroBots Human Pass on Terminal 3\nWallet: ${w}\nTime: ${at}\nThis signature only proves I control this wallet. It costs nothing and moves no funds.`;

export default function Home() {
  const [step, setStep] = useState(1), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [wallet, setWallet] = useState(""), [start, setStart] = useState(null), [txHash, setTxHash] = useState("");
  const [proof, setProof] = useState(""), [email, setEmail] = useState(""), [first, setFirst] = useState(""), [last, setLast] = useState("");
  const [consent, setConsent] = useState(false), [code, setCode] = useState(""), [result, setResult] = useState(null), [stats, setStats] = useState(null);
  useEffect(() => { fetch("/api/stats").then((r) => r.json()).then(setStats).catch(() => {}); }, [result]);
  const run = (f) => async (e) => { e?.preventDefault(); setErr(""); setBusy(true); try { await f(); } catch (x) { setErr(x.message); } finally { setBusy(false); } };

  const begin = run(async () => { setStart(await post("/api/start", { wallet: wallet.trim() })); setStep(2); });
  const sign = run(async () => {
    if (!window.ethereum) throw new Error("No browser wallet found. Use the self-transfer option below.");
    const [acct] = await window.ethereum.request({ method: "eth_requestAccounts" });
    if (acct.toLowerCase() !== start.wallet.toLowerCase()) throw new Error("Your browser wallet is a different address. Switch account or use the self-transfer.");
    const at = Date.now(), signature = await window.ethereum.request({ method: "personal_sign", params: [proofText(start.wallet, at), acct] });
    setProof((await post("/api/prove", { wallet: start.wallet, at, signature })).proof); setStep(3);
  });
  const transfer = run(async () => { setProof((await post("/api/prove", { token: start.transfer.token, txHash })).proof); setStep(3); });
  const sendCode = run(async () => { await post("/api/email", { proof, email }); setStep(4); });
  const verify = run(async () => { setResult(await post("/api/verify", { proof, email, code, firstName: first, lastName: last, consent })); setStep(5); });

  const S = (n, title, body) => <section className={`card ${step < n ? "off" : ""} ${step > n ? "done" : ""}`} aria-current={step === n ? "step" : undefined}><h2><span className="n">{step > n ? "✓" : n}</span>{title}</h2>{step === n && body}</section>;
  return (<>
    <div className="top"><div><img src="/logo.svg" alt="" />Human Pass on Terminal 3<a href="https://t3.zerobots.network">About</a></div></div>
    <main>
      <h1>Get your Human Pass on Terminal 3</h1>
      <p className="lead">For wallets that already hold a ZeroBots Human Pass on BNB Chain. Agents you allow will get a yes or no, never your wallet.</p>
      {stats && !stats.open ? <p className="note"><b>Sign-ups open once Terminal 3 adds credits.</b> The contract and user onboarding are verified on testnet; we are waiting for credits so each new user can be registered. Nothing is collected on this page until then.</p> : <p className="note">Testnet pilot. Sign-ups are limited and pause if our Terminal 3 test credits run out.</p>}
      {stats && <div className="card stat"><b className="ok">{stats.passes}</b><span className="dim">passes issued on T3N through this page (real sign-ups only)</span></div>}

      {stats?.open && <>{S(1, "Your wallet", <form onSubmit={begin}>
        <label htmlFor="w">BNB Chain wallet address with a ZeroBots Human Pass</label>
        <input id="w" type="text" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" autoComplete="off" required />
        <button disabled={busy}>{busy ? "Checking…" : "Check my wallet"}</button>
      </form>)}

      {S(2, "Prove it's your wallet", start && <div>
        <p className="dim">Normal wallet (MetaMask, Rabby…): sign a free message.</p>
        <button type="button" onClick={sign} disabled={busy}>Sign with my browser wallet</button>
        <p className="dim" style={{ marginTop: 18 }}>Binance Agentic Wallet: ask Binance AI to send exactly <b className="mono">{start.transfer.amountBnb} BNB</b> from <span className="mono">{start.wallet}</span> to the same address. The BNB stays in your wallet; only gas is spent. Then paste the transaction hash (valid 30 minutes).</p>
        <form onSubmit={transfer}><input type="text" value={txHash} onChange={(e) => setTxHash(e.target.value)} placeholder="0x… or BscScan link" aria-label="Transaction hash" /><button className="ghost" disabled={busy}>Check transfer</button></form>
      </div>)}

      {S(3, "Create your Terminal 3 account", <form onSubmit={sendCode}>
        <p className="dim">Terminal 3 emails you a code. We pass your email and name to Terminal 3 only; ZeroBots doesn't store or log them.</p>
        <div className="row"><div><label htmlFor="f">First name (a nickname is fine)</label><input id="f" type="text" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={40} required /></div>
          <div><label htmlFor="l">Last name</label><input id="l" type="text" value={last} onChange={(e) => setLast(e.target.value)} maxLength={40} required /></div></div>
        <label htmlFor="e">Email</label><input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required /><span>I agree that ZeroBots creates and holds the key of my Terminal 3 account (a custodial DID tied to this wallet), registers it with Terminal 3 on testnet with this email and name, and writes my Human Pass there. Agents I allow see only yes/no answers. I can ask for the pass to be revoked any time at contact@zerobots.network.</span></label>
        <button disabled={busy || !consent}>{busy ? "Sending…" : "Email me a code"}</button>
      </form>)}

      {S(4, "Enter the code", <form onSubmit={verify}>
        <label htmlFor="c">Code from Terminal 3's email</label>
        <input id="c" type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" required />
        <button disabled={busy}>{busy ? "Issuing your pass… (up to a minute)" : "Verify and issue my pass"}</button>
      </form>)}

      {S(5, "Your pass", result && <div>
        <p className="ok"><b>Issued.</b> Your Terminal 3 DID: <span className="mono">{result.did}</span></p>
        <p className="dim">The ZeroBots checker agent just asked the contract. This is everything it learned:</p>
        <pre>{result.answers ? JSON.stringify(result.answers, null, 2) : "The check didn't run this time; your pass is issued."}</pre>
      </div>)}
      </>}
      {err && <p className="err" role="alert">{err}</p>}
      <footer>A ZeroBots project · <a href="https://github.com/zero-bots/t3-human-pass">source</a> · <a href="/api/stats">public numbers</a> · contact@zerobots.network</footer>
    </main>
  </>);
}
