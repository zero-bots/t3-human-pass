// The owner's side of a pass, on the practice engine. State stays in this browser.
import { $, el, store, thump, copy, setTheme, setLight } from "./ui.js";
import { C, fit, text, box, weave, rosette, seal, pattern, micro, loop, still, clamp, ease } from "./art.js";
import { Engine, DAY, logIntact } from "./lib/engine.js";
import { PRESETS, ruleWords, logWords, reviewRequest, unusual, limitFromWords, agentState, trustLevel, renewReminder } from "./lib/people.js";
import { newKeys, signReceipt } from "./lib/receipt.js";
import { sha256 } from "./lib/sha256.js";
import qrcode from "./qrcode.js";

const ME = "you", WORDS = "amber river lamp cedar violet stone paper north copper meadow swift quiet orange harbor winter clover".split(" ");
const blank = () => ({ engine: null, names: {}, inbox: [], shift: 0, notify: "first", told: {}, draft: null, id: crypto.randomUUID(), recovery: [], keys: null, lock: null, helper: "" });
let S = { ...blank(), ...store.get("wallet", {}) }, engine = new Engine(S.engine), tab = "pass", stamp = null, flipped = false;
engine.state.config.issuer = "issuer";
const now = () => Math.floor(Date.now() / 1000) + S.shift * DAY, save = () => { S.engine = engine.state; store.set("wallet", S); }, name = (a) => S.names[a] || a;
const act = (fn, input, caller = ME) => { const r = engine.call({ user: ME, caller, now: now() }, fn, input); save(); return r; };
const view = () => act("overview"), hash = () => sha256("card " + S.id), secret = () => { const h = hash(); return [0, 1, 2].map((i) => WORDS[parseInt(h.slice(20 + i * 2, 22 + i * 2), 16) % 16]).join(" "); };
let undoTimer; function toast(t, undo) { const b = $("toast"); clearTimeout(undoTimer); b.replaceChildren(t, ...(undo ? [el("button", { className: "k small", textContent: "Undo", onclick: () => { b.hidden = true; undo(); } })] : [])); b.hidden = false; undoTimer = setTimeout(() => { b.hidden = true; }, 6000); }
function sheet(title, ...kids) { const d = $("sheet"); $("sheetin").replaceChildren(el("div", { className: "vh" }, el("h2", { className: "h", textContent: title }), el("button", { className: "k small", textContent: "Close", onclick: () => d.close() })), ...kids); if (!d.open) d.showModal(); }
const btn = (t, f, c = "k") => el("button", { type: "button", className: c, textContent: t, onclick: f }), para = (t, c = "plain") => el("p", { className: c, textContent: t });
const saveFile = (n, data, type = "application/json") => { const a = el("a", { href: URL.createObjectURL(new Blob([typeof data === "string" ? data : JSON.stringify(data, null, 2)], { type })), download: n }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

/* pass */
const pass = () => view().pass;
function make() {
  S.draft ??= { step: 0, at: Date.now() }; save();
  const steps = [["Your wallet", "A real sign-up reads one address and checks it. Here a made-up wallet stands in.", "Use the sample wallet"], ["Your email code", "Terminal 3 would email you a code. The practice code is filled in.", "Use code 4821"], ["Write the pass", "The issuer writes the result. It holds a score and dates, and no wallet.", "Write it"]], [t, d, b] = steps[S.draft.step];
  sheet(`Step ${S.draft.step + 1} of 3: ${t}`, para(d), btn(b, async (e) => {
    if (S.draft.step < 2) { S.draft.step++; save(); return make(); }
    e.target.disabled = true; const t0 = performance.now(), times = [], list = el("ul", { className: "steps3" }); $("sheetin").append(list);
    for (const [label, f] of [["Checked the sample wallet", () => ({ human: true, score: 82, has_pass: true, sources: ["zerobots"], wallet_year: true, salt: sha256("salt " + S.id) })], ["Wrote the pass", (x) => act("issue", x, "issuer") && x], ["Asked one test question", () => act("check", {})]]) { const s = performance.now(); times.x = f(times.x); list.append(el("li", { textContent: `${label}, ${(performance.now() - s).toFixed(1)} ms` })); await new Promise((r) => setTimeout(r, still ? 0 : 280)); }
    const secs = Math.max(1, Math.round((Date.now() - S.draft.at) / 1000)); S.draft = null; save(); thump(true); list.after(para(`Done. It took you ${secs} second${secs > 1 ? "s" : ""}. With real accounts, most of the time goes to waiting for the email.`), btn("See my pass", () => $("sheet").close(), "btn")); draw();
  }, "btn"), para("Close this any time. You'll come back to the same step."));
}
async function show(place = "", nonce = "", purpose = "showing my pass") {
  if (!pass()?.live) return $("say").textContent = "You need a valid pass first.";
  S.keys ??= await newKeys(); const door = "door-" + (place || "anyone"); S.names[door] = place || "Anyone you show it to"; const r = act("check", { place, nonce, purpose, visitor: !!place }, door);
  if (!r.receipt) return sheet("Not sent", para(`Your own limits blocked this answer. Reason: ${r.refused.replaceAll("_", " ")}.`));
  const token = await signReceipt(r.receipt, r.visitor, S.keys.privateJwk), key = btoa(JSON.stringify({ x: S.keys.publicJwk.x, y: S.keys.publicJwk.y })).replace(/=+$/, ""), url = new URL("verify.html", location.href); url.hash = `${token}~${key}`;
  const q = qrcode(0, "L"); q.addData(url.href); q.make(); const img = el("img", { className: "qr", alt: "QR code that opens this receipt", src: q.createDataURL(4, 8) });
  stamp = { word: r.ok ? "YES" : "NO", at: performance.now() }; thump(r.ok); draw();
  sheet("Show this", img, para("Whoever scans it sees yes or no, for 10 minutes. It's signed by your practice pass, so it proves the format and not a real person."), el("div", { className: "row" }, btn("Copy receipt", (e) => copy(e.target, token)), el("a", { className: "k linkk", href: url.href, textContent: "Open it" })));
}
function drawPass() {
  const p = pass(), live = p?.live, days = live ? Math.ceil((p.expires_at - now()) / DAY) : 0, v = view();
  $("state").textContent = v.stopped && live ? "Everything is stopped" : live ? "Your pass is ready" : p ? "Your pass ran out" : S.draft ? "Almost there" : "No pass yet";
  $("left").textContent = live ? `${days} day${days > 1 ? "s" : ""} left. ${Object.values(v.agents).filter((r) => agentState(r, now()) === "active").length} agents can ask.` : p ? "Agents hear no until you renew." : "It takes three steps.";
  $("phrase").textContent = live ? `Your words: ${secret()}. The real page always shows them. A copy can't.` : "";
  $("mainacts").replaceChildren(...(live ? [btn("Show my pass", () => show(), "btn"), btn("Answer a shop", scan)] : [btn(p ? "Renew for 30 days" : S.draft ? "Carry on" : "Make my pass", p ? renew : make, "btn")]), ...(live && days <= 5 ? [btn("Renew", renew)] : []), ...(live ? [btn("Remind me", () => { saveFile("renew-my-pass.ics", renewReminder(p.expires_at, location.origin + "/wallet.html"), "text/calendar"); toast("Add the file to your calendar. It rings 5 days before the end."); })] : []));
  $("back").hidden = !flipped; $("front").style.visibility = flipped ? "hidden" : ""; $("back").textContent = flipped ? JSON.stringify({ human: p?.human ?? null, live: !!live, expires: p ? new Date(p.expires_at * 1000).toISOString().slice(0, 10) : null, wallet: "not stored", name: "not stored", code: hash().slice(0, 16) }, null, 2) : "";
}
function renew() { const r = act("issue", { human: true, score: 82, has_pass: true, sources: ["zerobots"], wallet_year: true }, "issuer"); thump(true); $("say").textContent = r.renewed ? "Checked again and renewed for 30 days." : "Your pass is ready."; draw(); }
function scan() {
  const inp = el("input", { placeholder: "shop.example, or paste the shop's link", id: "shopin" }), go = () => { let place = inp.value.trim(), nonce = ""; try { const u = new URL(place); place = u.searchParams.get("place") || u.host; nonce = u.searchParams.get("nonce") || ""; } catch {} if (place) approve(place, nonce); };
  const video = el("video", { playsInline: true, muted: true, className: "cam", hidden: true });
  const cam = "BarcodeDetector" in window && btn("Scan a code", async () => { try { const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); video.hidden = false; video.srcObject = st; await video.play(); const det = new BarcodeDetector({ formats: ["qr_code"] }), stop = () => st.getTracks().forEach((t) => t.stop()); $("sheet").addEventListener("close", stop, { once: true }); const look = async () => { if (!$("sheet").open) return; const [c] = await det.detect(video).catch(() => []); if (c) { stop(); inp.value = c.rawValue; go(); } else setTimeout(look, 250); }; look(); } catch { toast("The camera isn't available. Paste the link instead."); } });
  sheet("Answer a shop", el("label", { className: "field" }, "Shop", inp), video, el("div", { className: "row", style: "margin-top:16px" }, btn("Next", go, "btn"), cam)); inp.focus();
}
const approve = (place, nonce) => sheet(`Tell ${place.slice(0, 60)}?`, para("It will learn: a human is here, yes or no. It won't learn your wallet, score, name, or that you visited any other shop."), el("div", { className: "row" }, btn("Tell them", () => show(place.slice(0, 80), nonce, "asked by the shop"), "btn"), btn("Don't", () => $("sheet").close())));

/* agents */
const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agent";
function limit(input, msg) { try { act("limit", input); if (msg) toast(msg); draw(); return true; } catch (e) { toast(e.message.replace(/^\w+: /, "").replace(/^./, (c) => c.toUpperCase()) + "."); return false; } }
const trustText = (id) => { const t = trustLevel(view().log, id); return t.level ? `Trust: ${t.name}, ${t.clean_days} clean days. You could allow ${t.suggest.per_day} questions a day.` : "Trust: new. It grows with clean days."; };
function drawAgents() {
  const v = view(), list = Object.entries(v.agents).sort((a, b) => b[1].until - a[1].until);
  $("stopall").textContent = v.stopped ? "Resume all" : "Stop all"; $("stopall").onclick = () => { limit({ stopped: !v.stopped }, v.stopped ? "Agents can ask again." : `Stopped. ${list.length} agent${list.length === 1 ? "" : "s"} will hear no.`); thump(v.stopped); };
  $("agents").replaceChildren(...(list.length ? list.map(([id, r]) => { const st = v.stopped ? "stopped" : agentState(r, now()); return el("article", { className: "ag " + st }, el("div", {}, el("h3", { textContent: name(id) }), para(ruleWords(r, now())), para(trustText(id)), para(`Asked ${r.day === Math.floor(now() / DAY) ? r.used : 0} times today.`)), el("span", { className: "tag " + (st === "active" ? "" : "no"), textContent: st }), el("div", { className: "row" }, ...(st === "ended" ? [btn("Allow again", () => limit({ agent: id, days: 7 }, `${name(id)} can ask for 7 days.`))] : [btn(r.paused ? "Resume" : "Pause", () => limit({ agent: id, paused: !r.paused })), btn("Change", () => edit(id, r)), btn("See what it sees", () => peek(id)), btn("Let it ask now", () => askAs(id)), btn("Remove", () => limit({ agent: id, remove: true }, `${name(id)} can't ask any more.`), "k warn")]))); }) : [para("No agent can ask about you. Allow one above, or open Requests.")]));
  const kids = (p) => Object.entries(v.agents).filter(([, r]) => (r.parent || null) === p), branch = (p) => { const k = kids(p); return k.length ? el("ul", {}, ...k.map(([id, r]) => el("li", {}, el("span", { className: "nodeb " + agentState(r, now()), textContent: name(id) }), branch(id)))) : ""; };
  $("tree").replaceChildren(el("span", { className: "nodeb me", textContent: "You" }), branch(null));
}
function peek(id) { const copyE = new Engine(structuredClone(engine.state)), r = copyE.call({ user: ME, caller: id, now: now() }, "check", { rules: { min_score: 70 }, place: view().agents[id].places[0] || "" }); sheet(`What ${name(id)} would get`, el("pre", { className: "out", textContent: JSON.stringify({ ok: r.ok, answers: r.answers, ...(r.refused ? { refused: r.refused } : {}) }, null, 2) }), para("That's the whole answer. This look doesn't count as a question.")); }
function askAs(id) {
  const r = act("check", { rules: { min_score: 70 }, place: view().agents[id].places[0] || "", purpose: "practice question" }, id); thump(r.ok);
  if (S.notify === "all" || (S.notify === "first" && !S.told[id])) { S.told[id] = 1; toast(`${name(id)} asked and ${r.refused ? "was refused" : r.ok ? "heard yes" : "heard no"}.`); if (globalThis.Notification?.permission === "granted") navigator.serviceWorker?.ready.then((w) => w.showNotification(`${name(id)} asked about you`, { body: r.ok ? "It heard yes." : "It heard no." })); }
  save(); draw();
}
function edit(id, r) {
  const days = el("select", {}, ...[1, 7, 30].map((d) => el("option", { value: d, textContent: d === 1 ? "1 day" : `${d} days`, selected: d === 7 }))), per = el("input", { type: "number", min: 1, max: 1000, value: r.per_day }), hrs = el("select", {}, ...[["", "Any time"], ["8,18", "8:00 to 18:00 UTC"], ["18,8", "18:00 to 8:00 UTC"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: String(r.hours || "") === v }))), pl = el("input", { value: r.places.join(", "), placeholder: "any shop" }), par = el("select", {}, el("option", { value: "", textContent: "You" }), ...Object.keys(view().agents).filter((a) => a !== id).map((a) => el("option", { value: a, textContent: name(a), selected: r.parent === a }))), once = el("input", { type: "checkbox", checked: r.once });
  const F = (t, n) => el("label", { className: "field" }, t, n), send = () => limit({ agent: id, days: +days.value, per_day: +per.value, once: once.checked, hours: hrs.value ? hrs.value.split(",").map(Number) : [0, 0], places: pl.value.split(",").map((x) => x.trim()).filter(Boolean), parent: par.value }, "Saved.") && $("sheet").close();
  sheet(name(id), el("div", { className: "row" }, ...Object.entries(PRESETS).map(([k, p]) => btn(k[0].toUpperCase() + k.slice(1), () => { days.value = p.days; per.value = p.per_day; once.checked = p.once; }))), F("How long", days), F("Questions a day", per), F("Hours", hrs), F("Only for these shops", pl), F("Works for", par), el("label", { className: "tick" }, once, "One question, then stop"), btn("Save", send, "btn"));
}
$("words").onsubmit = (e) => {
  e.preventDefault(); const t = $("wordsin").value.trim(); if (!t) return;
  const who = (t.match(/(?:let|allow|pause|stop|remove|resume)\s+(?:the |my )?(.+?)(?=\s+(?:ask|to ask|once|for|until|today|\d+ times)|[,.]|$)/i)?.[1] || "").trim().slice(0, 40), rule = limitFromWords(t, now());
  if (!who) { $("wsay").textContent = "Start with a name, like: let Shop helper ask for a week."; return; }
  const id = Object.keys(S.names).find((k) => S.names[k].toLowerCase() === who.toLowerCase()) || slug(who), test = new Engine(structuredClone(engine.state)); let words;
  try { const r = test.call({ user: ME, caller: ME, now: now() }, "limit", { agent: id, ...rule }); words = ruleWords(r.agents[id], now()); } catch (x) { $("wsay").textContent = x.message; return; }
  $("wsay").replaceChildren(`${who}: ${words} `, btn("Yes, do that", () => { S.names[id] ??= who; if (limit({ agent: id, ...rule }, "Done.")) { $("wordsin").value = ""; $("wsay").textContent = ""; } }, "k small"));
};

