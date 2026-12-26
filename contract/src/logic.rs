//! Pure rules of the pass contract: who may call what, what is stored, and what an
//! agent is told. No host calls. The host is reached through `Store`, so the whole
//! contract runs under `cargo test`, and `spec/vectors.json` is replayed against
//! both this file and the JavaScript practice engine to keep them identical.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;
use core::fmt;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

pub const VERSION: &str = "0.2.0";
pub const PASS_MAP: &str = "pass";
pub const POLICY_MAP: &str = "policy";
pub const LOG_MAP: &str = "log";
pub const CONFIG_MAP: &str = "config";
/// Key in the config map holding the issuer service's DID (hex), set by the tenant.
pub const ISSUER_KEY: &str = "issuer";
/// Written by the contract itself: which issuer it last trusted, and since when.
pub const ISSUER_SEEN_KEY: &str = "issuer_seen";

pub const DAY: u64 = 86_400;
/// A pass is valid for 30 days; the issuer re-checks the chain to refresh it.
pub const PASS_DAYS: u64 = 30;
/// A changed issuer key only starts working after this wait.
pub const ISSUER_WAIT: u64 = 2 * DAY;
pub const RECEIPT_TTL: u64 = 600;
pub const LOG_KEEP: usize = 50;
pub const MAX_AGENTS: usize = 10;
pub const LEVELS: [u32; 3] = [50, 70, 90];
pub const SOURCES: [&str; 4] = ["zerobots", "human_passport", "world_id", "self"];

pub trait Store {
    fn get(&self, map: &str, key: &str) -> Result<Option<Vec<u8>>, String>;
    fn put(&mut self, map: &str, key: &str, value: &[u8]) -> Result<(), String>;
    fn delete(&mut self, map: &str, key: &str) -> Result<bool, String>;
}

/// Who is calling, as reported by the host. DIDs are lowercase hex.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Ctx {
    /// The person the call is about.
    pub user: Option<String>,
    /// Who is really making the call. Differs from `user` on a delegated call.
    pub caller: Option<String>,
    pub now: u64,
}

impl Ctx {
    fn user(&self) -> Result<&str, Fail> {
        self.user.as_deref().ok_or(Fail::NoCallingUser)
    }
    fn delegated(&self) -> bool {
        self.user.is_some() && self.caller.is_some() && self.user != self.caller
    }
    /// Only the person, for themselves.
    fn owner(&self) -> Result<&str, Fail> {
        if self.delegated() { Err(Fail::OwnerOnly) } else { self.user() }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum Fail {
    NoCallingUser,
    NotIssuer,
    NotDelegated,
    OwnerOnly,
    IssuerNotConfigured,
    TooManyAgents,
    BadInput(String),
    Host(String),
}

impl fmt::Display for Fail {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoCallingUser => f.write_str("no_calling_user: call through an authenticated T3N session"),
            Self::NotIssuer => f.write_str("not_issuer: only the issuer service can do this"),
            Self::NotDelegated => f.write_str("not_delegated: the issuer must act for a user who granted it"),
            Self::OwnerOnly => f.write_str("owner_only: only the user can do this for themselves"),
            Self::IssuerNotConfigured => f.write_str("issuer_not_configured"),
            Self::TooManyAgents => f.write_str("too_many_agents: remove one first"),
            Self::BadInput(e) => write!(f, "bad_input: {e}"),
            Self::Host(e) => write!(f, "host: {e}"),
        }
    }
}

fn bad(e: impl ToString) -> Fail {
    Fail::BadInput(e.to_string())
}

/// What the issuer attests. No wallet address and no name.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pass {
    pub human: bool,
    pub score: u32,
    pub has_pass: bool,
    pub issued_at: u64,
    pub expires_at: u64,
    /// First day this person ever held a pass here. Kept when a pass is renewed.
    #[serde(default)]
    pub since: u64,
    #[serde(default)]
    pub sources: Vec<String>,
    /// The wallet was active for over a year.
    #[serde(default)]
    pub wallet_year: bool,
    /// Random, set once. Feeds the per-shop visitor code.
    #[serde(default)]
    pub salt: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct IssueInput {
    human: bool,
    score: u32,
    has_pass: bool,
    #[serde(default)]
    sources: Vec<String>,
    #[serde(default)]
    wallet_year: bool,
    #[serde(default)]
    salt: String,
    /// Shorter passes are fine (a guest pass is 1 day); longer ones are not.
    #[serde(default)]
    days: Option<u64>,
}

