<p align="center"><img src="site/assets/logo-a.svg" width="96" alt="Human Pass logo"></p>

# Human Pass on Terminal 3

**Tell an AI agent that a real human is behind an account, and nothing else.**

ZeroBots already knows which BNB Chain wallets passed its bot checks (Agent ID + Human Pass on [zerobots.network](https://zerobots.network)). Human Pass turns that into a private credential on Terminal 3's T3N. An agent the user allows calls one function and gets `true` or `false`. It never sees the wallet, the score or a name.

Site: https://t3.zerobots.network · Entry for the Terminal 3 Build+Scale Agent Micro Grant (DoraHacks).

## Status (22 Dec 2026)

| Part | State |
|---|---|
| `human-pass` contract on T3N **testnet** (contract id 1280), private maps `pass` and `config` | works |
| ZeroBots organisation, issuer service, checker agent | works |
| End-to-end run: grant → `issue` → agent `check` = yes → agent `issue` refused (403) → `revoke` → agent `check` = no | works, re-run 22 Dec 2026 |
| New end-user DIDs | **onboarding verified on a developer test; sign-ups wait for credits.** On 22 Dec 2026 a fresh test DID registered through Terminal 3 email verification (OTP), was funded by our org (a grant needs 10,000 available; about 440 are actually spent), granted our issuer and agent, got a pass, and the agent check said yes. That DID is a developer test, not a user. The org balance can't fund real users yet, so the sign-up app at [t3app.zerobots.network](https://t3app.zerobots.network) is deployed but paused until Terminal 3 adds credits. Real users: 0. |
| Sign-up app | built and deployed at t3app.zerobots.network (server-side SDK, custodial user DID, paused until credits). Self-custody browser sign-in is not built. |
| Real users / traction | none yet |

The site's "Try the flow" box replays the recorded testnet responses and is labelled **DEMO DATA**. It does not call T3N.

## How it works

1. **Prove the wallet.** The user signs a link message (wallet + DID + time, `lib/proof.js`), or, for Binance Agentic Wallet users who can't sign messages, sends an exact tiny amount of BNB to themselves after a server challenge (`lib/txproof.js`, stateless HMAC token, 30 min). The money stays in their wallet.
2. **Read the chain.** The issuer reads the public, read-only `https://zerobots.network/api/human/<wallet>` (`lib/human.js`).
3. **Issue in the TEE.** If the wallet is human, the ZeroBots issuer service calls `issue` on the contract with `pii_did` = the user's DID (`lib/t3.js`). The pass expires after 30 days.
4. **Grant.** The user grants the issuer `issue` + `revoke`, and grants a named agent `check` only (`updateMemberDelegation`).
5. **Ask.** The agent calls `check` and gets `{verified_human, min_score, has_pass}` as booleans.

The contract reads `tenant-context` to tell the calling user (`calling-user-did`) from the actual caller (`authenticated-did`), so only the configured issuer can write a pass. The activity log records `caller_type`, `actor` and `on_behalf_of`, so per-user usage is provable even when our service pays.

## Layout

```
contract/        Rust TEE contract: issue, check, revoke, forget (pure rules in logic.rs, tests in tests/logic.rs)
lib/             proof.js, txproof.js, human.js, t3.js, t3user.js, userkey.js, bsc.js
app/api/         challenge, claim, issue, check (Next.js routes)
scripts/         setup.ts, e2e.ts, grants.ts, fund-user.ts, usage.ts, log.ts
site/            static page for t3.zerobots.network (GitHub Pages)
tests/           node --test: proof and txproof
```

## Run it

```bash
npm install
npm test                                   # 4 tests
cp .env.example .env.local                 # add your own T3N testnet key; never commit it
npx tsx scripts/e2e.ts --as-tenant         # testnet: grant, issue, check, refused issue, revoke, check
```

## Privacy notes

- The pass sits in a private map only the `human-pass` contract can read.
- The wallet-to-DID link is verified once and not stored.
- For Agentic Wallet users, the DID would be custodial: ZeroBots derives one key per wallet (`HMAC-SHA256(seed, wallet)`) and holds it. The page says so. Users who want self-custody sign in with their own wallet instead.

## Open questions to Terminal 3

1. How should an app register, fund or sponsor brand-new end-user DIDs?
2. For traction, do calls made on behalf of user DIDs (`pii_did` / `on_behalf_of`) count?
3. Testnet or production for the grant period?
4. Does the SDK's WASM component run in a browser bundle?

## Credits

Contract scaffold adapted from [Terminal-3/agent-vault-starter](https://github.com/Terminal-3) (Apache-2.0). Built by the ZeroBots developer · contact@zerobots.network
