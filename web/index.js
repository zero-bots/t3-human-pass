import { TAU, still, clamp, ease, mix, C, fit, grad, text, box, weave, rosette, seal, loop } from './art.js';
import { $, el, thump } from './ui.js';
import { Engine, DAY } from './lib/engine.js';

// Hero background: lines that draw themselves once.
const t0 = performance.now();
function background() {
  const [x, w, h] = fit($('bg')), k = still ? 1 : ease((performance.now() - t0) / 2600); x.strokeStyle = grad(x, 0, w); x.lineWidth = 1; x.globalAlpha = .26;
  for (let j = 0; j < 30; j++) { x.beginPath(); for (let i = 0; i <= w * k; i += 6) x.lineTo(i, h * .5 + Math.sin(i / w * TAU * 1.5 + j * .11) * h * .36 * Math.cos(j * .12) + Math.sin(i / w * TAU * 4 + j * .24) * 36 + (j - 15) * 10); x.stroke(); }
  return k < 1;
}

// Hero card with a magnifying glass. Under the glass there is only more pattern.
const glass = { x: .3, y: .62, tx: .3, ty: .62, own: false };
const MICRO = 'yes or no and nothing else ';
function paintCard(x, w, h, t) {
  const m = w * .05, cw = w - m * 2, ch = h - m * 2.2, X = m, Y = m, u = cw / 100;
  x.save(); x.shadowColor = 'rgba(20,32,27,.2)'; x.shadowBlur = 44; x.shadowOffsetY = 18; x.fillStyle = C.card; box(x, X, Y, cw, ch, u * 6); x.fill(); x.restore();
  x.strokeStyle = C.line; x.lineWidth = 1.5; box(x, X, Y, cw, ch, u * 6); x.stroke();
  rosette(x, X + u * 20, Y + u * 21, u * 14, t * .25, 8, 9, .62, .36);
  weave(x, X + u * 40, Y + u * 11, u * 52, u * 7, t * .8, X, X + cw); weave(x, X + u * 40, Y + u * 23, u * 36, u * 7, -t * .8, X, X + cw);
  ['Wallet', 'Score', 'Name'].forEach((s, i) => { const y = Y + u * (45 + i * 11.5); text(x, s, X + u * 7, y + u * 3.6, u * 5.6, { w: 500, c: C.dim }); weave(x, X + u * 27, y, u * 32, u * 7, (i % 2 ? -1 : 1) * t * .8 + i, X, X + cw); });
  seal(x, X + u * 79, Y + u * 60, u * 14.5, t * .5 + glass.x * 3, 'YES');
  return [X, Y, cw, ch, u];
}
function hero(t) {
  const [x, w, h] = fit($('card')); if (w < 10) return;
  if (!glass.own && !still) { glass.tx = .42 + .2 * Math.cos(t * .5); glass.ty = .66 + .13 * Math.sin(t * .8); }
  const f = still ? 1 : .14; glass.x = mix(glass.x, glass.tx, f); glass.y = mix(glass.y, glass.ty, f);
  paintCard(x, w, h, t);
  const gx = glass.x * w, gy = glass.y * h, R = w * .125, z = 2.3;
  x.save(); x.shadowColor = 'rgba(20,32,27,.35)'; x.shadowBlur = 26; x.shadowOffsetY = 10; x.fillStyle = C.ink; x.beginPath(); x.arc(gx, gy, R + 6, 0, TAU); x.fill(); x.restore();
  x.save(); x.lineCap = 'round'; x.strokeStyle = C.ink; x.lineWidth = w * .032; x.beginPath(); x.moveTo(gx + (R + 8) * .72, gy + (R + 8) * .72); x.lineTo(gx + R * 1.62, gy + R * 1.62); x.stroke(); x.restore();
  x.save(); x.beginPath(); x.arc(gx, gy, R, 0, TAU); x.clip(); x.fillStyle = C.card; x.fillRect(gx - R, gy - R, R * 2, R * 2);
  x.translate(gx, gy); x.scale(z, z); x.translate(-gx, -gy); paintCard(x, w, h, t);
  x.restore();
  // micro print appears around the rim, as on banknotes
  x.save(); x.translate(gx, gy); x.rotate(t * .12); x.font = `500 ${R * .13}px Bricolage, sans-serif`; x.fillStyle = C.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = .75;
  const s = MICRO.repeat(2); for (let i = 0; i < s.length; i++) { x.save(); x.rotate(i / s.length * TAU); x.fillText(s[i], 0, -R * .88); x.restore(); } x.restore();
}
const card = $('card');
const move = (e) => { const r = card.getBoundingClientRect(); glass.own = true; glass.tx = clamp((e.clientX - r.left) / r.width, .08, .92); glass.ty = clamp((e.clientY - r.top) / r.height, .08, .88); };
card.addEventListener('pointermove', move); card.addEventListener('pointerdown', move); card.addEventListener('pointerleave', () => { glass.own = false; });


