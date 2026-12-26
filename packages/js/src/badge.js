// <human-pass place="shop.example" receipt-url="/human"></human-pass>
// A button for any page. It hands the visitor's receipt to your server, which checks it with the gate.
// Without a wallet page that can answer, it runs in practice mode and says so.
const css = `:host{display:inline-block;font:600 16px/1.2 system-ui,sans-serif}button{all:unset;box-sizing:border-box;display:flex;gap:12px;align-items:center;min-height:52px;padding:0 18px;border:2px solid #14201B;border-radius:13px;background:#F9FBF6;color:#14201B;cursor:pointer}button:focus-visible{outline:3px solid #2F7D5B;outline-offset:3px}i{width:24px;height:24px;border-radius:50%;border:2px solid currentColor;box-sizing:border-box}button[data-s=yes] i{background:#BFF3D2}button[data-s=no] i{background:#F6DAD3}small{display:block;font-weight:500;font-size:13px;opacity:.75;margin-top:3px}`;
const Base = globalThis.HTMLElement || class {};

export class HumanPassBadge extends Base {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" }), style = document.createElement("style"), b = document.createElement("button"), dot = document.createElement("i"), text = document.createElement("span"), note = document.createElement("small");
    style.textContent = css; dot.ariaHidden = "true"; b.setAttribute("aria-live", "polite"); const say = (t, n) => { text.textContent = t; note.textContent = n; text.append(note); };
    say(this.getAttribute("label") || "Prove you're human", "Shows yes or no, nothing else"); b.append(dot, text); root.append(style, b);
    b.onclick = async () => {
      b.dataset.s = ""; say("Asking…", "");
      try {
        const r = await (this.ask || practice)(this.getAttribute("place") || location.host);
        b.dataset.s = r.ok ? "yes" : "no"; say(r.ok ? "Yes, a human" : "No pass found", r.practice ? "Practice answer, not a real person" : "Checked just now");
        this.dispatchEvent(new CustomEvent("human-pass", { detail: r, bubbles: true }));
      } catch { b.dataset.s = "no"; say("Couldn't ask", "Try again"); }
    };
  }
}
async function practice(place) { const { connect } = await import("./index.js"), r = await (await connect({ sandbox: true })).ask("ada", { place }); return { ...r, practice: true }; }
if (globalThis.customElements && !customElements.get("human-pass")) customElements.define("human-pass", HumanPassBadge);
