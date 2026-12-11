# human-pass (TEE contract)

ZeroBots Human Pass on T3N. Functions: `issue` and `revoke` (ZeroBots issuer service, acting for a user who granted it), `check` (the user or an agent they granted; yes/no only), `forget` (the user).

Derived from [Terminal-3/agent-vault-starter](https://github.com/Terminal-3/agent-vault-starter) (Apache-2.0, see LICENSE and NOTICE): repository layout, `wit/deps` host packages, Cargo setup and the guest boilerplate. The pass logic, WIT interface and tests are new. The starter's own README is kept as STARTER_README.md.

```
rustup target add wasm32-wasip2
cargo test
cargo build --target wasm32-wasip2 --release   # target/wasm32-wasip2/release/human_pass.wasm
```
