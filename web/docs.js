import { $, el, store, copy } from "./ui.js";
import { C, TAU, fit, text, box, weave, rosette, seal, loop, clamp } from "./art.js";
import { createGateway } from "./lib/gateway.js";

/* one language choice for the whole page */
const setLang = (l) => { store.set("lang", l); document.querySelectorAll(".smp").forEach((s) => { const has = s.querySelector(`[data-l=${l}]`) ? l : s.querySelector("[data-l]").dataset.l; s.querySelectorAll("[data-l]").forEach((p) => { p.hidden = p.dataset.l !== has; }); s.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === has)); const r = s.querySelector("[data-run]"); if (r) r.hidden = has !== "js"; }); };
document.querySelectorAll("[data-lang]").forEach((b) => { b.onclick = () => { const y = b.getBoundingClientRect().top; setLang(b.dataset.lang); scrollBy({ top: b.getBoundingClientRect().top - y, behavior: "instant" }); }; }); setLang(store.get("lang", "js"));
document.querySelectorAll("[data-cp]").forEach((b) => { b.onclick = () => copy(b, b.closest(".smp").querySelector("[data-l]:not([hidden])").textContent); });

/* run an example: it becomes a small module that uses the same library files */
const lib = new URL("lib/index.js", location.href).href, show = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));
async function runCode(id) {
  const out = $(id + "o"), lines = [], put = (...a) => { lines.push(a.map(show).join(" ")); out.textContent = lines.join("\n"); }; out.hidden = false; out.textContent = "Running…";
  const src = $(id).textContent, imports = [], body = src.replace(/^import .*$/gm, (l) => { imports.push(l.replace(/"yesper(\/\w+)?"/, (_, s) => JSON.stringify(s ? new URL(`lib${s}.js`, location.href).href : lib))); return ""; });
  const url = URL.createObjectURL(new Blob([`${imports.join("\n")}\nexport default async (console) => {\n${body}\n};`], { type: "text/javascript" }));
  try { await (await import(url)).default({ log: put, error: put }); if (!lines.length) out.textContent = "Done. Nothing was printed."; } catch (e) { put(`${e.name}: ${e.message}`); } finally { URL.revokeObjectURL(url); }
}
document.querySelectorAll("[data-run]").forEach((b) => { b.onclick = async () => { b.disabled = true; await runCode(b.dataset.run); b.disabled = false; }; });

/* try the API */
const API = { "Ask": ["POST", "/v1/ask", { user: "ada", place: "shop.example", rules: { min_score: 70 } }], "Ask for permission": ["POST", "/v1/requests", { user: "ada", purpose: "member price", days: 7, per_day: 3, places: ["shop.example"] }], "Your usage": ["GET", "/v1/usage"], "The person’s page": ["POST", "/v1/me/ada", {}], "Revoke ada’s pass": ["POST", "/v1/me/ada", { revoke: true }], "Put ada’s pass back": ["POST", "/v1/me/ada", { reset: true }], "Status": ["GET", "/v1/status"], "All errors": ["GET", "/v1/errors"] };
const h = await createGateway(), key = (await (await h(new Request("http://x/v1/keys", { method: "POST", body: '{"name":"Docs reader"}' }))).json()).key;
{ const pick = el("select", { ariaLabel: "Call" }, ...Object.keys(API).map((k) => el("option", { textContent: k }))), line = el("p", { className: "mono" }), body = el("textarea", { spellcheck: false, ariaLabel: "Body" }), out = el("pre", { className: "out", ariaLive: "polite", textContent: "The answer appears here." });
  const set = () => { const [m, p, b] = API[pick.value]; line.textContent = `${m} ${p}`; body.hidden = !b; body.value = b ? JSON.stringify(b, null, 2) : ""; }; pick.onchange = set;
  $("apit").append(el("p", { className: "mono", textContent: `Key: ${key}` }), pick, line, body, el("button", { className: "btn", textContent: "Send", onclick: async () => { const [m, p] = API[pick.value], t = performance.now(), r = await h(new Request("http://x" + p, { method: m, headers: { authorization: "Bearer " + key }, body: m === "GET" ? undefined : body.value })); out.textContent = `${r.status}, ${(performance.now() - t).toFixed(1)} ms\n${JSON.stringify(await r.json(), null, 2)}`; } }), out); set(); }

