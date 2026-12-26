# human-pass (TEE contract)

The contract behind Yesper. Version 0.2 is in this folder. Testnet still runs 0.1.

| Function | Who may call it | What it does |
|---|---|---|
| `issue` | the issuer, for a person who allowed it | writes a pass for 30 days |
| `revoke` | the issuer | withdraws a pass |
| `check` | the person, or an agent they allowed | answers yes or no, inside the person's limits |
| `limit` | the person | sets limits for one agent, or stops all |
| `overview` | the person | shows their pass, limits and question log |
| `forget` | the person | deletes all of it |

`src/logic.rs` holds every rule and runs without the host. `src/lib.rs` connects it to Terminal 3. `tests/vectors.rs` replays `../spec/vectors.json`, and the JavaScript engine replays the same file.

```
rustup target add wasm32-wasip2
cargo test
cargo build --target wasm32-wasip2 --release   # target/wasm32-wasip2/release/human_pass.wasm
```

Adapted from [Terminal-3/agent-vault-starter](https://github.com/Terminal-3/agent-vault-starter) (Apache-2.0, see LICENSE and NOTICE): layout, `wit/deps`, Cargo setup and guest boilerplate. The pass logic, interface and tests are new. The starter's README is kept as STARTER_README.md.
