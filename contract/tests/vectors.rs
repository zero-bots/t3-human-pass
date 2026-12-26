//! Replays spec/vectors.json, so the contract and the JavaScript practice engine can't drift apart.
use human_pass::logic::{call, Ctx, Store};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Default)]
struct Mem(BTreeMap<(String, String), Vec<u8>>);

impl Store for Mem {
    fn get(&self, m: &str, k: &str) -> Result<Option<Vec<u8>>, String> { Ok(self.0.get(&(m.into(), k.into())).cloned()) }
    fn put(&mut self, m: &str, k: &str, v: &[u8]) -> Result<(), String> { self.0.insert((m.into(), k.into()), v.to_vec()); Ok(()) }
    fn delete(&mut self, m: &str, k: &str) -> Result<bool, String> { Ok(self.0.remove(&(m.into(), k.into())).is_some()) }
}

#[test]
fn contract_matches_the_shared_vectors() {
    let steps: Vec<Value> = serde_json::from_str(include_str!("../../spec/vectors.json")).unwrap();
    let mut mem = Mem::default();
    for (i, s) in steps.iter().enumerate() {
        if let Some(c) = s["config"].as_array() {
            mem.put("config", c[0].as_str().unwrap(), c[1].as_str().unwrap().as_bytes()).unwrap();
            continue;
        }
        let ctx: Ctx = serde_json::from_value(serde_json::json!({ "user": s["user"], "caller": s["caller"], "now": s["now"] })).unwrap();
        let before = mem.0.clone();
        let got = call(&mut mem, &ctx, s["fn"].as_str().unwrap(), s["input"].to_string().as_bytes());
        match (&s["want"]["fail"], got) {
            (Value::String(code), Err(e)) => {
                assert_eq!(e.to_string().split(':').next(), Some(code.as_str()), "step {i}: {s}");
                mem.0 = before; // the host rolls a failed call back
            }
            (Value::Null, Ok(v)) => assert_eq!(v, s["want"]["ok"], "step {i}: {s}"),
            (want, got) => panic!("step {i}: wanted {want}, got {got:?}\n{s}"),
        }
    }
    assert!(steps.len() > 1000);
}
