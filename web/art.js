// Security-print drawing used on every page: woven bands, rosettes, seals and the pass card itself.
export const TAU = Math.PI * 2, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, mix = (a, b, k) => a + (b - a) * k;
export const C = {};
export function readColors() { const s = getComputedStyle(document.documentElement); for (const [k, v] of Object.entries({ ink: "--ink", dim: "--dim", card: "--card", line: "--line", g1: "--g1", g2: "--g2", no: "--no", band: "--weave" })) C[k] = s.getPropertyValue(v).trim(); }
readColors();

// Sizes a canvas to its box. Drawing code works in CSS pixels.
export function fit(c) {
  const r = c.getBoundingClientRect(), W = c.offsetWidth || r.width, H = c.offsetHeight || r.height, d = Math.min(devicePixelRatio || 1, 2), w = Math.round(W * d), h = Math.round(H * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); return [x, W, H];
}
export const grad = (x, a, b) => { const g = x.createLinearGradient(a, 0, b, 0); g.addColorStop(0, C.g1); g.addColorStop(1, C.g2); return g; };
export const text = (x, s, X, Y, z, o = {}) => { x.font = `${o.w || 700} ${z}px Bricolage, sans-serif`; x.fillStyle = o.c || C.ink; x.textAlign = o.a || "left"; x.textBaseline = "middle"; x.fillText(s, X, Y); };
export const box = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };

// Covers a private field.
export function weave(x, X, Y, w, h, ph, gx, gx2) {
  x.save(); box(x, X, Y, w, h, h / 2); x.clip(); x.fillStyle = C.band; x.fillRect(X, Y, w, h); x.strokeStyle = grad(x, gx, gx2); x.lineWidth = Math.max(1, h / 18);
  for (let k = 0; k < 3; k++) for (const s of [1, -1]) { x.beginPath(); for (let i = 0; i <= w + 3; i += 3) x.lineTo(X + i, Y + h / 2 + s * Math.sin(i / (h * 2.6) * TAU + k * Math.PI / 3 + ph) * h * .42); x.stroke(); }
  x.restore();
}
export function rosette(x, X, Y, R, rot, q, n, inner, amp, lw = 1.2, draw = 1) {
  x.save(); x.translate(X, Y); x.strokeStyle = grad(x, -R, R); x.lineWidth = lw;
  for (let k = 0; k < n; k++) { const end = clamp(draw * 1.6 - k / n * .6) * 360; if (end <= 0) continue; x.beginPath(); for (let i = 0; i <= end; i += 1.5) { const a = i / 360 * TAU, r = R * (inner + amp * Math.cos(q * a + k * TAU / n + rot)); x.lineTo(Math.cos(a + rot * .2) * r, Math.sin(a + rot * .2) * r); } x.stroke(); }
  x.restore();
}
const FOIL = ["#BFF3D2", "#C9D4FF", "#F3CBEF", "#FFE6B0", "#C6FF8A", "#A9EBE3", "#BFF3D2"];
export function seal(x, X, Y, R, turn, word) {
  if (R <= 0) return; const yes = word === "YES", c = yes ? "#14201B" : "#B53A28";
  x.save(); x.translate(X, Y); x.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, r = R * (1 + .035 * Math.cos(28 * a)); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath();
  if (yes) { const g = x.createConicGradient(turn, 0, 0); FOIL.forEach((f, i) => g.addColorStop(i / 6, f)); x.fillStyle = g; } else x.fillStyle = "#F6DAD3";
  x.fill(); x.strokeStyle = c; x.lineWidth = R / 26; x.stroke(); x.beginPath(); x.arc(0, 0, R * .84, 0, TAU); x.lineWidth = R / 50; x.stroke(); x.restore();
  text(x, word, X, Y + R * .04, R * (word.length > 3 ? .4 : .62), { a: "center", c });
}
// A pattern nobody else has: every number comes from the card's own code.
export function pattern(hash) { const n = (i, m) => parseInt(hash.slice(i * 2, i * 2 + 2), 16) % m; return { q: 5 + n(0, 14), n: 7 + n(1, 7), inner: .5 + n(2, 20) / 100, amp: .2 + n(3, 18) / 100, turn: n(4, 63) / 10 }; }
export function micro(x, s, X, Y, w, z) { x.save(); x.beginPath(); x.rect(X, Y - z, w, z * 2); x.clip(); text(x, s.repeat(60), X, Y, z, { w: 500, c: C.dim }); x.restore(); }

// Runs each drawing only while its canvas is on screen.
export function loop(list) {
  const seen = new Set(), io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))), { rootMargin: "60px" });
  const jobs = list.filter(([c]) => c); jobs.forEach(([c]) => io.observe(c));
  let last = 0; const frame = (now) => { if (!still || now - last > 200) { last = now; for (const [c, f] of jobs) if (seen.has(c)) f(still ? 0 : now / 1000, c); } requestAnimationFrame(frame); };
  (document.fonts ? document.fonts.load("700 20px Bricolage").catch(() => {}) : Promise.resolve()).then(() => requestAnimationFrame(frame));
}
