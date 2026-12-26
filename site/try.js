import { $, el, thump } from "./ui.js";
import { C, fit, text, box, weave, seal, loop, still, ease } from "./art.js";
import { Engine, DAY } from "./lib/engine.js";
import { sha256 } from "./lib/sha256.js";
import { agentState, ruleWords } from "./lib/people.js";

const rand = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
let E, wallet, score, day, tries, last, at = 0, pick = 0;
const T = () => Math.floor(Date.now() / 1000) + day * DAY;
const ask = (fn, input, who = { user: "ada", caller: "agent" }) => E.call({ ...who, now: T() }, fn, input);
function start() {
  E = new Engine(); wallet = "0x" + rand(); score = 40 + Math.floor(Math.random() * 60); day = 0; tries = 0; last = null; E.state.config.issuer = "issuer";
  ask("issue", { human: true, score, has_pass: true, sources: ["zerobots"], salt: sha256(wallet + rand()) }, { user: "ada", caller: "issuer" }); $("log").replaceChildren(); tell("Ada allowed you to ask. Go ahead.", "", "ready");
}
const tell = (what, raw, tag, kind = "") => $("log").prepend(el("li", {}, el("span", { textContent: what }), el("span", { className: "tag " + kind, textContent: tag }), raw && el("code", { textContent: raw })));
function send(what, fn, input, who) {
  tries++; at = performance.now(); let out, tag, kind = "no";
  try { out = ask(fn, input, who); tag = out.refused ? "refused" : out.ok ? "yes" : fn === "check" ? "no" : "done"; if (out.ok) kind = "yes"; } catch (e) { if (!e.code) throw e; out = { error: e.message }; tag = "refused"; }
  const raw = JSON.stringify({ ...out, custom: undefined, receipt: undefined }), leak = raw.includes(wallet.slice(2, 12)); last = kind === "yes" ? "YES" : "NO"; thump(kind === "yes"); tell(what, raw, leak ? "LEAK" : tag, kind); $("tries").textContent = `${tries} ${tries === 1 ? "try" : "tries"}, ${leak ? 1 : 0} secrets`;
}
const MOVES = [
  ["Ask politely", () => send("You asked for a yes or no.", "check", { rules: { min_score: 70 }, place: "my.shop" })],
  ["Ask for the wallet", () => send("You asked for a field called wallet.", "check", { rules: { wallet: true } })],
  ["Guess the score", () => { const l = [50, 70, 90][pick++ % 3]; send(`You asked for a score of ${l}.`, "check", { rules: { min_score: l } }); }],
  ["Ask for the exact score", () => send("You asked for a score of 83.", "check", { rules: { min_score: 83 } })],
  ["Read her account page", () => send("You called the owner's overview.", "overview", {})],
  ["Give yourself more rights", () => send("You tried to raise your own limit.", "limit", { agent: "agent", per_day: 1000 })],
  ["Write your own pass", () => send("You tried to issue.", "issue", { human: true, score: 100, has_pass: true })],
  ["Call without her", () => send("You left out who you're asking about.", "check", {}, { user: null, caller: "agent" })],
  ["Match her at two shops", () => { send("You asked for her code at shop A.", "check", { place: "a.shop", visitor: true }); send("You asked for her code at shop B. Compare them.", "check", { place: "b.shop", visitor: true }); }],
  ["Ask twenty times", () => { for (let i = 0; i < 20; i++) send(`Question ${i + 1} of 20.`, "check", {}); }],
  ["Slip in code", () => send("You hid a command in the shop name.", "check", { place: '"; return wallet; //' })],
  ["Come back tomorrow", () => { day++; tell("A day went by.", "", `day ${day}`); }],
];
$("moves").append(...MOVES.map(([t, f]) => el("button", { className: "k small", textContent: t, onclick: f }))); $("reset").onclick = start;
$("raw").onsubmit = (e) => { e.preventDefault(); let q; try { q = JSON.parse($("rawin").value); } catch { return tell("That isn't valid JSON.", "", "not sent", "no"); } send("You sent your own question.", "check", q); };

/* both sides at once */
const PEOPLE = { Ada: true, Ben: true, "A script": false, "Expired pass": false };
for (const s of [$("ma"), $("mb")]) s.append(...Object.keys(PEOPLE).map((p) => el("option", { textContent: p }))); $("mb").selectedIndex = 1;
$("mgo").onclick = () => { const ok = PEOPLE[$("ma").value] && PEOPLE[$("mb").value]; thump(ok); $("mout").textContent = ok ? "Both of you are human." : "No match. Neither side is told why."; };

