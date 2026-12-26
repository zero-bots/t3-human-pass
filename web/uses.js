import { $, el, thump, copy } from "./ui.js";
import { C, TAU, fit, text, seal, box, weave, loop, still, clamp } from "./art.js";
import { Engine, DAY } from "./lib/engine.js";
import { USES } from "./uses-data.js";
const all = Object.values(USES).flat(), NOW = 1_800_000_000, E = new Engine(); E.state.config.issuer = "i";
E.call({ user: "good", caller: "i", now: NOW - 9 * DAY }, "issue", { human: true, score: 92, has_pass: true }); E.call({ user: "old", caller: "i", now: NOW - 40 * DAY }, "issue", { human: true, score: 92, has_pass: true });
const VISITORS = [["Agent with a pass behind it", "good"], ["Agent whose pass ran out", "old"], ["Script with nobody behind it", "none"]];
const says = (r) => [r.min_score && `a score of at least ${r.min_score}`, r.min_days_left && `a pass that lasts ${r.min_days_left} more day${r.min_days_left > 1 ? "s" : ""}`, r.min_age_days && `a pass held for ${r.min_age_days} day${r.min_age_days > 1 ? "s" : ""} or more`].filter(Boolean).join(" and ");
let cur, walk = null;
function choose(name, scroll) {
  cur = all.find((u) => u[0] === name) || all[0]; walk = null; const [n, place, rules] = cur; document.querySelectorAll(".u").forEach((b) => b.setAttribute("aria-pressed", b.dataset.u === n));
  $("ut").textContent = n; $("uq").textContent = `${place} asks: is there a human${says(rules) ? `, with ${says(rules)}` : ""}?`; $("ur").textContent = "Send someone to the door."; $("ucode").hidden = true;
  const key = { min_score: "minScore", min_days_left: "minDaysLeft", min_age_days: "minAgeDays" }; $("ucode").textContent = `const r = await pass.ask(person, {\n  place: "${place}",${Object.entries(rules).map(([k, v]) => `\n  ${key[k]}: ${v},`).join("")}\n});\nif (r.ok) {\n  // ${cur[3]}\n} else {\n  // ${cur[4]}\n}`;
  history.replaceState(null, "", "#" + encodeURIComponent(n)); if (scroll && innerWidth < 960) $("door").scrollIntoView({ block: "start" });
}
$("uv").append(...VISITORS.map(([t, u], i) => el("button", { className: "k small", textContent: t, onclick: () => { const r = E.call({ user: u, caller: "shop" + i + cur[0].length + "-" + all.indexOf(cur) % 9, now: NOW }, "check", { rules: cur[2], place: cur[1] }); E.state.policy = {}; walk = { ok: r.ok, at: performance.now(), done: false }; $("ur").textContent = "Asking…"; setTimeout(() => { if (!walk) return; $("ur").textContent = `${r.ok ? "Yes" : "No"}. ${r.ok ? cur[3] : cur[4]}.`; thump(r.ok); }, still ? 0 : 900); } })));
document.querySelectorAll(".u").forEach((b) => { b.onclick = () => choose(b.dataset.u, true); }); $("uc").onclick = (e) => { $("ucode").hidden = false; copy(e.target, $("ucode").textContent); };
choose(decodeURIComponent(location.hash.slice(1)));
loop([[$("door"), (t) => {
  const [x, w, h] = fit($("door")), g = h * .82, dx = w * .62, dw = h * .36, k = walk ? (performance.now() - walk.at) / 1000 : 9, open = walk?.ok && k > .9 ? clamp((k - .9) * 3) * clamp((3.6 - k) * 2) : 0;
  x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(0, g); x.lineTo(w, g); x.stroke(); box(x, dx, g - h * .66, dw, h * .66, [dw / 2, dw / 2, 0, 0]); x.fillStyle = C.ink; x.fill(); x.save(); x.clip(); x.fillStyle = "#CDBEFF"; x.fillRect(dx, g - h * .66, dw, h * .66); x.fillStyle = C.g1; x.fillRect(dx, g - h * .66, dw * (1 - open), h * .66); for (let i = 0; i < 7; i++) if (open < .05) weave(x, dx + 6, g - h * (.58 - i * .08), dw - 12, h * .05, t * (i % 2 ? -1 : 1), dx, dx + dw); x.restore();
  text(x, cur[1], dx + dw / 2, g + h * .09, clamp(w / 34, 13, 18), { a: "center", w: 500, c: C.dim });
  const px = !walk ? w * .16 : k < .8 ? w * .1 + (dx - w * .1 - 40) * (k / .8) : walk.ok ? dx - 40 + (dw / 2 + 40) * clamp((k - 1.2) / .8) : dx - 40 - (w * .3) * clamp((k - 1.4) / 1.2), hide = walk?.ok ? 1 - clamp((k - 1.8) * 3) : 1, r = h * .062, bob = still ? 0 : Math.abs(Math.sin(t * 9)) * 5 * (k < 2.6 ? 1 : 0);
  x.globalAlpha = hide; x.fillStyle = C.ink; x.beginPath(); x.arc(px, g - r * 4.3 - bob, r, 0, TAU); x.fill(); box(x, px - r * 1.15, g - r * 3.1 - bob, r * 2.3, r * 3.1, [r * 1.1, r * 1.1, 4, 4]); x.fill(); x.globalAlpha = 1;
  if (walk && k > .85) seal(x, dx + dw * 1.34, g - h * .56, h * .13 * (still ? 1 : 1 + .5 * clamp(1.15 - k)), t * .5, walk.ok ? "YES" : "NO");
}]]);