/* words into code */
$("ggo").onclick = async () => {
  const t = $("gin").value.toLowerCase(), o = [], did = ["a human"], near = (re) => +(t.match(re)?.[1] ?? NaN);
  const place = t.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/)?.[0]; if (place) { o.push(`place: "${place}"`); did.push(`the place ${place}`); }
  const raw = near(/score[^0-9.]{0,30}(\d+)/); if (raw >= 0) { const l = [50, 70, 90].find((x) => x >= raw) ?? 90; o.push(`minScore: ${l}`); did.push(`a score of ${l} or more${l !== raw ? " (only 50, 70 and 90 are allowed)" : ""}`); }
  const left = near(/(\d+) (?:more )?days?(?! old)/); if (left >= 0 && !/held|for the (past|last)|old/.test(t)) { o.push(`minDaysLeft: ${Math.min(30, left)}`); did.push(`${Math.min(30, left)} days left`); } else if (left >= 0) { o.push(`minAgeDays: ${left}`); did.push(`a pass held for ${left} days`); }
  if (/recogni[sz]e|remember|same person|next time|visitor/.test(t)) { o.push("visitor: true"); did.push("a code to know them again"); }
  const code = `import { connect } from "yesper";\nconst pass = await connect({ sandbox: true });\n\nconst r = await pass.ask("ada", {${o.length ? "\n  " + o.join(",\n  ") + ",\n" : ""}});\nif (r.ok) {\n  console.log("yes");\n} else {\n  console.log("no");\n}`;
  $("gcode").textContent = code; const { connect } = await import("./lib/index.js"), pass = await connect({ sandbox: true });
  const args = Object.fromEntries(o.map((x) => { const i = x.indexOf(": "); return [x.slice(0, i), JSON.parse(x.slice(i + 2))]; }));
  const r = await pass.ask("ada", args); $("gsay").textContent = `I read: ${did.join(", ")}. Ada gets ${r.ok ? "yes" : "no"}.`;
};

/* permissions you can press */
{ const who = ["You", "Issuer", "Allowed agent", "Anyone else"], rows = { issue: ["Only the issuer can write a pass, even about yourself.", 1, "Yes, if you allowed it. A new issuer key waits 48 hours first.", 2, "No. not_issuer.", 1, "No. Terminal 3 stops the call.", 1], check: ["Yes. Your own question isn’t limited or logged.", 0, "Not unless you also allow it to ask.", 1, "Yes, inside your limits. It hears true or false.", 0, "No. Terminal 3 stops the call.", 1], revoke: ["No. You delete with forget instead.", 1, "Yes, if you allowed it.", 0, "No. not_issuer.", 1, "No. Terminal 3 stops the call.", 1], forget: ["Yes. Pass, limits and log all go.", 0, "No. owner_only.", 1, "No. owner_only.", 1, "No. Terminal 3 stops the call.", 1], limit: ["Yes, for any of your agents.", 0, "No. owner_only.", 1, "No. It can’t raise its own limit.", 1, "No. Terminal 3 stops the call.", 1], overview: ["Yes. Everything held about you.", 0, "No. owner_only.", 1, "No. owner_only.", 1, "No. Terminal 3 stops the call.", 1] };
  const note = el("p", { className: "say", role: "status", textContent: "Pick a square." }), grid = el("div", { className: "pgrid" }, el("span"), ...who.map((w) => el("b", { textContent: w })));
  for (const [f, r] of Object.entries(rows)) { grid.append(el("code", { textContent: f })); who.forEach((w, i) => { const no = r[i * 2 + 1] === 1; grid.append(el("button", { className: no ? "no" : "yes", textContent: no ? "no" : "yes", ariaLabel: `${f}, ${w}: ${no ? "no" : "yes"}`, onclick: (e) => { grid.querySelectorAll("button").forEach((b) => b.classList.toggle("sel", b === e.target)); note.textContent = `${w}, ${f}: ${r[i * 2]}`; } })); }); } $("perm").append(grid, note); }

