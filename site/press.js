import { $, el } from "./ui.js"; import { fit, ease, clamp, TAU, still, loop } from "./art.js";
$("sw").append(...[["Moss", "#1F6B4C"], ["Violet", "#5A36E8"], ["Lilac", "#CDBEFF"], ["Ink", "#14201B"], ["Paper", "#EDF1EA"], ["Card", "#F9FBF6"]].map(([n, c]) => el("button", { style: `background:${c};color:${["#1F6B4C", "#5A36E8", "#14201B"].includes(c) ? "#F9FBF6" : "#14201B"}`, textContent: `${n} ${c}`, onclick: () => navigator.clipboard.writeText(c) })));
let at = performance.now(); $("again").onclick = () => { at = performance.now(); };
loop([[$("anim"), () => {
  const [x, w, h] = fit($("anim")), s = Math.min(w, h) / 100, k = still ? 9 : (performance.now() - at) / 1000; x.translate((w - 100 * s) / 2, (h - 100 * s) / 2); x.scale(s, s);
  const holo = x.createLinearGradient(0, 0, 100, 100); [[0, "#8FF2C6"], [.36, "#BFE3FF"], [.68, "#CDB4FF"], [1, "#FFC9B0"]].forEach((c) => holo.addColorStop(...c));
  x.fillStyle = holo; x.beginPath(); const g = 50 * ease(k / .5); for (let i = 0; i < 360; i += 3) { const a = i / 360 * TAU, c = Math.cos(a), q = Math.sin(a), p = 2 / 3; x.lineTo(50 + g * Math.sign(c) * Math.abs(c) ** p, 50 + g * Math.sign(q) * Math.abs(q) ** p); } x.fill(); x.translate(50, 50); x.scale(1.16, 1.16); x.translate(-47.8, -52.62);
  const L1 = 19.61, L = 38.93, d = L * ease((k - .35) / .6); if (d > 0) { x.strokeStyle = "#14201B"; x.lineWidth = 15.27; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(31.71, 36.65); const m = clamp(d / L1); x.lineTo(31.71 + 15.02 * m, 36.65 + 12.61 * m); if (d > L1) x.lineTo(46.73, 49.26 + d - L1); x.stroke(); }
  const b = clamp((k - .95) / .4); if (b > 0) { x.fillStyle = "#5A36E8"; x.beginPath(); x.arc(62.95, 37.02 - 14 * (1 - ease(b)), 8.56 * ease(b), 0, TAU); x.fill(); }
}]]);
