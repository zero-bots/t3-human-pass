import SignUp from "./SignUp";
import { ENDED } from "../lib/ended.js";

export default function Home() {
  if (!ENDED) return <SignUp />;
  return (<>
    <div className="top"><div><img src="/logo.svg" alt="" />Yesper<a href="https://yesper.gmcrypto.work">About</a></div></div>
    <main>
      <h1>Sign-up has ended</h1>
      <p className="lead">Yesper’s test sign-up closed on 27 December 2026. We no longer check wallets or make new passes here.</p>
      <section className="card"><h2>What you can still see</h2>
        <p className="dim">Yesper lets an AI agent ask if a real human is behind an account. It hears yes or no, and nothing else. The demo and the code are still online.</p>
        <p style={{ margin: 0 }}><a href="https://yesper.gmcrypto.work/try.html">Try the simulation</a></p></section>
      <section className="card"><h2>Already signed up?</h2>
        <p className="dim" style={{ margin: 0 }}>Write to <a href="mailto:contact@zerobots.network">contact@zerobots.network</a> if you want your test account or pass removed.</p></section>
      <footer><a href="https://yesper.gmcrypto.work/proof.html">What works today</a><a href="https://github.com/zero-bots/t3-human-pass">Code</a><a href="/api/stats">Public numbers</a></footer>
    </main>
  </>);
}
