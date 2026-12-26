// Shared by every page: colours, ink light, sound, reading line, copy buttons.
import { fit, grad, readColors, clamp } from "./art.js";
export const $ = (i) => document.getElementById(i);
export const el = (tag, props = {}, ...kids) => { const { data, ...p } = props, n = Object.assign(document.createElement(tag), p); if (data) Object.assign(n.dataset, data); n.append(...kids.filter((k) => k != null && k !== false)); return n; };
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("hp:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("hp:" + k, JSON.stringify(v)); return true; } catch { return false; } } };
const root = document.documentElement;

export function setTheme(t) { root.dataset.theme = t; store.set("theme", t); readColors(); document.querySelectorAll("[data-theme-button]").forEach((b) => { b.textContent = t === "dark" ? "Day" : "Night"; b.ariaLabel = t === "dark" ? "Switch to day colours" : "Switch to night colours"; }); }
export function setLight(on) { root.classList.toggle("uv", on); document.querySelectorAll("[data-uv-button]").forEach((b) => b.setAttribute("aria-pressed", on)); }
setTheme(store.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "day"));
document.querySelectorAll("[data-theme-button]").forEach((b) => { b.onclick = () => setTheme(root.dataset.theme === "dark" ? "day" : "dark"); });
document.querySelectorAll("[data-uv-button]").forEach((b) => { b.onclick = () => setLight(!root.classList.contains("uv")); });
addEventListener("pointermove", (e) => { if (root.classList.contains("uv")) { root.style.setProperty("--mx", e.clientX + "px"); root.style.setProperty("--my", e.clientY + "px"); } }, { passive: true });

// A soft stamp sound, off until someone turns it on.
let audio;
export function thump(yes = true) {
  if (store.get("vibrate", true)) navigator.vibrate?.(yes ? 35 : [25, 60, 25]);
  if (!store.get("sound", false)) return;
  audio ??= new AudioContext(); const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain(); o.frequency.setValueAtTime(yes ? 150 : 95, t); o.frequency.exponentialRampToValueAtTime(45, t + .13); g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .17); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .18);
}

const prog = $("prog");
if (prog) { const draw = () => { const [x, w] = fit(prog), k = clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight)); x.strokeStyle = grad(x, 0, w); x.lineWidth = 1.6; for (const d of [0, Math.PI]) { x.beginPath(); for (let i = 0; i <= w * k; i += 3) x.lineTo(i, 2.5 + Math.sin(i / 9 + d) * 1.7); x.stroke(); } }; addEventListener("scroll", draw, { passive: true }); addEventListener("resize", draw); draw(); }
export const copy = (b, t) => navigator.clipboard.writeText(t).then(() => { const old = b.textContent; b.textContent = "Copied"; setTimeout(() => { b.textContent = old; }, 1500); }, () => { b.textContent = "Select and copy"; });
document.querySelectorAll("[data-copy]").forEach((b) => { b.onclick = () => copy(b, $(b.dataset.copy).textContent); });

const menu = $("menu"); if (menu) menu.onclick = () => { const open = menu.getAttribute("aria-expanded") !== "true"; menu.setAttribute("aria-expanded", open); $("links").classList.toggle("open", open); };