// Sandbox: the practice engine, with a sample person. T3N itself checks the permissions, so that part is modelled here.
const START = 1800000000, sample = { human: true, score: 82, has_pass: true };
let s, stamp = 0, replaying = 0, engine;
const fresh = () => { engine = new Engine(); engine.state.config.issuer = 'issuer'; return { day: 0, issuer: false, agent: false, last: null, get pass() { return engine.state.pass.you ? { until: engine.state.pass.you.expires_at - START } : null; } }; };
const call = (caller, fn, input) => engine.call({ user: 'you', caller, now: START + s.day * DAY }, fn, input);
const live = () => s.pass && s.pass.until > s.day * DAY;
function add(who, what, res, kind, raw) { $('log').prepend(el('li', {}, el('span', {}, el('b', { textContent: who + ' ' }), what), el('span', { className: 'tag ' + (kind || ''), textContent: res }), raw && el('code', { textContent: raw }))); }
const act = {
  gi() { s.issuer = !s.issuer; add('You', s.issuer ? 'allowed the issuer to issue and revoke' : 'removed the issuer', s.issuer ? 'allowed' : 'removed', s.issuer ? '' : 'no'); },
  ga() { s.agent = !s.agent; add('You', s.agent ? 'allowed the agent to ask' : 'removed the agent', s.agent ? 'allowed' : 'removed', s.agent ? '' : 'no'); },
  fg() { const r = call('you', 'forget'); s.last = null; add('You', 'deleted your pass', r.deleted ? 'deleted' : 'nothing there', '', JSON.stringify({ deleted: r.deleted })); },
  is() { if (!s.issuer) return add('Issuer', 'tried to issue a pass', '403 refused', 'no', 'You have not allowed the issuer yet.'); const r = call('issuer', 'issue', sample); s.last = null; add('Issuer', 'issued a pass for 30 days', 'issued', '', JSON.stringify({ issued: r.issued })); },
  rv() { if (!s.issuer) return add('Issuer', 'tried to revoke', '403 refused', 'no', 'You have not allowed the issuer yet.'); const r = call('issuer', 'revoke'); s.last = null; add('Issuer', 'revoked the pass', 'revoked', '', JSON.stringify({ revoked: r.revoked })); },
  ck() {
    stamp = performance.now(); if (!s.agent) { s.last = '403'; thump(false); return add('Agent', 'asked “human?”', '403 refused', 'no', 'You have not allowed this agent yet.'); }
    const min = +$('min').value, r = call('agent', 'check', { rules: { min_score: min, has_pass: true } }), yes = r.answers.verified_human;
    s.last = yes ? 'YES' : 'NO'; thump(yes); add('Agent', `asked “human?”, score of at least ${min}`, r.refused ? 'refused' : s.last, yes ? 'yes' : 'no', r.refused === 'score_probing' ? 'Two score levels in one day would let it guess your score.' : r.refused ? `Refused: ${r.refused.replaceAll('_', ' ')}.` : JSON.stringify({ answers: r.answers }));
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
  text(x, on ? `${Math.round(s.pass.until / DAY - s.day)} days left` : old ? 'Ask the issuer for a new one' : 'The agent would hear no', u * 76, u * 41, u * 8, { w: 500, c: C.dim });
  if (on) { weave(x, u * 76, u * 54, Math.min(u * 66, w - u * 80), u * 9, t * .8, u * 70, w); weave(x, u * 76, u * 68, Math.min(u * 46, w - u * 80), u * 9, -t * .8, u * 70, w); }
  if (s.last) { const k = still ? 1 : ease((performance.now() - stamp) / 320), R = u * 21 * mix(1.7, 1, k); x.globalAlpha = k; seal(x, w - u * 26, u * 62, R, t * .5, s.last); x.globalAlpha = 1; }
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
  const c = R * .3; x.fillStyle = C.card; x.beginPath(); x.arc(w / 2, h / 2, c, 0, TAU); x.fill(); x.strokeStyle = C.ink; x.lineWidth = 2.5; x.stroke();
  if (pos > 3.5) seal(x, w / 2, h / 2, c * mix(1, 1.5, ease((pos - 3.5) * 2)), t * .5, 'YES'); else text(x, String(cur + 1), w / 2, h / 2 + c * .06, c * .95, { a: 'center' });
}

// Before and after, split by a line you can drag.
const rows = [['Wallet', '0x3f…a91c'], ['Score', '82 of 100'], ['Balance', '4.18 BNB'], ['Last buy', 'running shoes'], ['Active since', 'March 2023']];
function compare(t) {
  const [x, w, h] = fit($('cmpc')), cut = w * $('cmpr').value / 100, u = Math.min(w / 100, h / 52), gap = h / (rows.length + 1);
  const side = (from, to, open) => {
    x.save(); x.beginPath(); x.rect(from, 0, to - from, h); x.clip(); x.fillStyle = C.card; x.fillRect(from, 0, to - from, h);
    rows.forEach(([a, b], i) => { const y = gap * (i + 1); text(x, a, w * .06, y, u * 3.6, { w: 500, c: C.dim }); if (open) text(x, b, w * .3, y, u * 4.4); else weave(x, w * .3, y - u * 2.7, w * .28, u * 5.4, (i % 2 ? -1 : 1) * t * .8 + i, 0, w); });
    if (!open) seal(x, w * .79, h / 2, Math.min(h * .27, w * .14), t * .5, 'YES'); else { rosette(x, w * .79, h / 2, Math.min(h * .3, w * .15), 0, 8, 9, .62, .36); text(x, 'copied', w * .79, h / 2, u * 4, { a: 'center', c: C.no }); }
    x.restore();
  };
  side(0, cut, true); side(cut, w, false); x.fillStyle = C.ink; x.fillRect(cut - 1.5, 0, 3, h); x.beginPath(); x.arc(cut, h / 2, 21, 0, TAU); x.fill(); text(x, '‹ ›', cut, h / 2 - 1, 20, { a: 'center', c: C.card });
}

const EYES = {
  You: [['Your pass and score', 1], ['Every agent you allowed', 1], ['Every question they asked', 1]],
  'An agent you allowed': [['Yes or no to what it asked', 1], ['A code that only works at one shop', 1], ['Your wallet, score or name', 0], ['Why the answer was no', 0]],
  'ZeroBots, the issuer': [['Your wallet, while you sign up', 1], ['Your score, when the pass is written', 1], ['That you signed up, as a scrambled code', 1], ['Which agents you allow', 0]],
  'Any stranger': [['How many passes exist', 1], ['The account IDs of passes and their dates', 1], ['Which wallet belongs to an ID', 0], ['Anything an agent heard', 0]],
};
const show = (k) => { [...$('eyes').children].forEach((b) => b.classList.toggle('on', b.textContent === k)); $('eye').replaceChildren(...EYES[k].map(([t, on]) => el('li', {}, el('span', { textContent: t }), el('span', { className: 'tag ' + (on ? '' : 'no'), textContent: on ? 'can see' : 'can’t see' })))); };
for (const k of Object.keys(EYES)) $('eyes').append(el('button', { className: 'k', textContent: k, onclick: () => show(k) })); show('An agent you allowed');

$('fq').oninput = () => { const q = $('fq').value.trim().toLowerCase(); let n = 0; for (const d of $('faq').querySelectorAll('details')) { d.hidden = !d.textContent.toLowerCase().includes(q); n += !d.hidden; } $('nofaq').hidden = n > 0; };
addEventListener('resize', background); new MutationObserver(() => background()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
let bgBusy = true; loop([[$('bg'), () => { if (bgBusy) bgBusy = background(); }], [$('card'), hero], [$('mini'), mini], [$('rose'), rose], [$('cmpc'), compare]]);

fetch('https://t3app.zerobots.network/api/stats').then((r) => r.json()).then((j) => { if (!Number.isInteger(j.passes)) return; $('users').textContent = j.passes; $('when').textContent = `real users on Terminal 3, read from our sign-up server at ${new Date(j.updated || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Our own test accounts are never counted.`; }).catch(() => {});
