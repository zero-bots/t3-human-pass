// Helpers for the person's side: ready-made limits, plain words, warnings.
import { DAY, PASS_DAYS } from "./engine.js";

export const PRESETS = {
  strict: { days: 1, per_day: 1, once: true },
  normal: { days: 30, per_day: 10, once: false },
  open: { days: 30, per_day: 100, once: false },
};
export const REASONS = { stopped: "you stopped all agents", paused: "it was paused", permission_ended: "its permission had ended", daily_limit: "it had asked too often", outside_hours: "it was outside the hours you set", place_not_allowed: "you didn't allow that place", score_probing: "it tried a second score level", parent_ended: "the agent it works for had no permission", parent_paused: "the agent it works for was paused", parent_removed: "the agent it works for was gone" };

export function agentState(rule, now) { return rule.until <= now ? "ended" : rule.paused ? "paused" : "active"; }

export function ruleWords(rule, now) {
  const s = agentState(rule, now); if (s === "ended") return "Can't ask anything. Its permission has ended.";
  const left = Math.ceil((rule.until - now) / DAY), bits = [rule.once ? "one question" : `up to ${rule.per_day} question${rule.per_day > 1 ? "s" : ""} a day`];
  if (rule.hours) bits.push(`between ${rule.hours[0]}:00 and ${rule.hours[1]}:00 UTC`);
  if (rule.places.length) bits.push(`only for ${rule.places.join(", ")}`);
  return `${s === "paused" ? "Paused. When resumed, it can ask " : "Can ask "}${bits.join(", ")}, for ${left} more day${left > 1 ? "s" : ""}.`;
}

export function logWords(e, name = (a) => a) {
  const at = new Date(e.at * 1000).toISOString().replace("T", " ").slice(0, 13) + ":00 UTC", where = e.place ? ` for ${e.place}` : "", why = e.purpose ? ` (${e.purpose})` : "";
  const what = e.result === "yes" ? "It heard yes." : e.result === "no" ? "It heard no." : `Refused, because ${REASONS[e.result] || e.result}.`;
  return `Around ${at}, ${name(e.agent)} asked${where}${why}. ${what}`;
}

// Checks a permission request before the person says yes.
export function reviewRequest(r) {
  const out = [];
  if ((r.days ?? PASS_DAYS) > 7) out.push("It wants more than a week.");
  if ((r.per_day ?? 10) > 20) out.push("It wants to ask very often.");
  if (!r.purpose) out.push("It doesn't say what for.");
  if (!r.places?.length) out.push("It could ask on behalf of any shop.");
  return { level: out.length > 1 ? "wide" : out.length ? "check" : "narrow", notes: out };
}

// Things worth a look in the log: bursts and new refusals.
export function unusual(log) {
  const out = [], per = {};
  for (const e of log) { const k = `${e.agent}|${e.at}`; per[k] = (per[k] || 0) + 1; }
  for (const [k, n] of Object.entries(per)) if (n >= 5) out.push({ agent: k.split("|")[0], at: +k.split("|")[1], what: `asked ${n} times in one hour` });
  for (const e of log) if (e.result === "score_probing") out.push({ agent: e.agent, at: e.at, what: "tried to work out the score" });
  return out;
}

// "let the shopping helper ask 5 times a day until Sunday, 9 to 17, for shop.example"
export function limitFromWords(text, now = Date.now() / 1000) {
  const t = text.toLowerCase(), out = {}, num = { one: 1, two: 2, three: 3, five: 5, ten: 10 }, n = (x) => num[x] ?? +x;
  if (/\b(stop|block|remove)\b/.test(t)) return { remove: true };
  if (/\bpause\b/.test(t)) return { paused: true };
  if (/\bresume\b/.test(t)) out.paused = false;
  let m;
  if (/\b(once|one time|a single time)\b/.test(t)) out.once = true;
  if ((m = t.match(/\b(\d+|one|two|three|five|ten) (?:times?|questions?) (?:a|per|each) day/))) out.per_day = n(m[1]);
  if ((m = t.match(/\bfor (\d+|a|one|two|three|five|ten) (day|week|month)s?/))) out.days = Math.min(PASS_DAYS, (m[1] === "a" ? 1 : n(m[1])) * { day: 1, week: 7, month: 30 }[m[2]]);
  else if (/\btoday\b/.test(t)) out.days = 1;
  else if ((m = t.match(/until (?:the )?(weekend|sunday|monday|tuesday|wednesday|thursday|friday|saturday)/))) {
    const want = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].indexOf(m[1] === "weekend" ? "sunday" : m[1]);
    out.days = (want - new Date(now * 1000).getUTCDay() + 7) % 7 || 7;
  }
  if ((m = t.match(/\b(\d{1,2})(?::00)? ?(?:to|-) ?(\d{1,2})(?::00)?\b/)) && +m[1] < 24 && +m[2] <= 24) out.hours = [+m[1], +m[2]];
  const places = t.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/g); if (places) out.places = [...new Set(places)];
  return out;
}

// How far an agent has earned its limits. Based only on the person's own log.
export function trustLevel(log, agent) {
  const mine = log.filter((e) => e.agent === agent), last = mine.findLastIndex((e) => e.result !== "yes" && e.result !== "no"), clean = mine.slice(last + 1), days = new Set(clean.map((e) => Math.floor(e.at / DAY))).size;
  const level = days >= 14 ? 3 : days >= 5 ? 2 : days >= 2 ? 1 : 0;
  return { level, name: ["new", "known", "steady", "trusted"][level], clean_days: days, suggest: { per_day: [3, 10, 30, 100][level], days: [1, 7, 14, 30][level] } };
}

// A company: each employee is an entry, and their agents work for it. Remove the employee and the agents stop.
export function companyLimits(employee, agents, days = PASS_DAYS) {
  const boss = `staff:${employee}`; return [{ agent: boss, days, per_day: 1 }, ...agents.map((a) => ({ agent: a, days, parent: boss }))];
}
export const offboard = (employee) => ({ agent: `staff:${employee}`, remove: true });

// A calendar file, so people get a reminder without giving anyone an email address.
export function renewReminder(expiresAt, url = "https://t3app.zerobots.network") {
  const f = (t) => new Date(t * 1000).toISOString().replace(/[-:]|\.\d+/g, ""), at = expiresAt - 5 * DAY;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Yesper//Reminder//EN", "BEGIN:VEVENT", `UID:${expiresAt}@yesper`, `DTSTAMP:${f(at)}`, `DTSTART:${f(at)}`, `DTEND:${f(at + 900)}`, "SUMMARY:Renew my Yesper pass", `DESCRIPTION:It ends in 5 days. ${url}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Renew my Yesper pass", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