/// Limits a person puts on one agent.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rule {
    pub until: u64,
    pub per_day: u32,
    #[serde(default)]
    pub once: bool,
    #[serde(default)]
    pub paused: bool,
    /// Hours of the day in UTC, `[from, to)`. `from > to` wraps past midnight.
    #[serde(default)]
    pub hours: Option<[u32; 2]>,
    /// If not empty, the agent may only ask on behalf of these places.
    #[serde(default)]
    pub places: Vec<String>,
    /// The agent this one works for. If the parent stops, so does this one.
    #[serde(default)]
    pub parent: Option<String>,
    #[serde(default)]
    pub day: u64,
    #[serde(default)]
    pub used: u32,
    /// Score level asked today. A second level the same day is refused.
    #[serde(default)]
    pub level: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Policy {
    #[serde(default)]
    pub stopped: bool,
    #[serde(default)]
    pub agents: BTreeMap<String, Rule>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rules {
    #[serde(default)]
    pub min_score: Option<u32>,
    #[serde(default)]
    pub has_pass: Option<bool>,
    /// The pass stays valid for at least this many days.
    #[serde(default)]
    pub min_days_left: Option<u64>,
    /// The person has held a pass for at least this many days.
    #[serde(default)]
    pub min_age_days: Option<u64>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub wallet_year: Option<bool>,
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct Question {
    #[serde(default)]
    rules: Rules,
    /// Combine answers: `{"all":[..]}`, `{"any":[..]}`, `{"not":..}` over answer names.
    #[serde(default)]
    when: Option<Value>,
    #[serde(default)]
    purpose: String,
    /// The shop or site the answer is for. The receipt is useless anywhere else.
    #[serde(default)]
    place: String,
    #[serde(default)]
    nonce: String,
    /// Ask for a code that is stable for this place and unrelated to any other place.
    #[serde(default)]
    visitor: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Entry {
    pub n: u64,
    /// Rounded down to the hour, so a log can't be matched to a shop's own clock.
    pub at: u64,
    pub agent: String,
    pub place: String,
    pub purpose: String,
    /// yes, no, or the reason the question was refused.
    pub result: String,
    pub prev: String,
    pub hash: String,
}

pub fn sha(text: &str) -> String {
    hex::encode(Sha256::digest(text.as_bytes()))
}

fn load<T: for<'a> Deserialize<'a>>(s: &dyn Store, map: &str, key: &str) -> Result<Option<T>, Fail> {
    // A record that can't be read counts as absent, which can only turn a yes into a no.
    Ok(s.get(map, key).map_err(Fail::Host)?.and_then(|b| serde_json::from_slice(&b).ok()))
}

fn save<T: Serialize>(s: &mut dyn Store, map: &str, key: &str, value: &T) -> Result<(), Fail> {
    let bytes = serde_json::to_vec(value).map_err(|e| Fail::Host(e.to_string()))?;
    s.put(map, key, &bytes).map_err(Fail::Host)
}

fn input<T: for<'a> Deserialize<'a> + Default>(bytes: &[u8]) -> Result<T, Fail> {
    if bytes.is_empty() { Ok(T::default()) } else { serde_json::from_slice(bytes).map_err(bad) }
}

fn short(field: &str, text: &str, max: usize) -> Result<(), Fail> {
    if text.len() > max || text.contains(['|', '\n']) {
        return Err(bad(format!("{field} must be up to {max} bytes, without | or line breaks")));
    }
    Ok(())
}

/// Runs one contract function. This is the whole contract.
pub fn call(s: &mut dyn Store, ctx: &Ctx, function: &str, bytes: &[u8]) -> Result<Value, Fail> {
    match function {
        "issue" => issue(s, ctx, bytes),
        "revoke" => revoke(s, ctx),
        "check" => check(s, ctx, bytes),
        "forget" => forget(s, ctx),
        "limit" => limit(s, ctx, bytes),
        "overview" => overview(s, ctx),
        _ => Err(bad("unknown function")),
    }
}

/// The issuer service, on a delegated call for a person who granted it.
/// `Err(Ok(time))` means a replaced issuer key that starts working at `time`. That is not an
/// error for the host, because an error would roll back the note that the wait has begun.
fn issuer_for<'a>(s: &mut dyn Store, ctx: &'a Ctx) -> Result<&'a str, Result<u64, Fail>> {
    let known = check_issuer(s, ctx).map_err(Err)?;
    match known {
        Some(from) if ctx.now < from => Err(Ok(from)),
        _ => ctx.user().map_err(Err),
    }
}

fn check_issuer(s: &mut dyn Store, ctx: &Ctx) -> Result<Option<u64>, Fail> {
    let raw = s.get(CONFIG_MAP, ISSUER_KEY).map_err(Fail::Host)?.ok_or(Fail::IssuerNotConfigured)?;
    let issuer = String::from_utf8(raw).map_err(|_| Fail::IssuerNotConfigured)?;
    if ctx.caller.as_deref() != Some(issuer.as_str()) {
        return Err(Fail::NotIssuer);
    }
    if !ctx.delegated() {
        return Err(Fail::NotDelegated);
    }
    match load::<(String, u64)>(s, CONFIG_MAP, ISSUER_SEEN_KEY)? {
        Some((seen, from)) if seen == issuer => Ok(Some(from)),
        // The very first issuer works at once; a replacement has to wait.
        old => {
            let from = if old.is_some() { ctx.now + ISSUER_WAIT } else { ctx.now };
            save(s, CONFIG_MAP, ISSUER_SEEN_KEY, &(issuer, from))?;
            Ok(Some(from))
        }
    }
}

fn waiting(from: u64) -> Value {
    json!({ "issued": false, "revoked": false, "waiting_until": from, "custom": { "pass_op": "issuer_waiting" } })
}

fn issue(s: &mut dyn Store, ctx: &Ctx, bytes: &[u8]) -> Result<Value, Fail> {
    let user = match issuer_for(s, ctx) {
        Ok(u) => u,
        Err(Ok(from)) => return Ok(waiting(from)),
        Err(Err(e)) => return Err(e),
    };
    let i: IssueInput = serde_json::from_slice(bytes).map_err(bad)?;
    if i.score > 100 {
        return Err(bad("score must be 0-100"));
    }
    if i.sources.iter().any(|x| !SOURCES.contains(&x.as_str())) {
        return Err(bad("unknown source"));
    }
    if !i.salt.is_empty() && (i.salt.len() != 64 || hex::decode(&i.salt).is_err()) {
        return Err(bad("salt must be 32 bytes of hex"));
    }
    let days = i.days.unwrap_or(PASS_DAYS);
    if days == 0 || days > PASS_DAYS {
        return Err(bad("days must be 1-30"));
    }
    let old: Option<Pass> = load(s, PASS_MAP, user)?;
    let renewed = old.is_some();
    let (since, salt) = match old {
        Some(p) => (if p.since == 0 { p.issued_at } else { p.since }, if p.salt.is_empty() { i.salt } else { p.salt }),
        None => (ctx.now, i.salt),
    };
    let pass = Pass {
        human: i.human, score: i.score, has_pass: i.has_pass, issued_at: ctx.now, expires_at: ctx.now + days * DAY,
        since, sources: i.sources, wallet_year: i.wallet_year, salt,
    };
    save(s, PASS_MAP, user, &pass)?;
    Ok(json!({ "issued": true, "renewed": renewed, "expires_at": pass.expires_at, "custom": { "pass_op": "issue", "human": pass.human.to_string() } }))
}

fn revoke(s: &mut dyn Store, ctx: &Ctx) -> Result<Value, Fail> {
    let user = match issuer_for(s, ctx) {
        Ok(u) => u,
        Err(Ok(from)) => return Ok(waiting(from)),
        Err(Err(e)) => return Err(e),
    };
    let gone = s.delete(PASS_MAP, user).map_err(Fail::Host)?;
    Ok(json!({ "revoked": gone, "custom": { "pass_op": "revoke" } }))
}

/// Deletes the pass, every limit and the log. Nothing about the person is left.
fn forget(s: &mut dyn Store, ctx: &Ctx) -> Result<Value, Fail> {
    let user = ctx.owner()?;
    let gone = s.delete(PASS_MAP, user).map_err(Fail::Host)?;
    s.delete(POLICY_MAP, user).map_err(Fail::Host)?;
    s.delete(LOG_MAP, user).map_err(Fail::Host)?;
    Ok(json!({ "deleted": gone, "custom": { "pass_op": "forget" } }))
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct LimitInput {
    /// Stop or resume every agent at once.
    #[serde(default)]
    stopped: Option<bool>,
    #[serde(default)]
    agent: Option<String>,
    #[serde(default)]
    remove: bool,
    #[serde(default)]
    days: Option<u64>,
    #[serde(default)]
    per_day: Option<u32>,
    #[serde(default)]
    once: Option<bool>,
    #[serde(default)]
    paused: Option<bool>,
    #[serde(default)]
    hours: Option<[u32; 2]>,
    #[serde(default)]
    places: Option<Vec<String>>,
    #[serde(default)]
    parent: Option<String>,
}

fn default_rule(now: u64) -> Rule {
    Rule { until: now + PASS_DAYS * DAY, per_day: 10, once: false, paused: false, hours: None, places: Vec::new(), parent: None, day: 0, used: 0, level: 0 }
}

fn limit(s: &mut dyn Store, ctx: &Ctx, bytes: &[u8]) -> Result<Value, Fail> {
    let user = ctx.owner()?;
    let i: LimitInput = input(bytes)?;
    let mut p: Policy = load(s, POLICY_MAP, user)?.unwrap_or_default();
    if let Some(stop) = i.stopped {
        p.stopped = stop;
    }
    if let Some(agent) = i.agent {
        short("agent", &agent, 80)?;
        if i.remove {
            // Kept as an expired rule: a bare removal would bring the defaults back on the next question.
            let r = p.agents.entry(agent).or_insert_with(|| default_rule(ctx.now));
            r.until = 0;
        } else {
            let known = p.agents.get(&agent).filter(|r| r.until > ctx.now).cloned();
            let live = p.agents.values().filter(|r| r.until > ctx.now).count();
            if known.is_none() && live >= MAX_AGENTS {
                return Err(Fail::TooManyAgents);
            }
            let mut r = known.unwrap_or_else(|| default_rule(ctx.now));
            if let Some(d) = i.days {
                if d == 0 || d > PASS_DAYS { return Err(bad("days must be 1-30")); }
                r.until = ctx.now + d * DAY;
            }
            if let Some(n) = i.per_day {
                if n == 0 || n > 1000 { return Err(bad("per_day must be 1-1000")); }
                r.per_day = n;
            }
            if let Some(x) = i.once { r.once = x; }
            if let Some(x) = i.paused { r.paused = x; }
            if let Some([a, b]) = i.hours {
                if a > 23 || b > 24 { return Err(bad("hours must be 0-24")); }
                r.hours = if a == b { None } else { Some([a, b]) };
            }
            if let Some(list) = i.places {
                if list.len() > 20 { return Err(bad("at most 20 places")); }
                for x in &list { short("place", x, 80)?; }
                r.places = list;
            }
            if let Some(parent) = i.parent {
                if !parent.is_empty() && (parent == agent || !p.agents.contains_key(&parent) || chain_has(&p, &parent, &agent)) {
                    return Err(bad("parent must be another agent you allowed"));
                }
                r.parent = Some(parent).filter(|x| !x.is_empty());
            }
            p.agents.insert(agent, r);
        }
    }
    save(s, POLICY_MAP, user, &p)?;
    Ok(json!({ "saved": true, "stopped": p.stopped, "agents": p.agents, "custom": { "pass_op": "limit" } }))
}

fn chain_has(p: &Policy, from: &str, wanted: &str) -> bool {
    let mut at = Some(from.to_string());
    for _ in 0..=MAX_AGENTS {
        match at {
            Some(a) if a == wanted => return true,
            Some(a) => at = p.agents.get(&a).and_then(|r| r.parent.clone()),
            None => return false,
        }
    }
    true
}

/// Why an agent may not ask right now, if anything. Parents are checked too.
fn blocked(p: &Policy, agent: &str, place: &str, level: Option<u32>, now: u64) -> Option<&'static str> {
    if p.stopped { return Some("stopped"); }
    let mut at = p.agents.get(agent);
    let mut first = true;
    for _ in 0..=MAX_AGENTS {
        let Some(r) = at else { return if first { None } else { Some("parent_removed") } };
        if r.until <= now { return Some(if first { "permission_ended" } else { "parent_ended" }); }
        if r.paused { return Some(if first { "paused" } else { "parent_paused" }); }
        if first {
            let used = if r.day == now / DAY { r.used } else { 0 };
            if used >= r.per_day { return Some("daily_limit"); }
            if let Some([a, b]) = r.hours {
                let h = (now % DAY / 3600) as u32;
                if !(if a < b { h >= a && h < b } else { h >= a || h < b }) { return Some("outside_hours"); }
            }
            if !r.places.is_empty() && !r.places.iter().any(|x| x == place) { return Some("place_not_allowed"); }
            if let Some(l) = level {
                if r.day == now / DAY && r.level != 0 && r.level != l { return Some("score_probing"); }
            }
        }
        match &r.parent {
            None => return None,
            Some(x) => { at = p.agents.get(x); first = false; }
        }
    }
    Some("parent_removed")
}

/// No pass, or an expired one, answers false to everything asked. The agent isn't told why.
pub fn evaluate(pass: Option<&Pass>, rules: &Rules, now: u64) -> BTreeMap<&'static str, bool> {
    let live = pass.filter(|p| p.expires_at > now);
    let mut out = BTreeMap::new();
    let mut put = |name, f: &dyn Fn(&Pass) -> bool| { out.insert(name, live.map_or(false, f)); };
    put("verified_human", &|p| p.human);
    if let Some(min) = rules.min_score { put("min_score", &|p| p.human && p.score >= min); }
    if let Some(want) = rules.has_pass { put("has_pass", &|p| p.has_pass == want); }
    if let Some(d) = rules.min_days_left { put("min_days_left", &|p| p.expires_at >= now + d * DAY); }
    if let Some(d) = rules.min_age_days { put("min_age_days", &|p| (if p.since == 0 { p.issued_at } else { p.since }) + d * DAY <= now); }
    if let Some(x) = &rules.source { put("source", &|p| p.sources.contains(x)); }
    if let Some(want) = rules.wallet_year { put("wallet_year", &|p| p.wallet_year == want); }
    out
}

