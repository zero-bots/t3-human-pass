<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="site/assets/yesper-dark.svg"><img src="site/assets/yesper-light.svg" width="300" alt="Yesper"></picture></p>

**An AI agent asks if a real human is behind an account. It hears yes or no, and nothing else.**

Yesper is a private pass on Terminal 3. ZeroBots checks a wallet on BNB Chain and seals the result in a protected contract. Agents you allow can ask about it. They never get the wallet, the score or a name. The project was called Human Pass until 27 Dec 2026, and the repository keeps that name.

[Site](https://yesper.gmcrypto.work) · [Docs](https://yesper.gmcrypto.work/docs.html) · [Every claim and how to check it](https://yesper.gmcrypto.work/proof.html)

<p align="center"><img src="docs/shots/yesper-cover.gif" width="800" alt="An agent asks if you are human. It learns yes or no."></p>

## Try it in a minute

Needs Node 20 or newer. No account and no key.

```bash
git clone https://github.com/zero-bots/t3-human-pass && cd t3-human-pass
node packages/js/bin/cli.js ask ada          # yes
node packages/js/bin/cli.js ask bo           # no, the pass ran out
node packages/js/bin/cli.js sandbox          # the HTTP API on port 8787
```

```js
import { connect } from "./packages/js/src/index.js";
const pass = await connect({ sandbox: true });
const r = await pass.ask("ada", { place: "shop.example", minScore: 70 });
if (r.ok) { /* a human stands behind it */ }
```

## Status, 27 Dec 2026

| Part | State |
|---|---|
| Contract 0.1 on Terminal 3 testnet (contract 1280) | runs, full run recorded 22 Dec 2026 |
| Sign-up app at [t3app.zerobots.network](https://t3app.zerobots.network) | open to the first 10 people since 27 Dec 2026, testnet |
| Contract 0.2: limits, question log, receipts, shop codes | written and tested, not deployed |
| JavaScript and Python packages, MCP server, command line | written and tested, not on npm or PyPI |
| Telegram and Discord door bots | tested against stand-ins, no live group |
| HumanGate for BNB Chain | tested in a local EVM, not deployed, not audited |
| People holding their own key | not built. We hold the key of accounts we create |
| Real users on Terminal 3 | 0 |

A new account needs 10,000 credits available and spends about 440, measured with one developer account.

## What's here

```
contract/       the contract (Rust, runs in Terminal 3's protected hardware)
spec/           1,543 steps that Rust and JavaScript must answer the same way
packages/js     client, sandbox, page gate, receipts, badge, MCP, command line
packages/python client and tools for LangChain, CrewAI, AutoGen
packages/bots   Telegram and Discord
bnb/            HumanGate.sol
app/, lib/      the sign-up app
web/, site/     the website and its built files (node web/build.mjs)
examples/       a shop, a form, two strangers meeting
extension/      warns before you paste a key or wallet into an AI chat
scripts/        deploy and full testnet run
```

## Tests

```bash
npm install && npm test                       # packages, bots, sign-up app
(cd contract && cargo test)                   # the contract
(cd bnb && npm install && npm test)           # HumanGate
(cd packages/python && python -m unittest)    # Python
```

## Limits worth knowing

A yes means ZeroBots' checks passed for a wallet someone controls. It doesn't say who they are, how old they are or that they're at the keyboard. Someone with several aged wallets could pass more than once. The rest is on the [proof page](https://yesper.gmcrypto.work/proof.html).

Security reports: contact@zerobots.network. Contract scaffold adapted from [Terminal-3/agent-vault-starter](https://github.com/Terminal-3/agent-vault-starter) (Apache-2.0).
