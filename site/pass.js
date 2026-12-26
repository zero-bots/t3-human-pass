{
const $ = (i) => document.getElementById(i), T = Math.PI * 2, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const INK = '#14201B', DIM = '#4C5B53', CARD = '#F9FBF6', G1 = '#2F7D5B', G2 = '#8B6CC9', NO = '#B53A28';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, mix = (a, b, k) => a + (b - a) * k;

// Size a canvas to its box. Draw code works in CSS pixels.
function fit(c) {
  const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, r.width, r.height);
  return [x, r.width, r.height];
}
const grad = (x, a, b) => { const g = x.createLinearGradient(a, 0, b, 0); g.addColorStop(0, G1); g.addColorStop(1, G2); return g; };
const text = (x, s, X, Y, z, o = {}) => { x.font = `${o.w || 700} ${z}px Bricolage, sans-serif`; x.fillStyle = o.c || INK; x.textAlign = o.a || 'left'; x.textBaseline = 'middle'; x.fillText(s, X, Y); };
const box = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };

// Woven band that covers a private field.
function weave(x, X, Y, w, h, ph, gx, gx2) {
  x.save(); box(x, X, Y, w, h, h / 2); x.clip(); x.fillStyle = '#DCE6DB'; x.fillRect(X, Y, w, h); x.strokeStyle = grad(x, gx, gx2); x.lineWidth = Math.max(1, h / 18);
  for (let k = 0; k < 3; k++) for (const s of [1, -1]) { x.beginPath(); for (let i = 0; i <= w + 3; i += 3) x.lineTo(X + i, Y + h / 2 + s * Math.sin(i / (h * 2.6) * T + k * Math.PI / 3 + ph) * h * .42); x.stroke(); }
  x.restore();
}
function rosette(x, X, Y, R, rot, q, n, inner, amp, lw = 1.2, draw = 1) {
  x.save(); x.translate(X, Y); x.strokeStyle = grad(x, -R, R); x.lineWidth = lw;
  for (let k = 0; k < n; k++) { const end = clamp(draw * 1.6 - k / n * .6) * 360; if (end <= 0) continue; x.beginPath(); for (let i = 0; i <= end; i += 1.5) { const a = i / 360 * T, r = R * (inner + amp * Math.cos(q * a + k * T / n + rot)); x.lineTo(Math.cos(a + rot * .2) * r, Math.sin(a + rot * .2) * r); } x.stroke(); }
  x.restore();
}
function seal(x, X, Y, R, turn, word, kind) {
  if (R <= 0) return;
  x.save(); x.translate(X, Y); x.beginPath(); for (let i = 0; i <= 360; i += 1) { const a = i / 360 * T, r = R * (1 + .035 * Math.cos(28 * a)); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath();
  if (kind === 'yes') { const g = x.createConicGradient(turn, 0, 0); ['#BFF3D2', '#C9D4FF', '#F3CBEF', '#FFE6B0', '#C6FF8A', '#A9EBE3', '#BFF3D2'].forEach((c, i) => g.addColorStop(i / 6, c)); x.fillStyle = g; } else x.fillStyle = '#F6DAD3';
  const c = kind === 'yes' ? INK : NO; x.fill(); x.strokeStyle = c; x.lineWidth = R / 26; x.stroke(); x.beginPath(); x.arc(0, 0, R * .84, 0, T); x.lineWidth = R / 50; x.stroke(); x.restore();
  text(x, word, X, Y + R * .04, R * .62, { a: 'center', c });
}

// Hero background: lines that draw themselves once.
const t0 = performance.now();
function background() {
  const [x, w, h] = fit($('bg')), k = still ? 1 : ease((performance.now() - t0) / 2600); x.strokeStyle = grad(x, 0, w); x.lineWidth = 1; x.globalAlpha = .26;
  for (let j = 0; j < 30; j++) { x.beginPath(); for (let i = 0; i <= w * k; i += 6) x.lineTo(i, h * .5 + Math.sin(i / w * T * 1.5 + j * .11) * h * .36 * Math.cos(j * .12) + Math.sin(i / w * T * 4 + j * .24) * 36 + (j - 15) * 10); x.stroke(); }
  return k < 1;
}

// Hero card with a magnifying glass. Under the glass there is only more pattern.
const glass = { x: .3, y: .62, tx: .3, ty: .62, own: false };
const MICRO = 'yes or no and nothing else ';
function paintCard(x, w, h, t) {
  const m = w * .05, cw = w - m * 2, ch = h - m * 2.2, X = m, Y = m, u = cw / 100;
  x.save(); x.shadowColor = 'rgba(20,32,27,.2)'; x.shadowBlur = 44; x.shadowOffsetY = 18; x.fillStyle = CARD; box(x, X, Y, cw, ch, u * 6); x.fill(); x.restore();
  x.strokeStyle = '#C9D5C9'; x.lineWidth = 1.5; box(x, X, Y, cw, ch, u * 6); x.stroke();
  rosette(x, X + u * 20, Y + u * 21, u * 14, t * .25, 8, 9, .62, .36);
  weave(x, X + u * 40, Y + u * 11, u * 52, u * 7, t * .8, X, X + cw); weave(x, X + u * 40, Y + u * 23, u * 36, u * 7, -t * .8, X, X + cw);
  ['Wallet', 'Score', 'Name'].forEach((s, i) => { const y = Y + u * (45 + i * 11.5); text(x, s, X + u * 7, y + u * 3.6, u * 5.6, { w: 500, c: DIM }); weave(x, X + u * 27, y, u * 32, u * 7, (i % 2 ? -1 : 1) * t * .8 + i, X, X + cw); });
  seal(x, X + u * 79, Y + u * 60, u * 14.5, t * .5 + glass.x * 3, 'YES', 'yes');
  return [X, Y, cw, ch, u];
}
function hero(t) {
  const [x, w, h] = fit($('card')); if (w < 10) return;
  if (!glass.own && !still) { glass.tx = .42 + .2 * Math.cos(t * .5); glass.ty = .66 + .13 * Math.sin(t * .8); }
  const f = still ? 1 : .14; glass.x = mix(glass.x, glass.tx, f); glass.y = mix(glass.y, glass.ty, f);
  paintCard(x, w, h, t);
  const gx = glass.x * w, gy = glass.y * h, R = w * .125, z = 2.3;
  x.save(); x.shadowColor = 'rgba(20,32,27,.35)'; x.shadowBlur = 26; x.shadowOffsetY = 10; x.fillStyle = INK; x.beginPath(); x.arc(gx, gy, R + 6, 0, T); x.fill(); x.restore();
  x.save(); x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = w * .032; x.beginPath(); x.moveTo(gx + (R + 8) * .72, gy + (R + 8) * .72); x.lineTo(gx + R * 1.62, gy + R * 1.62); x.stroke(); x.restore();
  x.save(); x.beginPath(); x.arc(gx, gy, R, 0, T); x.clip(); x.fillStyle = CARD; x.fillRect(gx - R, gy - R, R * 2, R * 2);
  x.translate(gx, gy); x.scale(z, z); x.translate(-gx, -gy); paintCard(x, w, h, t);
  x.restore();
  // micro print appears around the rim, as on banknotes
  x.save(); x.translate(gx, gy); x.rotate(t * .12); x.font = `500 ${R * .13}px Bricolage, sans-serif`; x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = .75;
  const s = MICRO.repeat(2); for (let i = 0; i < s.length; i++) { x.save(); x.rotate(i / s.length * T); x.fillText(s[i], 0, -R * .88); x.restore(); } x.restore();
}
const card = $('card');
const move = (e) => { const r = card.getBoundingClientRect(); glass.own = true; glass.tx = clamp((e.clientX - r.left) / r.width, .08, .92); glass.ty = clamp((e.clientY - r.top) / r.height, .08, .88); };
card.addEventListener('pointermove', move); card.addEventListener('pointerdown', move); card.addEventListener('pointerleave', () => { glass.own = false; });

// Sandbox: same rules as contract/src/logic.rs, on a sample person with score 82.
const DAY = 86400, sample = { human: true, score: 82, has_pass: true };
let s, stamp = 0, replaying = 0;
const fresh = () => ({ day: 0, issuer: false, agent: false, pass: null, last: null });
const live = () => s.pass && s.pass.until > s.day * DAY;
function add(who, what, res, kind, raw) {
  const li = document.createElement('li'), b = document.createElement('span'), n = document.createElement('b'), tag = document.createElement('span');
  n.textContent = who + ' '; b.append(n, what); tag.className = 'tag ' + (kind || ''); tag.textContent = res; li.append(b, tag);
  if (raw) { const c = document.createElement('code'); c.textContent = raw; li.append(c); }
  $('log').prepend(li);
}
const act = {
  gi() { s.issuer = !s.issuer; add('You', s.issuer ? 'allowed the issuer to issue and revoke' : 'removed the issuer', s.issuer ? 'allowed' : 'removed', s.issuer ? '' : 'no'); },
  ga() { s.agent = !s.agent; add('You', s.agent ? 'allowed the agent to ask' : 'removed the agent', s.agent ? 'allowed' : 'removed', s.agent ? '' : 'no'); },
  fg() { const had = !!s.pass; s.pass = null; s.last = null; add('You', 'deleted your pass', had ? 'deleted' : 'nothing there', '', `{"deleted":${had}}`); },
  is() { if (!s.issuer) return add('Issuer', 'tried to issue a pass', '403 refused', 'no', 'You have not allowed the issuer yet.'); s.pass = { ...sample, until: (s.day + 30) * DAY }; s.last = null; add('Issuer', 'issued a pass for 30 days', 'issued', '', '{"issued":true}'); },
  rv() { if (!s.issuer) return add('Issuer', 'tried to revoke', '403 refused', 'no', 'You have not allowed the issuer yet.'); s.pass = null; s.last = null; add('Issuer', 'revoked the pass', 'revoked', '', '{"revoked":true}'); },
  ck() {
    if (!s.agent) { s.last = '403'; stamp = performance.now(); return add('Agent', 'asked “human?”', '403 refused', 'no', 'You have not allowed this agent yet.'); }
    const min = +$('min').value, ok = live(), a = { verified_human: !!ok && s.pass.human, min_score: !!ok && s.pass.score >= min, has_pass: !!ok && s.pass.has_pass };
    s.last = a.verified_human ? 'YES' : 'NO'; stamp = performance.now(); add('Agent', `asked “human?”, score of at least ${min}`, s.last, a.verified_human ? 'yes' : 'no', JSON.stringify({ answers: a }));
  },
  ai() { add('Agent', 'tried to issue a pass', '403 refused', 'no', 'An agent can only be allowed to call check.'); },
  rw() { add('Agent', 'tried to read the wallet', 'nothing to read', 'no', 'The contract has no such function, and the pass holds no wallet.'); },
  tm() { s.day += 31; s.last = null; add('Time', 'moved on 31 days', `day ${s.day}`, '', s.pass && !live() ? 'The pass has expired.' : ''); },
  rs() { s = fresh(); $('log').textContent = ''; add('You', 'have no pass yet', 'day 0', '', 'Allow the issuer, then issue a pass.'); },
};
function sync() {
  const g = (k, on, a, b) => { const e = document.querySelector(`[data-a=${k}]`); e.classList.toggle('on', on); e.textContent = on ? b : a; };
  g('gi', s.issuer, 'Allow the issuer', 'Remove the issuer'); g('ga', s.agent, 'Allow the agent', 'Remove the agent');
}
const run = (k) => { act[k](); sync(); };
document.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { replaying++; run(b.dataset.a); }; });
$('play').onclick = async () => {
  const me = ++replaying; run('rs'); $('min').value = '70';
  for (const k of ['gi', 'ga', 'is', 'ck', 'ai', 'rv', 'ck']) { await new Promise((r) => setTimeout(r, 950)); if (me !== replaying) return; run(k); }
};
run('rs');
function mini(t) {
  const [x, w, h] = fit($('mini')), u = h / 100, on = live(), old = s.pass && !on;
  x.globalAlpha = on ? 1 : .32; rosette(x, u * 34, u * 46, u * 30, t * .25, 8, 9, .62, .36, 1.1); x.globalAlpha = 1;
  text(x, on ? 'Pass sealed' : old ? 'Pass expired' : 'No pass', u * 76, u * 24, u * 13);
  text(x, on ? `${Math.round(s.pass.until / DAY - s.day)} days left` : old ? 'Ask the issuer for a new one' : 'The agent would hear no', u * 76, u * 41, u * 8, { w: 500, c: DIM });
  if (on) { weave(x, u * 76, u * 54, Math.min(u * 66, w - u * 80), u * 9, t * .8, u * 70, w); weave(x, u * 76, u * 68, Math.min(u * 46, w - u * 80), u * 9, -t * .8, u * 70, w); }
  if (s.last) { const k = still ? 1 : ease((performance.now() - stamp) / 320), R = u * 21 * mix(1.7, 1, k); x.globalAlpha = k; seal(x, w - u * 26, u * 62, R, t * .5, s.last, s.last === 'YES' ? 'yes' : 'no'); x.globalAlpha = 1; }
}