/* search */
const idx = [...document.querySelectorAll(".ch")].flatMap((c) => [{ id: c.id, t: c.querySelector("h2").textContent, x: c.textContent.replace(/\s+/g, " ") }]);
const openSearch = () => { $("sd").showModal(); $("sq").select(); }; $("find").onclick = openSearch;
addEventListener("keydown", (e) => { if ((e.key === "/" && !e.target.closest?.("input,textarea,[contenteditable]")) || (e.key === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); openSearch(); } });
$("sq").oninput = () => { const q = $("sq").value.trim().toLowerCase(); $("sr").replaceChildren(...(q.length < 2 ? [] : idx.map((c) => ({ ...c, at: c.x.toLowerCase().indexOf(q), hit: c.t.toLowerCase().includes(q) })).filter((c) => c.at >= 0).sort((a, b) => b.hit - a.hit).slice(0, 7).map((c) => el("a", { href: "#" + c.id, onclick: () => $("sd").close() }, el("b", { textContent: c.t }), el("span", { textContent: "…" + c.x.slice(Math.max(0, c.at - 40), c.at + 70) + "…" }))))); if (q.length > 1 && !$("sr").children.length) $("sr").append("Nothing found. Try a shorter word."); };
$("sq").onkeydown = (e) => { if (e.key === "Enter") $("sr").querySelector("a")?.click(); };

/* hard words explain themselves */
const terms = Object.fromEntries([...document.querySelectorAll("#words dt")].map((d) => [d.textContent, d.nextElementSibling.textContent]));
for (const w of ["DID", "Credits", "Visitor code", "Issuer"]) { const tw = document.createTreeWalker($("words").parentElement, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest("pre,code,h2,h3,b,dl,a,button,th,.pane,.fb") ? 2 : 1)); let n; while ((n = tw.nextNode())) { const i = n.data.search(new RegExp(`\\b${w}s?\\b`, "i")); if (i < 0) continue; const m = n.data.slice(i).match(/^\w+( code)?/)[0], len = w.includes(" ") ? m.length : m.split(" ")[0].length, rest = n.splitText(i); rest.splitText(len); const a = el("abbr", { title: terms[w], tabIndex: 0, textContent: rest.data }); rest.replaceWith(a); break; } }
document.querySelectorAll("[data-fb]").forEach((b) => { b.onclick = () => { b.parentElement.textContent = "Good to know. This stays in your browser, nothing was sent."; }; });

/* chapters light up in the list */
const links = [...document.querySelectorAll(".toc a")]; const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) links.forEach((a) => a.toggleAttribute("data-on", a.hash === "#" + e.target.id)); }, { rootMargin: "-15% 0px -75%" }); document.querySelectorAll(".ch").forEach((c) => io.observe(c));

