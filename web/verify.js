import { $, el, thump } from "./ui.js";
import { fit, seal, rosette, loop, ease, still } from "./art.js";
import { verifyReceipt, signReceipt, newKeys } from "./lib/receipt.js";
import { Engine } from "./lib/engine.js";
let word = null, at = 0;
const LABEL = { verified_human: "Human", min_score: "Score high enough", has_pass: "Holds a ZeroBots pass", min_days_left: "Pass lasts long enough", min_age_days: "Not brand new", source: "Checked by the source asked for", wallet_year: "Wallet older than a year" };
async function check() {
  let raw = $("vt").value.trim(); const cut = raw.indexOf("verify.html#"); if (cut >= 0) raw = raw.slice(cut + 12); const [token, k] = raw.split("~"); at = performance.now(); $("vd").replaceChildren(); $("vn").textContent = "";
  if (!token) { word = null; $("vh").textContent = "Paste a receipt first"; return; }
  if (!k) { word = "?"; $("vh").textContent = "Can't tell"; $("vn").textContent = "This text has no key with it. Use the link or QR code from the pass, which carries one."; return; }
  try {
    const key = JSON.parse(atob(k)), r = await verifyReceipt(token, { kty: "EC", crv: "P-256", x: key.x, y: key.y }, $("vp").value.trim() ? { place: $("vp").value.trim() } : {});
    word = r.ok ? "YES" : "NO"; $("vh").textContent = r.ok ? "The answer was yes" : "The answer was no";
    $("vd").append(...Object.entries(r.answers).map(([a, v]) => el("li", {}, el("span", { textContent: LABEL[a] || a }), el("span", { className: "tag " + (v ? "" : "no"), textContent: v ? "yes" : "no" }))), el("li", {}, el("span", { textContent: "Made for" }), el("span", { textContent: r.place || "anyone" })), el("li", {}, el("span", { textContent: "Good for" }), el("span", { textContent: `${Math.max(0, Math.ceil((r.expires - Date.now() / 1000) / 60))} more min` })));
    $("vn").textContent = "This is a practice receipt. It was signed inside someone's browser, so it shows how checking works and proves nothing about a real person.";
  } catch (e) { word = "NO"; $("vh").textContent = "Don't accept this one"; $("vn").textContent = e.message.replace(/^bad_receipt: /, "").replace(/^\w+Error.*/, "The key that came with it can't be read."); }
  thump(word === "YES");
}
$("vf").onsubmit = (e) => { e.preventDefault(); check(); };
$("vs").onclick = async () => { const E = new Engine(), now = Math.floor(Date.now() / 1000), k = await newKeys(); E.state.config.issuer = "i"; E.call({ user: "u", caller: "i", now }, "issue", { human: true, score: 82, has_pass: true }); const r = E.call({ user: "u", caller: "a", now }, "check", { place: "shop.example", rules: { min_score: 70 } }); $("vt").value = `${await signReceipt(r.receipt, null, k.privateJwk)}~${btoa(JSON.stringify({ x: k.publicJwk.x, y: k.publicJwk.y }))}`; check(); };
if (location.hash.length > 20) { $("vt").value = location.hash.slice(1); check(); }
loop([[$("vc"), (t) => { const [x, w, h] = fit($("vc")); rosette(x, w / 2, h / 2, h * .46, t * .15, 8, 9, .72, .26); if (word) seal(x, w / 2, h / 2, h * .27 * (still ? 1 : 1.6 - .6 * ease((performance.now() - at) / 300)), t * .5, word); }]]);