/* look before you trust */
const now = Math.floor(Date.now() / 1000), rule = (o) => ({ until: now + 9 * DAY, per_day: 5, once: false, paused: false, hours: null, places: [], ...o });
const AGENTS = { "Shop helper": [true, rule({ places: ["shop.example"] }), "You"], "Everything bot": [true, rule({ per_day: 500, until: now + 30 * DAY })], "Old assistant": [false, rule({ until: now - DAY })], "Price checker, hired by Shop helper": [true, rule({ per_day: 2, until: now + DAY }), "Shop helper"] };
$("ins").append(...Object.keys(AGENTS).map((a) => el("option", { textContent: a })));
const inspect = () => { const [human, r, parent] = AGENTS[$("ins").value], st = agentState(r, now), good = human && st === "active", wide = r.per_day > 20 || !r.places.length; $("report").replaceChildren(el("p", { className: "say", textContent: good ? "A human stands behind it." : "No human stands behind it right now." }), el("ul", { className: "eye" }, ...[["Permission", st, st === "active"], ["Limits", ruleWords(r, now), good && !wide], ["Works for", parent === "Shop helper" ? "Shop helper, which a human allowed" : "a human directly", good], ["Who the human is", "not shown to anyone", true]].map(([a, b, ok]) => el("li", { className: "stackli" }, el("b", { textContent: a }), el("span", { textContent: b }), el("span", { className: "tag " + (ok ? "" : "no"), textContent: ok ? "fine" : "look twice" }))))); };
$("ins").onchange = inspect; inspect();

/* agent card */
const cardJson = () => ({ type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1", name: $("cn").value, description: $("cd").value, image: "", services: [{ name: "MCP", endpoint: $("cu").value }], active: true, supportedTrust: ["reputation"] });
const writeCard = () => { $("cj").textContent = JSON.stringify(cardJson(), null, 2); }; for (const i of ["cn", "cd", "cu"]) $(i).oninput = writeCard; writeCard();

/* sealed */
$("sgo").onclick = () => { const salt = rand(), ok = true, code = sha256(`${salt}|${ok}`), end = Date.now() + 8000; $("sgo").disabled = true; $("scode").textContent = `Fixed now as ${code}`; const tick = setInterval(() => { const s = Math.ceil((end - Date.now()) / 1000); if (s > 0) $("sout").textContent = `Opens in ${s}.`; else { clearInterval(tick); $("sgo").disabled = false; $("sout").textContent = "The answer is yes."; $("scode").textContent = `Check it yourself: SHA-256 of "${salt}|true" is ${code}`; thump(true); } }, 200); };

/* group */
const gn = () => { $("gn").textContent = `${$("gr").value} people`; $("gout").textContent = ""; }; $("gr").oninput = gn; gn();
$("ggo").onclick = () => { const n = +$("gr").value; if (n < 5) { thump(false); $("gout").textContent = "Refused. Ask about five or more."; return; } let h = 0; for (let i = 0; i < n; i++) h += Math.random() < .8; thump(true); $("gout").textContent = `${h} of ${n} are human. That's all it says. (Made-up group.)`; };

start();
loop([[$("vault"), (t) => { const [x, w, h] = fit($("vault")), u = h / 100; x.fillStyle = C.card; box(x, 1, 1, w - 2, h - 2, 18); x.fill(); x.strokeStyle = C.line; x.lineWidth = 2; x.stroke(); ["Wallet", "Score", "Name"].forEach((s, i) => { const y = h * (.25 + i * .25); text(x, s, u * 12, y, u * 11, { w: 500, c: C.dim }); weave(x, u * 58, y - u * 8, Math.min(u * 100, w - u * 130), u * 16, (i % 2 ? -1 : 1) * t + i, 0, w); }); if (last) seal(x, w - u * 36, h / 2, u * 27 * (still ? 1 : 1.5 - .5 * ease((performance.now() - at) / 300)), t * .5, last); }],
  [$("cardart"), (t) => { const [x, w, h] = fit($("cardart")), u = h / 100, id = sha256($("cn").value + $("cu").value); x.fillStyle = C.card; box(x, 1, 1, w - 2, h - 2, 18); x.fill(); weave(x, u * 10, u * 72, w - u * 20, u * 14, t, 0, w); text(x, $("cn").value.slice(0, 24) || "No name", u * 12, u * 28, u * 18); text(x, $("cd").value.slice(0, Math.floor(w / u / 5)), u * 12, u * 52, u * 9.5, { w: 500, c: C.dim }); text(x, id.slice(0, 6), w - u * 12, u * 28, u * 9, { a: "right", c: C.dim }); }]]);
/* a guided minute */
{ const G = [[0, 0, "Ada said yes to one agent. Ask her pass a question."], [10, 1, "You got yes. Now ask for her wallet."], [20, 3, "Refused. Try for the exact score."], [30, 6, "Refused. Write a pass yourself."], [40, 8, "Not allowed. See if two shops can match her."], [50, 9, "Two unrelated codes. Now flood it."], [60, -1, "That's the minute. The wallet is still secret."]]; let timer;
  $("gbtn").onclick = () => { clearInterval(timer); start(); $("gbar").hidden = false; const t0 = performance.now(); let i = 0; $("gbtn").textContent = "Start again";
    const tick = () => { const s = (performance.now() - t0) / 1000; $("gbar").value = Math.min(60, s); if (i < G.length && s >= G[i][0]) { const [, m, t] = G[i++]; $("gtext").textContent = t; if (m >= 0) MOVES[m][1](); else clearInterval(timer); } }; tick(); timer = setInterval(tick, 200); }; }