/* requests */
const SAMPLES = [["Shop helper", "see the member price", 7, 3, ["shop.example"]], ["Table finder", "book a table on Friday", 1, 1, ["eat.example"]], ["Everything bot", "", 30, 500, []], ["News reader", "post a comment", 30, 5, ["news.example"]]];
$("sample").onclick = () => { const [n, purpose, days, per_day, places] = SAMPLES[(S.next = ((S.next ?? -1) + 1)) % SAMPLES.length]; S.names[slug(n)] ??= n; S.inbox.unshift({ id: crypto.randomUUID(), agent: slug(n), purpose, days, per_day, places }); save(); draw(); };
function decide(q, yes) {
  const before = structuredClone(engine.state), box0 = structuredClone(S.inbox); if (yes && !limit({ agent: q.agent, days: q.days, per_day: q.per_day, places: q.places, paused: false })) return;
  if (yes && S.helper && !q.seen) { q.seen = true; return sheet(`Waiting for ${S.helper}`, para(`You said yes. ${S.helper} has to agree too. In practice you play both.`), el("div", { className: "row" }, btn(`${S.helper} agrees`, () => { $("sheet").close(); decide(q, true); }, "btn"), btn(`${S.helper} refuses`, () => { $("sheet").close(); decide(q, false); }, "k warn"))); }
  S.inbox = S.inbox.filter((x) => x.id !== q.id); save(); draw(); toast(yes ? `${name(q.agent)} can ask.` : `${name(q.agent)} was refused.`, () => { engine.state = before; S.inbox = box0; save(); draw(); });
}
function drawInbox() {
  $("badge").hidden = !S.inbox.length; $("badge").textContent = S.inbox.length;
  $("inbox").replaceChildren(...(S.inbox.length ? S.inbox.map((q) => {
    const rv = reviewRequest(q), c = el("article", { className: "rq " + rv.level }, el("h3", { textContent: name(q.agent) }), para(q.purpose ? `Wants to ${q.purpose}.` : "Gives no reason."), para(`${q.per_day} question${q.per_day > 1 ? "s" : ""} a day for ${q.days} day${q.days > 1 ? "s" : ""}, ${q.places.length ? "only for " + q.places.join(", ") : "for any shop"}.`), rv.notes.length ? el("ul", { className: "notes" }, ...rv.notes.map((n) => el("li", { textContent: n }))) : "", para("It would hear: human, yes or no."), el("div", { className: "row" }, btn("Allow", () => decide(q, true), "k on"), rv.level === "wide" ? btn("Allow a narrow version", () => decide({ ...q, days: 1, per_day: 3 }, true)) : "", btn("Refuse", () => decide(q, false), "k warn")));
    let x0 = null, y0, dx = 0; c.onpointerdown = (e) => { if (!e.target.closest("button")) { x0 = e.clientX; y0 = e.clientY; } }; c.onpointermove = (e) => { if (x0 === null) return; dx = e.clientX - x0; if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - y0)) { c.setPointerCapture(e.pointerId); c.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`; c.dataset.lean = dx > 0 ? "yes" : "no"; } };
    c.onpointerup = c.onpointercancel = (e) => { if (x0 === null) return; x0 = null; if (e.type === "pointerup" && Math.abs(dx) > 110) decide(q, dx > 0); else { c.style.transform = ""; delete c.dataset.lean; } dx = 0; }; return c;
  }) : [para("Nothing is waiting.")]));
}

/* log */
function drawLog() {
  const log = view().log; $("logok").textContent = log.length ? (logIntact(log) ? "Each line is tied to the one before. Nothing has been changed." : "A line was changed.") : "No one has asked yet."; $("logok").classList.toggle("bad", !logIntact(log));
  $("warn").replaceChildren(...unusual(log).map((u) => para(`Worth a look: ${name(u.agent)} ${u.what}.`, "alert"))); $("wlog").replaceChildren(...[...log].reverse().map((e) => el("li", {}, el("span", { textContent: logWords(e, name) }), el("code", { textContent: e.hash.slice(0, 12) }))));
}
$("export").onclick = () => saveFile("my-pass-log.json", { note: "Practice log", log: view().log });

/* more */
function drawMore() {
  const sw = (t, k, d, f) => el("label", { className: "tick" }, el("input", { type: "checkbox", checked: store.get(k, d), onchange: (e) => { store.set(k, e.target.checked); f?.(e.target.checked); } }), t), nt = el("select", { onchange: (e) => { S.notify = e.target.value; save(); if (S.notify !== "none") globalThis.Notification?.requestPermission?.(); } }, ...[["all", "Every time"], ["first", "Only an agent's first question"], ["none", "Never"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: S.notify === v })));
  const sec = (t, ...k) => el("section", { className: "msec" }, el("h2", { className: "h", textContent: t }), ...k);
  $("more").replaceChildren(
    sec("Tell me when an agent asks", nt),
    sec("Feel", sw("Stamp sound", "sound", false, () => thump(true)), sw("Vibrate on answers", "vibrate", true), el("div", { className: "row" }, btn("Night colours", () => setTheme(document.documentElement.dataset.theme === "dark" ? "day" : "dark")), btn("UV light", () => setLight(!document.documentElement.classList.contains("uv"))))),
    sec("If you lose this phone", para("Pick two ways back in. In practice nothing is sent anywhere."), ...["Another wallet of yours", "A passkey on a second device", "A code on paper", "Two people you trust"].map((w) => el("label", { className: "tick" }, el("input", { type: "checkbox", checked: S.recovery.includes(w), onchange: (e) => { S.recovery = e.target.checked ? [...S.recovery, w] : S.recovery.filter((x) => x !== w); save(); $("rec").textContent = recText(); } }), w)), el("p", { id: "rec", className: "say", textContent: recText() })),
    sec("Ask someone at home too", para("New agents then need a yes from both of you. You can still stop everything alone."), el("label", { className: "field" }, "Their name", el("input", { value: S.helper, maxLength: 30, placeholder: "Nobody", onchange: (e) => { S.helper = e.target.value.trim(); save(); toast(S.helper ? `${S.helper} is asked too.` : "Only you decide now."); } }))),
    ...(window.PublicKeyCredential ? [sec("Lock with your fingerprint or face", para("Uses a passkey on this device. It locks this practice page and never leaves your device."), btn(S.lock ? "Remove the lock" : "Lock it", async () => { try { if (S.lock) { await unlock(); S.lock = null; } else { const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "Yesper practice" }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "practice pass", displayName: "Practice pass" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { userVerification: "required" } } }); S.lock = btoa(String.fromCharCode(...new Uint8Array(c.rawId))); } save(); draw(); toast(S.lock ? "Locked from the next visit." : "The lock is gone."); } catch { toast("Your device didn't confirm it. Nothing changed."); } }))] : []),
    sec("Move to a new wallet", para("The pass, limits and history move. The old card stops working and the pattern on the new one is different."), btn("Move it", () => { if (!pass()) return toast("There's no pass to move."); S.id = crypto.randomUUID(); save(); toast("Moved. The old card is void."); go("pass"); })),
    sec("Skip time", para(`The practice clock is ${S.shift} day${S.shift === 1 ? "" : "s"} ahead.`), el("div", { className: "row" }, ...[1, 7, 26, 31].map((d) => btn(`${d} day${d > 1 ? "s" : ""}`, () => { S.shift += d; save(); draw(); toast(`Moved ${d} day${d > 1 ? "s" : ""} ahead.`); })))),
    sec("Put it on your home screen", para("In your browser's menu, choose Add to Home Screen. It opens without a connection after that.")),
    sec("Delete everything", para("Removes the pass, every limit and the log."), btn("Delete my pass", () => sheet("Delete everything?", para("This can't be undone."), btn("Yes, delete", () => { act("forget"); const slip = { what: "pass, limits and log deleted", hour: new Date(now() * 1000).toISOString().slice(0, 13) + ":00Z", code: sha256("deleted " + S.id).slice(0, 16) }; S = blank(); save(); draw(); sheet("Deleted", el("pre", { className: "out", textContent: JSON.stringify(slip, null, 2) }), btn("Save this slip", () => saveFile("deleted.json", slip))); }, "k warn")), "k warn")));
}
const recText = () => (S.recovery.length >= 2 ? "Good. Any one of them gets you back in." : `Pick ${2 - S.recovery.length} more.`);

function draw() { drawPass(); drawAgents(); drawInbox(); drawLog(); if (tab === "more") drawMore(); }
function go(t) { tab = t; document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== "v-" + t; }); document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === t)); draw(); scrollTo(0, 0); }
document.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => go(b.dataset.tab); });
$("flip").onclick = () => { flipped = !flipped; $("flip").classList.toggle("turn", flipped); drawPass(); };

/* the card follows the pointer, or the phone's tilt */
const tilt = { x: 0, y: 0 }, card = $("flip"), lean = (x, y) => { tilt.x = clamp(x, -1, 1); tilt.y = clamp(y, -1, 1); if (!still) card.style.transform = `rotateY(${tilt.x * 11}deg) rotateX(${-tilt.y * 9}deg)`; };
card.onpointermove = (e) => { const r = card.getBoundingClientRect(); lean(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); }; card.onpointerleave = () => lean(0, 0);
addEventListener("deviceorientation", (e) => { if (e.gamma != null) lean(e.gamma / 35, (e.beta - 45) / 35); });
const P = {}; loop([[$("front"), (t) => {
  const [x, w, h] = fit($("front")), u = w / 100, p = engine.state.pass[ME], live = p && p.expires_at > now(), k = (P[S.id] ??= pattern(hash()));
  x.fillStyle = C.card; box(x, 1, 1, w - 2, h - 2, u * 5); x.fill(); x.strokeStyle = C.line; x.lineWidth = 1.5; x.stroke(); micro(x, "yes or no and nothing else  ", u * 6, u * 4.2, w - u * 12, u * 1.15); micro(x, "yes or no and nothing else  ", u * 6, h - u * 4.2, w - u * 12, u * 1.15);
  x.globalAlpha = live ? 1 : .3; rosette(x, u * 24, h * .36, u * 17, t * .2 + k.turn, k.q, k.n, k.inner, k.amp, 1.1); x.globalAlpha = 1; text(x, "Yesper", u * 48, h * .19, u * 8); text(x, live ? "valid" : p ? "ran out" : "empty", u * 48, h * .31, u * 5, { w: 500, c: C.dim });
  ["Wallet", "Score", "Name"].forEach((s, i) => { const y = h * (.62 + i * .115); text(x, s, u * 7, y, u * 4.6, { w: 500, c: C.dim }); weave(x, u * 25, y - u * 2.9, u * 30, u * 5.8, (i % 2 ? -1 : 1) * t * .7 + i, 0, w); });
  if (live) { const s = stamp ? ease((performance.now() - stamp.at) / 300) : 1; seal(x, u * 78, h * .7, u * 14 * (still ? 1 : 1.6 - .6 * s), t * .35 + tilt.x * 2.4 + tilt.y, stamp?.word || "YES"); }
}]]);

/* pull down to check again */
let py = null; addEventListener("touchstart", (e) => { py = scrollY <= 0 && tab === "pass" && !$("sheet").open ? e.touches[0].clientY : null; }, { passive: true }); addEventListener("touchmove", (e) => { if (py !== null) $("pull").style.height = clamp((e.touches[0].clientY - py) / 2, 0, 60) + "px"; }, { passive: true }); addEventListener("touchend", () => { if (py !== null && parseFloat($("pull").style.height) > 45) { draw(); $("say").textContent = "Checked just now."; } $("pull").style.height = "0"; py = null; });
const net = () => { if (!navigator.onLine) $("say").textContent = "You're offline. This is what the page knew last."; }; addEventListener("offline", net); net();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

const unlock = () => navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: "public-key", id: Uint8Array.from(atob(S.lock), (c) => c.charCodeAt(0)) }], userVerification: "required" } });
if (S.lock) { const app = document.querySelector(".app"), tell = para("Locked. Use your fingerprint, face or device code."), gate = el("div", { className: "in", style: "padding-block:90px" }, el("h1", { textContent: "Your practice pass is locked" }), tell, btn("Unlock", async () => { try { await unlock(); gate.remove(); app.hidden = false; } catch { tell.textContent = "That didn't work. Try again."; } }, "btn")); app.hidden = true; app.before(gate); }
const q = new URLSearchParams(location.search); go(["agents", "inbox", "log", "more"].includes(q.get("tab")) ? q.get("tab") : "pass");
if (q.get("ask") && q.get("place")) { if (pass()?.live) approve(q.get("place"), (q.get("nonce") || "").slice(0, 80)); else $("say").textContent = `${q.get("place").slice(0, 60)} is asking. Make a pass first.`; }
