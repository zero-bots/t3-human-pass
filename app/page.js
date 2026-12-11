// Flow (to build once the SDK is confirmed to run in the browser):
// 1. Connect wallet (read-only address).  2. Sign in to T3N with the same wallet -> user's did:t3n.
// 3. Grant the ZeroBots issuer service `issue` on the contract (updateMemberDelegation, one signature).
// 4. Sign the link message (lib/proof.js) -> POST /api/issue.  5. Show the pass and an agent example.
export default function Home() {
  return (
    <main>
      <h1>ZeroBots Human Pass on Terminal 3</h1>
      <p>Prove to any AI agent that a real human is behind your account. The agent gets a yes or no, never your wallet.</p>
      <p><i>Work in progress.</i></p>
    </main>
  );
}
