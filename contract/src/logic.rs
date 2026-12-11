//! Pure logic for the Human Pass: who may call what, the stored pass, and the
//! yes/no checks. No host calls, so it all runs under `cargo test`.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::vec::Vec;
use core::fmt;

use serde::{Deserialize, Serialize};

pub const PASS_MAP_TAIL: &str = "pass";
pub const CONFIG_MAP_TAIL: &str = "config";
/// Key in the config map holding the issuer service's DID (raw bytes, hex-encoded), set by the tenant.
pub const ISSUER_KEY: &[u8] = b"issuer";
/// A pass is valid for 30 days; the issuer re-checks the chain to refresh it.
pub const PASS_TTL_SECS: u64 = 30 * 86_400;

/// What ZeroBots attests. No wallet address, name or score breakdown: only what an agent needs to decide.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pass {
    pub human: bool,
    pub score: u32,
    pub has_pass: bool,
    pub issued_at: u64,
    pub expires_at: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct IssueInput {
    pub human: bool,
    pub score: u32,
    pub has_pass: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rules {
    #[serde(default)]
    pub min_score: Option<u32>,
    #[serde(default)]
    pub has_pass: Option<bool>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum PassError {
    NoCallingUser,
    NotIssuer,
    NotDelegated,
    DelegatedCallerNotAllowed,
    IssuerNotConfigured,
    InvalidInput(String),
}

impl fmt::Display for PassError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoCallingUser => f.write_str("no calling user: call through an authenticated T3N session"),
            Self::NotIssuer => f.write_str("only the ZeroBots issuer service can do this"),
            Self::NotDelegated => f.write_str("the issuer must act for a user who granted it"),
            Self::DelegatedCallerNotAllowed => f.write_str("only the user can do this for themselves"),
            Self::IssuerNotConfigured => f.write_str("issuer not configured"),
            Self::InvalidInput(e) => write!(f, "invalid input: {e}"),
        }
    }
}

pub fn key(did: &[u8]) -> Vec<u8> {
    hex::encode(did).into_bytes()
}

/// `issue` / `revoke`: the configured issuer service, on a delegated call for the user (key = the user's DID).
pub fn issuer_key(calling_user: Option<&[u8]>, authenticated: Option<&[u8]>, is_delegated: bool, issuer: Option<&[u8]>) -> Result<Vec<u8>, PassError> {
    let issuer = issuer.ok_or(PassError::IssuerNotConfigured)?;
    if authenticated != Some(issuer) {
        return Err(PassError::NotIssuer);
    }
    if !is_delegated {
        return Err(PassError::NotDelegated);
    }
    calling_user.map(key).ok_or(PassError::NoCallingUser)
}

/// `forget`: only the user for themselves.
pub fn self_only_key(calling_user: Option<&[u8]>, is_delegated: bool) -> Result<Vec<u8>, PassError> {
    let user = calling_user.ok_or(PassError::NoCallingUser)?;
    if is_delegated {
        return Err(PassError::DelegatedCallerNotAllowed);
    }
    Ok(key(user))
}

/// `check`: the user or an agent they granted; the host sets calling-user to the user.
pub fn subject_key(calling_user: Option<&[u8]>) -> Result<Vec<u8>, PassError> {
    calling_user.map(key).ok_or(PassError::NoCallingUser)
}

pub fn parse_issue(bytes: &[u8], now: u64) -> Result<Pass, PassError> {
    let i: IssueInput = serde_json::from_slice(bytes).map_err(|e| PassError::InvalidInput(e.to_string()))?;
    if i.score > 100 {
        return Err(PassError::InvalidInput("score must be 0-100".to_string()));
    }
    Ok(Pass { human: i.human, score: i.score, has_pass: i.has_pass, issued_at: now, expires_at: now + PASS_TTL_SECS })
}

pub fn parse_rules(bytes: &[u8]) -> Result<Rules, PassError> {
    #[derive(Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Wrap {
        #[serde(default)]
        rules: Rules,
    }
    if bytes.is_empty() {
        return Ok(Rules::default());
    }
    serde_json::from_slice::<Wrap>(bytes).map(|w| w.rules).map_err(|e| PassError::InvalidInput(e.to_string()))
}

/// Always answers `verified_human`; plus one answer per rule asked. No pass, or an expired one, is all false.
pub fn evaluate(pass: Option<&Pass>, rules: &Rules, now: u64) -> BTreeMap<&'static str, bool> {
    let live = pass.filter(|p| p.expires_at > now);
    let mut out = BTreeMap::new();
    out.insert("verified_human", live.map_or(false, |p| p.human));
    if let Some(min) = rules.min_score {
        out.insert("min_score", live.map_or(false, |p| p.human && p.score >= min));
    }
    if let Some(want) = rules.has_pass {
        out.insert("has_pass", live.map_or(false, |p| p.has_pass == want));
    }
    out
}
