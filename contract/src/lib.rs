//! `z:<tenant>:pass`: ZeroBots Human Pass on T3N. The ZeroBots issuer service
//! writes a user's pass after checking their wallet on BNB Chain; any agent the
//! user granted can ask "is this user a verified human?" and gets yes/no only.
//!
//! Maps (create before first use, read/write for this contract only):
//! - `pass`:   hex(user DID) -> Pass as JSON
//! - `config`: "issuer" -> hex(issuer service DID), written by the tenant
//!
//! Structure and host bindings follow Terminal-3/agent-vault-starter (Apache-2.0).

extern crate alloc;

pub mod logic;

#[cfg(target_arch = "wasm32")]
mod guest {
    use alloc::format;
    use alloc::string::{String, ToString};
    use alloc::vec::Vec;

    use serde_json::json;

    use super::logic::{self, Pass, PassError};

    wit_bindgen::generate!({ world: "human-pass", path: "wit", generate_all });

    use exports::z::human_pass::contracts::{GenericInput, Guest};
    use host::interfaces::{kv_store, logging};
    use host::tenant::tenant_context;

    fn map(tail: &str) -> String {
        format!("z:{}:{}", hex::encode(tenant_context::tenant_did()), tail)
    }

    fn issuer() -> Result<Option<Vec<u8>>, String> {
        let raw = kv_store::get(&map(logic::CONFIG_MAP_TAIL), logic::ISSUER_KEY)?;
        Ok(raw.and_then(|h| hex::decode(h).ok()))
    }

    fn issuer_key() -> Result<Vec<u8>, String> {
        let iss = issuer()?;
        logic::issuer_key(
            tenant_context::calling_user_did().as_deref(),
            tenant_context::authenticated_did().as_deref(),
            tenant_context::is_delegated(),
            iss.as_deref(),
        )
        .map_err(|e| e.to_string())
    }

    fn reply(value: serde_json::Value) -> Result<Vec<u8>, String> {
        serde_json::to_vec(&value).map_err(|e| e.to_string())
    }

    struct Component;

    impl Guest for Component {
        fn issue(req: GenericInput) -> Result<Vec<u8>, String> {
            let key = issuer_key()?;
            let input = req.input.as_deref().ok_or_else(|| PassError::InvalidInput("missing input".to_string()).to_string())?;
            let pass = logic::parse_issue(input, tenant_context::cluster_timestamp_secs()).map_err(|e| e.to_string())?;
            kv_store::put(&map(logic::PASS_MAP_TAIL), &key, &serde_json::to_vec(&pass).map_err(|e| e.to_string())?)?;
            logging::info("issue: pass written")?;
            reply(json!({ "issued": true, "expires_at": pass.expires_at, "custom": { "pass_op": "issue", "human": pass.human.to_string() } }))
        }

        fn check(req: GenericInput) -> Result<Vec<u8>, String> {
            let key = logic::subject_key(tenant_context::calling_user_did().as_deref()).map_err(|e| e.to_string())?;
            let rules = logic::parse_rules(req.input.as_deref().unwrap_or(&[])).map_err(|e| e.to_string())?;
            let pass: Option<Pass> = kv_store::get(&map(logic::PASS_MAP_TAIL), &key)?.and_then(|b| serde_json::from_slice(&b).ok());
            let answers = logic::evaluate(pass.as_ref(), &rules, tenant_context::cluster_timestamp_secs());
            let yes = answers.get("verified_human").copied().unwrap_or(false);
            reply(json!({ "answers": answers, "custom": { "pass_op": "check", "verified_human": yes.to_string() } }))
        }

        fn revoke(_req: GenericInput) -> Result<Vec<u8>, String> {
            let key = issuer_key()?;
            let deleted = kv_store::delete(&map(logic::PASS_MAP_TAIL), &key)?;
            logging::info("revoke: pass removed")?;
            reply(json!({ "revoked": deleted, "custom": { "pass_op": "revoke" } }))
        }

        fn forget(_req: GenericInput) -> Result<Vec<u8>, String> {
            let key = logic::self_only_key(tenant_context::calling_user_did().as_deref(), tenant_context::is_delegated()).map_err(|e| e.to_string())?;
            let deleted = kv_store::delete(&map(logic::PASS_MAP_TAIL), &key)?;
            logging::info("forget: pass deleted")?;
            reply(json!({ "deleted": deleted, "custom": { "pass_op": "forget" } }))
        }
    }

    export!(Component);
}
