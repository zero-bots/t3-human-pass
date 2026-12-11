use human_pass::logic::*;

const USER: &[u8] = &[0x11; 20];
const ISSUER: &[u8] = &[0x22; 20];
const AGENT: &[u8] = &[0x33; 20];

#[test]
fn only_the_issuer_acting_for_a_user_can_issue() {
    assert_eq!(issuer_key(Some(USER), Some(ISSUER), true, Some(ISSUER)), Ok(key(USER)));
    assert_eq!(issuer_key(Some(USER), Some(AGENT), true, Some(ISSUER)), Err(PassError::NotIssuer));
    assert_eq!(issuer_key(Some(USER), Some(USER), false, Some(ISSUER)), Err(PassError::NotIssuer));
    assert_eq!(issuer_key(Some(ISSUER), Some(ISSUER), false, Some(ISSUER)), Err(PassError::NotDelegated));
    assert_eq!(issuer_key(Some(USER), Some(ISSUER), true, None), Err(PassError::IssuerNotConfigured));
}

#[test]
fn check_answers_yes_no_and_expires() {
    let p = parse_issue(br#"{"human":true,"score":72,"has_pass":true}"#, 1_000).unwrap();
    let r = parse_rules(br#"{"rules":{"min_score":70,"has_pass":true}}"#).unwrap();
    let a = evaluate(Some(&p), &r, 2_000);
    assert!(a["verified_human"] && a["min_score"] && a["has_pass"]);
    let late = evaluate(Some(&p), &r, 1_000 + PASS_TTL_SECS);
    assert!(!late["verified_human"] && !late["min_score"]);
    assert!(!evaluate(None, &Rules::default(), 0)["verified_human"]);
    assert!(!evaluate(Some(&p), &parse_rules(br#"{"rules":{"min_score":90}}"#).unwrap(), 2_000)["min_score"]);
}

#[test]
fn bad_input_is_refused() {
    assert!(parse_issue(br#"{"human":true,"score":101,"has_pass":false}"#, 0).is_err());
    assert!(parse_issue(br#"{"human":true,"score":5,"has_pass":false,"wallet":"0x1"}"#, 0).is_err());
    assert_eq!(parse_rules(b"").unwrap(), Rules::default());
}
