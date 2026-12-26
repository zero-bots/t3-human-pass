//! `z:<tenant>:pass`: a private "a real human is behind this account" pass on T3N.
//! The issuer service writes a person's pass after checking their wallet on BNB
//! Chain. An agent the person allowed can ask questions and hears yes or no.
//!
//! Maps (create before first use, read/write for this contract only):
//! - `pass`:   hex(user DID) -> Pass
//! - `policy`: hex(user DID) -> limits the person put on each agent
//! - `log`:    hex(user DID) -> the last 50 questions, hash-chained
//! - `config`: "issuer" -> hex(issuer DID), written by the tenant
//!
//! All rules live in `logic.rs`. This file only connects them to the T3N host.
//! Structure and host bindings follow Terminal-3/agent-vault-starter (Apache-2.0).

extern crate alloc;

pub mod logic;

#[cfg(target_arch = "wasm32")]
mod guest {
    use alloc::format;
    use alloc::string::{String, ToString};
    use alloc::vec::Vec;

    use super::logic::{self, Ctx, Store};

    wit_bindgen::generate!({ world: "human-pass", path: "wit", generate_all });

    use exports::z::human_pass::contracts::{GenericInput, Guest};
    use host::interfaces::{kv_store, logging};
    use host::tenant::tenant_context;

    struct Host;

    fn map(tail: &str) -> String {
        format!("z:{}:{}", hex::encode(tenant_context::tenant_did()), tail)
    }

    impl Store for Host {
        fn get(&self, m: &str, key: &str) -> Result<Option<Vec<u8>>, String> {
            kv_store::get(&map(m), key.as_bytes())
        }
        fn put(&mut self, m: &str, key: &str, value: &[u8]) -> Result<(), String> {
            kv_store::put(&map(m), key.as_bytes(), value)
        }
        fn delete(&mut self, m: &str, key: &str) -> Result<bool, String> {
            kv_store::delete(&map(m), key.as_bytes())
        }
    }

    fn run(function: &str, req: GenericInput) -> Result<Vec<u8>, String> {
        let ctx = Ctx {
            user: tenant_context::calling_user_did().map(hex::encode),
            caller: tenant_context::authenticated_did().map(hex::encode),
            now: tenant_context::cluster_timestamp_secs(),
        };
        let out = logic::call(&mut Host, &ctx, function, req.input.as_deref().unwrap_or(&[])).map_err(|e| e.to_string())?;
        // The receipt digest goes into this transaction's Merkle leaf, so a receipt can be checked against T3N.
        if let Some(d) = out["receipt"]["digest"].as_str().and_then(|d| hex::decode(d).ok()) {
            kv_store::set_claims_digest(&d)?;
        }
        logging::info(&format!("{function}: done"))?;
        serde_json::to_vec(&out).map_err(|e| e.to_string())
    }

    struct Component;

    impl Guest for Component {
        fn issue(req: GenericInput) -> Result<Vec<u8>, String> { run("issue", req) }
        fn check(req: GenericInput) -> Result<Vec<u8>, String> { run("check", req) }
        fn revoke(req: GenericInput) -> Result<Vec<u8>, String> { run("revoke", req) }
        fn forget(req: GenericInput) -> Result<Vec<u8>, String> { run("forget", req) }
        fn limit(req: GenericInput) -> Result<Vec<u8>, String> { run("limit", req) }
        fn overview(req: GenericInput) -> Result<Vec<u8>, String> { run("overview", req) }
    }

    export!(Component);
}