/* drawings */
const dot = (x, X, Y, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }, node = (x, X, Y, s, w, z) => { box(x, X - w / 2, Y - z * 1.7, w, z * 3.4, z); x.fillStyle = C.card; x.fill(); x.strokeStyle = C.ink; x.lineWidth = 2; x.stroke(); text(x, s, X, Y + 1, z, { a: "center" }); }, line = (x, a, b, c, d) => { x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
const FIG = {
  flow(x, w, h, t) { const z = clamp(w / 40, 12, 19), P = [[.13, .5, "Person"], [.45, .2, "Issuer"], [.45, .8, "Agent"], [.82, .5, "Contract"]].map(([a, b, s]) => [a * w, b * h, s]), k = (t % 6) / 6, go = (a, b, from, c) => { const q = clamp((k - from) * 4); if (q > 0 && q < 1) dot(x, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, z * .45, c); }; line(x, ...P[0].slice(0, 2), ...P[1].slice(0, 2)); line(x, ...P[0].slice(0, 2), ...P[2].slice(0, 2)); line(x, ...P[1].slice(0, 2), ...P[3].slice(0, 2)); line(x, ...P[2].slice(0, 2), ...P[3].slice(0, 2)); go(P[0], P[1], 0, C.g1); go(P[0], P[2], 0, C.g1); go(P[1], P[3], .22, C.g2); go(P[2], P[3], .45, C.ink); go(P[3], P[2], .7, "#7ED3A8"); P.forEach((p) => node(x, p[0], p[1], p[2], z * 6.2, z)); if (k > .92) seal(x, P[2][0] + z * 5, P[2][1], z * 1.8, t, "YES"); },
  codes(x, w, h, t) { const z = clamp(w / 40, 12, 19); ["a.example", "b.example"].forEach((s, i) => { const y = h * (.27 + i * .46); line(x, w * .16, h / 2, w * .52, y); dot(x, w * .16 + w * .36 * ((t / 2.5 + i * .5) % 1), h / 2 + (y - h / 2) * ((t / 2.5 + i * .5) % 1), 5, C.g2); node(x, w * .52, y, s, z * 7, z); rosette(x, w * .82, y, h * .19, t * .2, i ? 6 : 11, i ? 7 : 9, i ? .55 : .66, i ? .4 : .26); }); node(x, w * .16, h / 2, "Person", z * 6, z); },
  gate(x, w, h, t) { const g = h * .78, k = t % 5; line(x, 0, g, w, g); weave(x, w * .55, h * .2, 26, g - h * .2, t, w * .5, w * .7); [0, 1].forEach((i) => { const q = k - i * 1.5; if (q < 0) return; const ok = i === 1, X = ok ? w * (.08 + q * .27) : q < 1.6 ? w * (.08 + q * .27) : w * (.51 - (q - 1.6) * .25); if (X > w + 40 || X < -40) return; dot(x, X, g - 40, 11, C.ink); box(x, X - 12, g - 27, 24, 27, [12, 12, 2, 2]); x.fill(); if (ok) seal(x, X, g - 74, 17, t, "YES"); }); },
  limits(x, w, h, t) { const n = 10, k = (t * 1.6) % 14, s = w / 15; for (let i = 0; i < 14; i++) { if (i > k) break; const over = i >= n; dot(x, s * (i + 1), h * .5, s * .3, over ? C.no : C.g1); } x.strokeStyle = C.ink; x.lineWidth = 3; x.beginPath(); x.moveTo(s * (n + .5), h * .2); x.lineTo(s * (n + .5), h * .8); x.stroke(); text(x, "10 a day", s * (n + .3), h * .13, 15, { a: "right" }); },
  data(x, w, h, t) { const z = clamp(w / 42, 11, 17), col = [.12, .38, .64, .88], stop = [["Email", 1], ["Wallet", 1], ["Score", 2], ["Yes or no", 3]]; ["Person", "Our server", "Contract", "Agent"].forEach((s, i) => { text(x, s, w * col[i], h * .09, z, { a: "center" }); line(x, w * col[i], h * .17, w * col[i], h * .96); }); stop.forEach(([s, e], i) => { const y = h * (.29 + i * .19), a = w * col[i === 3 ? 2 : i === 2 ? 1 : 0], b = w * col[e]; weave(x, a, y - 5, b - a, 10, t, 0, w); dot(x, a + (b - a) * ((t / 3 + i * .2) % 1), y, 6, C.ink); x.fillStyle = C.no; if (e < 3) x.fillRect(b - 2, y - 15, 5, 30); text(x, s, a + 8, y - 20, z * .92, { w: 500 }); }); },
};
loop([...[...document.querySelectorAll(".fig")].map((c) => [c, (t) => { const [x, w, h2] = fit(c); FIG[c.dataset.fig](x, w, h2, t || 4); }]), ...[...document.querySelectorAll(".chb")].map((c) => [c, (t) => { const [x, w, h2] = fit(c), n = +c.dataset.n; x.strokeStyle = C.line; for (let k = 0; k < 9; k++) { x.beginPath(); for (let i = 0; i <= w; i += 5) x.lineTo(i, h2 / 2 + Math.sin(i / w * TAU * (2 + n % 5) + k * .3 + t * .25) * h2 * .4 * Math.cos(k * .35 + n) * Math.cos(i / w * TAU * (1 + n % 3))); x.stroke(); } }])]);
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