// Scroll story: the pattern gains order step by step and ends as the answer.
const steps = [...document.querySelectorAll('ol.s li')];
const shapes = [[2, 5, .7, .2], [4, 8, .62, .3], [8, 12, .6, .36], [12, 14, .72, .24], [28, 8, .8, .12]];
let pos = 0;
function rose(t) {
  const mid = innerWidth > 960 ? innerHeight * .5 : innerHeight * .68; let p = 0;
  steps.forEach((li, i) => { const r = li.getBoundingClientRect(), c = r.top + (innerWidth > 960 ? r.height / 2 : 90); if (c < mid + r.height / 2) p = i + clamp((mid + r.height / 2 - c) / r.height); });
  const target = clamp(p - .5, 0, 4); pos = still ? Math.round(target) : mix(pos, target, .12);
  const cur = Math.round(pos); steps.forEach((li, i) => li.classList.toggle('cur', i === cur));
  const [x, w, h] = fit($('rose')), i = Math.min(3, Math.floor(pos)), k = pos - i, A = shapes[i], B = shapes[i + 1], R = Math.min(w, h) * .47, f = k < .5 ? A : B, amp = Math.abs(k - .5) * 2;
  rosette(x, w / 2, h / 2, R, t * .15 + pos, f[0], f[1], mix(A[2], B[2], k), f[3] * ease(amp * 1.4), 1.3);
  const c = R * .3; x.fillStyle = CARD; x.beginPath(); x.arc(w / 2, h / 2, c, 0, T); x.fill(); x.strokeStyle = INK; x.lineWidth = 2.5; x.stroke();
  if (pos > 3.5) seal(x, w / 2, h / 2, c * mix(1, 1.5, ease((pos - 3.5) * 2)), t * .5, 'YES', 'yes'); else text(x, String(cur + 1), w / 2, h / 2 + c * .06, c * .95, { a: 'center' });
}
function progress() {
  const [x, w] = fit($('prog')), k = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight); x.strokeStyle = grad(x, 0, w); x.lineWidth = 1.6;
  for (const d of [0, Math.PI]) { x.beginPath(); for (let i = 0; i <= w * k; i += 3) x.lineTo(i, 2.5 + Math.sin(i / 9 + d) * 1.7); x.stroke(); }
}

// Only draw what is on screen.
const seen = new Set(), io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id))), { rootMargin: '80px' });
['bg', 'card', 'mini', 'rose'].forEach((i) => io.observe($(i)));
let bgBusy = true; addEventListener('resize', () => { bgBusy = true; });
function frame(now) {
  const t = still ? 0 : now / 1000;
  if (bgBusy && seen.has('bg')) bgBusy = background();
  if (seen.has('card')) hero(t); if (seen.has('mini')) mini(t); if (seen.has('rose')) rose(t); progress();
  requestAnimationFrame(frame);
}
(document.fonts ? document.fonts.load('700 20px Bricolage').catch(() => {}) : Promise.resolve()).then(() => requestAnimationFrame(frame));

document.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => navigator.clipboard.writeText($(b.dataset.copy).textContent).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select and copy'; }); });
fetch('https://t3app.zerobots.network/api/stats').then((r) => r.json()).then((j) => {
  if (!Number.isInteger(j.passes)) return; $('users').textContent = j.passes;
  $('when').textContent = 'real users on Terminal 3, live from our sign-up server. Our own test accounts are never counted.';
}).catch(() => {});
}
