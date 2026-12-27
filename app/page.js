"use client";
import { useEffect, useRef, useState } from "react";
import Quests from "./Quests";

const post = async (url, body) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Something went wrong. Try again."), { why: j.why });
  return j;
};
const proofText = (w, at) => `Yesper, a ZeroBots pass on Terminal 3\nWallet: ${w}\nTime: ${at}\nThis signature only proves I control this wallet. It costs nothing and moves no funds.`;
const STEPS = [["wallet", "Reading ZeroBots on BNB Chain"], ["code", "Checking your code"], ["account", "Opening your Terminal 3 account"], ["credits", "Adding your test credits"], ["permissions", "Setting who may ask"], ["pass", "Sealing the pass"], ["question", "Asking the first question"]];
const NAMES = ["Wallet", "Proof", "Email", "Code", "Pass"];

export default function Home() {
  const [step, setStep] = useState(1), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [noPass, setNoPass] = useState(false);
  const [wallet, setWallet] = useState(""), [start, setStart] = useState(null), [txHash, setTxHash] = useState("");
  const [proof, setProof] = useState(""), [email, setEmail] = useState(""), [first, setFirst] = useState(""), [last, setLast] = useState("");
  const [consent, setConsent] = useState(false), [code, setCode] = useState(""), [result, setResult] = useState(null), [stats, setStats] = useState(null);
  const [done, setDone] = useState([]), [clock, setClock] = useState(0), [line, setLine] = useState(null), [mine, setMine] = useState(null), [sure, setSure] = useState(false), errBox = useRef(null);
  useEffect(() => { fetch("/api/stats").then((r) => r.json()).then(setStats).catch(() => {}); }, [result]);
  // Come back to where you were: wallet and proof for 30 minutes in this tab. Email and name are never kept.
  useEffect(() => { try { const d = JSON.parse(sessionStorage.getItem("draft")); if (d && Date.now() - d.at < 28 * 60e3) { setWallet(d.wallet); setProof(d.proof); setStep(3); } } catch {} }, []);
  useEffect(() => { if (err) errBox.current?.focus(); }, [err]);
  const run = (f) => async (e) => { e?.preventDefault?.(); setErr(""); setNoPass(false); setBusy(true); try { await f(); } catch (x) { setErr(x.message); setNoPass(x.why === "no_pass"); } finally { setBusy(false); } };
  const open = stats?.open;

  const proved = (p, w) => { setProof(p); sessionStorage.setItem("draft", JSON.stringify({ wallet: w, proof: p, at: Date.now() })); setStep(3); };
  const begin = run(async () => { setStart(await post("/api/start", { wallet: wallet.trim() })); setStep(2); });
  const sign = run(async () => {
    if (!window.ethereum) throw new Error("No wallet found in this browser. Use the transfer to yourself below.");
    const [acct] = await window.ethereum.request({ method: "eth_requestAccounts" });
    if (acct.toLowerCase() !== start.wallet.toLowerCase()) throw new Error("Your wallet is on a different address. Switch account, or use the transfer.");
    const at = Date.now(), signature = await window.ethereum.request({ method: "personal_sign", params: [proofText(start.wallet, at), acct] });
    proved((await post("/api/prove", { wallet: start.wallet, at, signature })).proof, start.wallet);
  });
  const transfer = run(async () => proved((await post("/api/prove", { token: start.transfer.token, txHash })).proof, start.wallet));
  const wait = run(async () => setLine(await post("/api/wait", { proof })));
  const sendCode = run(async () => { await post("/api/email", { proof, email }); setStep(4); });
  const verify = run(async () => {
    setDone([]); const t0 = Date.now(), tick = setInterval(() => setClock((Date.now() - t0) / 1000), 200);
    try {
      const r = await fetch("/api/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ proof, email, code, firstName: first, lastName: last, consent }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Something went wrong. Try again.");
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "", got = null;
      for (;;) { const { value, done: end } = await rd.read(); if (end) break; buf += value; const ls = buf.split("\n"); buf = ls.pop(); for (const l of ls) { const m = JSON.parse(l); if (m.step) setDone((d) => [...d, m]); else got = m; } }
      if (!got || got.error) throw new Error(got?.error || "The connection dropped. Open this page again to see if your pass is there.");
      setResult(got); sessionStorage.removeItem("draft"); setStep(5);
    } finally { clearInterval(tick); }
  });
  const me = (what) => run(async () => { const r = await post("/api/me", { proof, do: what }); setMine({ ...mine, ...r }); setSure(false); if (r.forgotten) { sessionStorage.removeItem("draft"); setStep(1); setMine(null); setResult(null); } });
  const manage = <div>
    {!mine && <button className="alt" onClick={me("see")} disabled={busy}>See my pass</button>}
    {mine && <><p>Account <span className="mono">{mine.did}</span></p>
      {mine.needs && <p className="dim">Limits and the question log arrive with contract 0.2. Today you can renew or delete.</p>}
      {mine.log && <p>{mine.log.length} questions in your log. {Object.keys(mine.agents || {}).length} agents with limits.</p>}
      {mine.renewed && <p>Renewed. Valid for 30 more days.</p>}
      <div className="acts"><button onClick={me("renew")} disabled={busy}>Renew for 30 days</button>{sure ? <button className="warn" onClick={me("forget")} disabled={busy}>Yes, delete it for good</button> : <button className="warn" onClick={() => setSure(true)}>Delete my pass</button>}</div></>}
  </div>;

  return (<>
    <div className="top"><div><img src="/logo.svg" alt="" />Yesper<a href="https://yesper.gmcrypto.work">About</a></div></div>
    <main>
      <h1>{step === 5 ? "Your pass is sealed" : "Get your pass"}</h1>
      <p className="lead">For wallets that hold a ZeroBots Human Pass on BNB Chain. Agents you allow hear yes or no, and never see the wallet.</p>
      {stats && !open && <p className="note"><b>Sign-up is paused.</b> This batch is full or our test credits have run out. You can check your wallet now and keep a place in line.</p>}
      {open && <p className="note">This is a test network. You pay nothing, and we stop when our credits run out.</p>}
      <section className="card">
        <ol className="bar" aria-label={`Step ${step} of 5: ${NAMES[step - 1]}`}>{NAMES.map((n, i) => <li key={n} className={i < step ? "on" : ""} />)}</ol>
        {step === 1 && <form onSubmit={begin}><h2>Which wallet?</h2>
          <label htmlFor="w">BNB Chain address</label><input id="w" type="text" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false} required />
          <div className="acts"><button disabled={busy}>{busy ? "Checking…" : "Check this wallet"}</button></div></form>}
        {step === 2 && start && <><h2>Prove it’s yours</h2><p className="dim">This wallet qualifies. Sign a free message with MetaMask, Rabby or a similar wallet.</p>
          <div className="acts"><button onClick={sign} disabled={busy}>Sign the message</button><button className="alt" onClick={() => setStep(1)}>Use another wallet</button></div>
          <details style={{ marginTop: 24 }}><summary>My wallet can’t sign messages</summary>
            <p className="dim" style={{ marginTop: 12 }}>Send exactly <b>{start.transfer.amountBnb} BNB</b> from <span className="mono">{start.wallet}</span> to the same address. It stays yours, and you pay only the network fee. Then paste the transaction within 30 minutes.</p>
            <form onSubmit={transfer}><label htmlFor="t">Transaction hash or BscScan link</label><input id="t" type="text" value={txHash} onChange={(e) => setTxHash(e.target.value)} /><div className="acts"><button className="alt" disabled={busy}>Check the transfer</button></div></form></details></>}
        {step === 3 && !open && <><h2>{line?.has ? "This wallet has a pass" : line ? `You’re number ${line.place}` : "Keep your place"}</h2>
          {line?.has ? manage : line ? <p className="dim">Out of {line.waiting} waiting. We don’t have your email, so come back here with the same wallet to see where you are.</p> : <><p className="dim">The wallet is yours. We’ll store a scrambled code of it and today’s date, and nothing else.</p><div className="acts"><button onClick={wait} disabled={busy}>Keep my place</button></div></>}</>}
        {step === 3 && open && <form onSubmit={sendCode}><h2>Open your Terminal 3 account</h2><p className="dim">Terminal 3 emails you a code. Your email and name go to them. We don’t keep either.</p>
          <div className="row"><div><label htmlFor="f">First name, or a nickname</label><input id="f" type="text" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={40} autoComplete="given-name" required /></div><div><label htmlFor="l">Last name</label><input id="l" type="text" value={last} onChange={(e) => setLast(e.target.value)} maxLength={40} autoComplete="family-name" required /></div></div>
          <label htmlFor="e">Email</label><input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required /><span>I agree that ZeroBots creates my Terminal 3 test account and holds its key, sends this name and email to Terminal 3, and writes my pass there. I can delete the pass here at any time.</span></label>
          <div className="acts"><button disabled={busy || !consent}>{busy ? "Sending…" : "Email me a code"}</button></div></form>}
        {step === 4 && <form onSubmit={verify}><h2>Enter the code</h2><p className="dim">Sent to {email}.</p>
          <label htmlFor="c">Code</label><input id="c" type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" required />
          <div className="acts"><button disabled={busy}>{busy ? `Working, ${clock.toFixed(0)} s` : "Make my pass"}</button>{!busy && <button type="button" className="alt" onClick={() => setStep(3)}>Send a new code</button>}</div>
          {done.length > 0 && <ol className="steps" aria-live="polite">{STEPS.map(([k, t], i) => <li key={k} className={i < done.length - 1 ? "ok" : i === done.length - 1 ? "now" : ""}><span>{t}</span><span>{i < done.length - 1 ? `${((done[i + 1].ms - done[i].ms) / 1000).toFixed(1)} s` : ""}</span></li>)}</ol>}</form>}
        {step === 5 && result && <><h2>What the first agent learned</h2><p className="dim">Our own checker just asked. This is everything it got.</p>
          <pre>{result.answers ? JSON.stringify(result.answers, null, 2) : "It couldn't ask this time. Your pass is there."}</pre><p>Account <span className="mono">{result.did}</span></p>{manage}</>}
        {err && <p className="err" role="alert" tabIndex={-1} ref={errBox}>{err}</p>}
      </section>
      {noPass && <Quests key="get" ids={[0]} title="Get a Human Pass first" />}
      {(step === 5 || line?.has) && <Quests key="more" ids={[3, 4]} title="Quests for verified humans" />}
      {stats && <section className="card"><span className="big">{stats.passes}</span><p className="dim" style={{ margin: "8px 0 0" }}>real passes made here. Our own tests don’t count.</p></section>}
      <footer><a href="https://yesper.gmcrypto.work/proof.html">What works today</a><a href="https://github.com/zero-bots/t3-human-pass">Code</a><a href="/api/stats">Public numbers</a><a href="mailto:contact@zerobots.network">contact@zerobots.network</a></footer>
    </main>
  </>);
}