fn combine(e: &Value, a: &BTreeMap<&'static str, bool>, depth: u32) -> Result<bool, Fail> {
    if depth > 6 { return Err(bad("when is nested too deeply")); }
    if let Some(name) = e.as_str() {
        return a.get(name).copied().ok_or_else(|| bad(format!("when uses {name}, which was not asked")));
    }
    let o = e.as_object().filter(|o| o.len() == 1).ok_or_else(|| bad("when must be a name, all, any or not"))?;
    let (k, v) = o.iter().next().ok_or_else(|| bad("when is empty"))?;
    if k == "not" { return Ok(!combine(v, a, depth + 1)?); }
    let list = v.as_array().filter(|l| !l.is_empty() && l.len() <= 10).ok_or_else(|| bad("all and any need 1-10 items"))?;
    let mut results = Vec::new();
    for x in list { results.push(combine(x, a, depth + 1)?); }
    match k.as_str() {
        "all" => Ok(results.iter().all(|x| *x)),
        "any" => Ok(results.iter().any(|x| *x)),
        _ => Err(bad("when must be a name, all, any or not")),
    }
}

fn check(s: &mut dyn Store, ctx: &Ctx, bytes: &[u8]) -> Result<Value, Fail> {
    let user = ctx.user()?;
    let q: Question = input(bytes)?;
    short("purpose", &q.purpose, 120)?;
    short("place", &q.place, 80)?;
    short("nonce", &q.nonce, 80)?;
    if q.rules.min_score.map_or(false, |x| !LEVELS.contains(&x)) {
        return Err(bad("min_score must be 50, 70 or 90"));
    }
    if q.rules.min_days_left.unwrap_or(0) > PASS_DAYS || q.rules.min_age_days.unwrap_or(0) > 3650 {
        return Err(bad("too many days"));
    }
    if q.rules.source.as_deref().map_or(false, |x| !SOURCES.contains(&x)) {
        return Err(bad("unknown source"));
    }
    if q.visitor && q.place.is_empty() {
        return Err(bad("visitor needs a place"));
    }

    let agent = if ctx.delegated() { ctx.caller.clone().unwrap_or_default() } else { String::new() };
    let mut refused = None;
    if ctx.delegated() {
        let mut p: Policy = load(s, POLICY_MAP, user)?.unwrap_or_default();
        // First question from an agent allowed on T3N but never limited here: start the default limits.
        if !p.agents.contains_key(&agent) {
            if p.agents.values().filter(|r| r.until > ctx.now).count() >= MAX_AGENTS { return Err(Fail::TooManyAgents); }
            p.agents.insert(agent.clone(), default_rule(ctx.now));
        }
        refused = blocked(&p, &agent, &q.place, q.rules.min_score, ctx.now);
        if refused.is_none() {
            if let Some(r) = p.agents.get_mut(&agent) {
                if r.day != ctx.now / DAY { r.day = ctx.now / DAY; r.used = 0; r.level = 0; }
                r.used += 1;
                if let Some(l) = q.rules.min_score { r.level = l; }
                if r.once { r.until = 0; }
            }
        }
        save(s, POLICY_MAP, user, &p)?;
    }

    let stored: Option<Pass> = load(s, PASS_MAP, user)?;
    // A refused question gets false everywhere, so a client that ignores `refused` still fails closed.
    let pass = stored.as_ref().filter(|_| refused.is_none());
    let answers = evaluate(pass, &q.rules, ctx.now);
    let ok = match &q.when {
        Some(e) => combine(e, &answers, 0)? && refused.is_none(),
        None => answers.values().all(|x| *x),
    };
    let result = refused.unwrap_or(if ok { "yes" } else { "no" });

    let mut out = json!({ "ok": ok, "answers": answers });
    if let Some(r) = refused { out["refused"] = json!(r); }
    if q.visitor {
        let code = pass.filter(|p| p.expires_at > ctx.now && p.human && !p.salt.is_empty()).map(|p| sha(&format!("visitor|{}|{}", p.salt, q.place))[..24].to_string());
        out["visitor"] = json!(code);
    }
    if refused.is_none() {
        out["receipt"] = receipt(&agent, &q, &answers, ok, ctx.now);
    }
    if ctx.delegated() {
        append(s, user, &agent, &q, result, ctx.now)?;
    }
    out["custom"] = json!({ "pass_op": "check", "verified_human": answers.get("verified_human").copied().unwrap_or(false).to_string() });
    Ok(out)
}

