// Every error and refusal, with why it happens and what fixes it. The docs page is built from this list.
export const ERRORS = {
  bad_input: ["The question has a field that is missing, unknown or out of range.", "Read the detail after the colon. Score levels are 50, 70 and 90 only."],
  no_calling_user: ["The call didn't say which person it is about.", "Send the person's DID as pii_did, or user in this package."],
  owner_only: ["An agent tried something only the person can do.", "Limits, the log and deletion belong to the person. Ask them to do it."],
  not_issuer: ["Someone other than the issuer tried to write a pass.", "Only the issuer service can issue or revoke."],
  not_delegated: ["The issuer acted without a person's permission.", "The person must allow the issuer first."],
  issuer_not_configured: ["The contract has no issuer yet.", "The tenant sets config.issuer once after deploying."],
  too_many_agents: ["The person already has 10 active agents.", "They need to remove one first."],
  stopped: ["The person stopped all agents.", "Wait. Only they can resume."],
  paused: ["The person paused this agent.", "Wait, or ask them to resume it."],
  permission_ended: ["The permission ran out, was used up, or was removed.", "Ask the person for a new one."],
  daily_limit: ["The agent used all its questions for today.", "Try again after midnight UTC, and reuse a receipt while it's valid."],
  outside_hours: ["The person only allows questions at certain hours.", "Try again inside those hours (UTC)."],
  place_not_allowed: ["The person didn't allow questions for this place.", "Send the exact place they allowed, or ask them to add it."],
  score_probing: ["A second score level was asked on the same day.", "Pick one level and keep to it."],
  parent_ended: ["The agent this one works for has lost its permission.", "Fix the parent agent first."],
  parent_paused: ["The agent this one works for is paused.", "Resume the parent agent first."],
  parent_removed: ["The agent this one works for no longer exists.", "Ask the person to set the parent again."],
  bad_key: ["The API key is missing or unknown.", "Create a sandbox key with POST /v1/keys."],
  rate_limited: ["Too many calls in a short time.", "Wait a minute, then slow down."],
  not_found: ["Nothing exists at that address.", "Check the path and the ID."],
  group_too_small: ["A group question needs at least 5 people.", "Smaller groups would point at one person."],
  bad_receipt: ["The receipt was changed, is out of date, or is for another place.", "Ask again and send the new receipt within 10 minutes."],
};

export class HumanPassError extends Error {
  constructor(code, detail) {
    const [why = "Something went wrong.", fix = "Try again."] = ERRORS[code] || [];
    super(`${code}: ${detail || why} ${fix}`);
    this.name = "HumanPassError"; this.code = code; this.fix = fix;
  }
}
