use human_pass::logic::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;

const USER: &str = "1111111111111111111111111111111111111111";
const ISSUER: &str = "2222222222222222222222222222222222222222";
const AGENT: &str = "3333333333333333333333333333333333333333";
const NOW: u64 = 1_800_000_000;

struct Mem(BTreeMap<String, Vec<u8>>);
impl Store for Mem {
    fn get(&self, m: &str, k: &str) -> Result<Option<Vec<u8>>, String> { Ok(self.0.get(&format!("{m}/{k}")).cloned()) }
    fn put(&mut self, m: &str, k: &str, v: &[u8]) -> Result<(), String> { self.0.insert(format!("{m}/{k}"), v.to_vec()); Ok(()) }
    fn delete(&mut self, m: &str, k: &str) -> Result<bool, String> { Ok(self.0.remove(&format!("{m}/{k}")).is_some()) }
}

fn new() -> Mem {
    let mut m = Mem(BTreeMap::new());
    m.put("config", "issuer", ISSUER.as_bytes()).unwrap();
    m
}
fn run(m: &mut Mem, caller: &str, now: u64, f: &str, input: Value) -> Result<Value, Fail> {
    call(m, &Ctx { user: Some(USER.into()), caller: Some(caller.into()), now }, f, input.to_string().as_bytes())
}
fn issue(m: &mut Mem) {
    run(m, ISSUER, NOW, "issue", json!({ "human": true, "score": 72, "has_pass": true, "salt": "ab".repeat(32) })).unwrap();
}

#[test]
fn only_the_issuer_can_write_a_pass() {
    let mut m = new();
    let p = json!({ "human": true, "score": 72, "has_pass": true });
    assert_eq!(run(&mut m, AGENT, NOW, "issue", p.clone()), Err(Fail::NotIssuer));
    assert_eq!(run(&mut m, USER, NOW, "issue", p.clone()), Err(Fail::NotIssuer));
    assert!(run(&mut m, ISSUER, NOW, "issue", p).is_ok());
}

#[test]
fn a_pass_answers_yes_then_expires() {
    let mut m = new();
    issue(&mut m);
    assert_eq!(run(&mut m, AGENT, NOW, "check", json!({ "rules": { "min_score": 70 } })).unwrap()["ok"], true);
    assert_eq!(run(&mut m, USER, NOW + PASS_DAYS * DAY, "check", json!({})).unwrap()["ok"], false);
}

#[test]
fn an_agent_never_sees_the_score_the_salt_or_the_person() {
    let mut m = new();
    issue(&mut m);
    let out = run(&mut m, AGENT, NOW, "check", json!({ "rules": { "min_score": 70, "has_pass": true }, "place": "shop", "visitor": true })).unwrap().to_string();
    assert!(!out.contains("72,") && !out.contains("72}"));
    assert!(!out.contains(&"ab".repeat(32)) && !out.contains(USER));
    assert_eq!(run(&mut m, AGENT, NOW, "overview", json!({})), Err(Fail::OwnerOnly));
    assert_eq!(run(&mut m, AGENT, NOW, "limit", json!({ "agent": AGENT })), Err(Fail::OwnerOnly));
}

#[test]
fn stopping_everything_turns_every_answer_to_no() {
    let mut m = new();
    issue(&mut m);
    run(&mut m, USER, NOW, "limit", json!({ "stopped": true })).unwrap();
    let r = run(&mut m, AGENT, NOW, "check", json!({})).unwrap();
    assert_eq!((r["ok"].clone(), r["answers"]["verified_human"].clone(), r["refused"].clone()), (json!(false), json!(false), json!("stopped")));
}

#[test]
fn passes_written_by_version_one_still_work() {
    let mut m = new();
    m.put("pass", USER, br#"{"human":true,"score":80,"has_pass":true,"issued_at":1799990000,"expires_at":1802582000}"#).unwrap();
    let r = run(&mut m, AGENT, NOW, "check", json!({ "rules": { "min_age_days": 1 } })).unwrap();
    assert_eq!((r["answers"]["verified_human"].clone(), r["answers"]["min_age_days"].clone()), (json!(true), json!(false)));
}

#[test]
fn a_new_issuer_key_waits_48_hours() {
    let mut m = new();
    issue(&mut m);
    m.put("config", "issuer", AGENT.as_bytes()).unwrap();
    let p = json!({ "human": true, "score": 1, "has_pass": true });
    assert_eq!(run(&mut m, AGENT, NOW, "issue", p.clone()).unwrap()["issued"], false);
    assert_eq!(run(&mut m, AGENT, NOW + 2 * DAY, "issue", p).unwrap()["issued"], true);
}