/// The receipt names the place and the question, never the person.
fn receipt(agent: &str, q: &Question, answers: &BTreeMap<&'static str, bool>, ok: bool, now: u64) -> Value {
    let said = answers.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>().join(",");
    let expires = now + RECEIPT_TTL;
    json!({
        "v": 1, "agent": agent, "place": q.place, "purpose": q.purpose, "nonce": q.nonce, "answers": said, "ok": ok, "expires": expires,
        "digest": sha(&format!("receipt|1|{agent}|{}|{}|{}|{said}|{ok}|{expires}", q.place, q.purpose, q.nonce)),
    })
}

pub fn entry_hash(e: &Entry) -> String {
    sha(&format!("log|{}|{}|{}|{}|{}|{}|{}", e.n, e.at, e.agent, e.place, e.purpose, e.result, e.prev))
}

fn append(s: &mut dyn Store, user: &str, agent: &str, q: &Question, result: &str, now: u64) -> Result<(), Fail> {
    let mut log: Vec<Entry> = load(s, LOG_MAP, user)?.unwrap_or_default();
    let (n, prev) = log.last().map_or((1, String::new()), |e| (e.n + 1, e.hash.clone()));
    let mut e = Entry { n, at: now - now % 3600, agent: agent.to_string(), place: q.place.clone(), purpose: q.purpose.clone(), result: result.to_string(), prev, hash: String::new() };
    e.hash = entry_hash(&e);
    log.push(e);
    if log.len() > LOG_KEEP { log.remove(0); }
    save(s, LOG_MAP, user, &log)
}

/// Everything held about the person, for the person only.
fn overview(s: &mut dyn Store, ctx: &Ctx) -> Result<Value, Fail> {
    let user = ctx.owner()?;
    let pass: Option<Pass> = load(s, PASS_MAP, user)?;
    let policy: Policy = load(s, POLICY_MAP, user)?.unwrap_or_default();
    let log: Vec<Entry> = load(s, LOG_MAP, user)?.unwrap_or_default();
    let pass = pass.map(|p| json!({
        "human": p.human, "score": p.score, "has_pass": p.has_pass, "issued_at": p.issued_at, "expires_at": p.expires_at,
        "since": p.since, "sources": p.sources, "wallet_year": p.wallet_year, "live": p.expires_at > ctx.now,
    }));
    Ok(json!({ "version": VERSION, "pass": pass, "stopped": policy.stopped, "agents": policy.agents, "log": log, "custom": { "pass_op": "overview" } }))
}
