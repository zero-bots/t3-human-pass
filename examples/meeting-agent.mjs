// A useful agent: finds times two calendars are both free, and only answers people with a pass.
//   node examples/meeting-agent.mjs ada mine.ics theirs.ics
// It reads UTC and date-only events. Repeating events and other time zones are refused, not guessed.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { connect } from "../packages/js/src/index.js";

export function busy(ics) {
  const t = ics.replace(/\r?\n[ \t]/g, ""), at = (k, e) => { const m = e.match(new RegExp(`^${k}(;[^:\\r\\n]*)?:(\\S+)`, "m")); if (!m) return null; const d = m[2].match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z)?$/); if (!d) throw new Error("Export the calendar in UTC. This file uses another time zone."); return Date.UTC(d[1], d[2] - 1, d[3], d[4] || 0, d[5] || 0, d[6] || 0); };
  return [...t.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map(([, e]) => { if (/^RRULE/m.test(e)) throw new Error("This calendar has repeating events, which this agent can't read yet."); const s = at("DTSTART", e); return [s, at("DTEND", e) ?? s + 86_400_000]; });
}
export function freeSlots(calendars, { from, days = 7, minutes = 30, hours = [9, 17], max = 5 }) {
  const all = calendars.flat(), len = minutes * 60_000, out = [], day0 = Math.floor(from / 86_400_000) * 86_400_000;
  for (let d = 0; d < days; d++) for (let s = day0 + d * 86_400_000 + hours[0] * 3_600_000; s + len <= day0 + d * 86_400_000 + hours[1] * 3_600_000 && out.length < max; s += len) if (s >= from && !all.some(([a, b]) => a < s + len && b > s)) out.push(new Date(s).toISOString());
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const [user, a, b] = process.argv.slice(2); if (!b) { console.error("Usage: meeting-agent.mjs <person> <mine.ics> <theirs.ics>"); process.exit(1); }
  const pass = await connect({ sandbox: true }); // sample people: ada, bo, cy, dee
  if (!(await pass.ask(user, { place: "calendar", purpose: "find a time" })).ok) { console.log("No pass, no times. This keeps bots from filling the calendar."); process.exit(2); }
  console.log(freeSlots([a, b].map((f) => busy(readFileSync(f, "utf8"))), { from: Date.now() }).join("\n") || "No shared time in the next 7 days.");
}
