// Runs in the page's isolated world. Reads only what you paste, sends nothing, stores nothing.
(() => {
  const find = (t) => {
    const words = t.trim().split(/\s+/);
    if (/(^|[^0-9a-f])(0x)?[0-9a-f]{64}([^0-9a-f]|$)/i.test(t)) return ["This may be a private key", "Anyone who has it can take everything in the wallet. A transaction ID looks the same, so check."];
    if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/.test(w))) return ["This may be a recovery phrase", "Anyone who reads it can take everything in the wallet."];
    if (/0x[0-9a-f]{40}\b/i.test(t)) return ["This has a wallet address", "The chat can look up its whole history. If it only needs to know you're human, a pass can say yes."];
    return null;
  };
  let letThrough = "";
  document.addEventListener("paste", (e) => {
    const text = e.clipboardData?.getData("text/plain") || "", hit = find(text);
    if (!hit || text === letThrough) { letThrough = ""; return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const host = document.createElement("div"), root = host.attachShadow({ mode: "closed" }), d = document.createElement("dialog"), h = document.createElement("h2"), p = document.createElement("p"), no = document.createElement("button"), yes = document.createElement("button"), s = document.createElement("style");
    s.textContent = "dialog{border:0;border-radius:22px;padding:28px;max-width:400px;background:#EDF1EA;color:#14201B;font:500 17px/1.5 system-ui,sans-serif}dialog::backdrop{background:#14201Bb0}h2{margin:0 0 8px;font-size:24px;line-height:1.2}p{margin:0 0 20px}button{font:700 16px system-ui;min-height:48px;padding:0 20px;border-radius:13px;border:2px solid #14201B;background:none;color:#14201B;margin:0 8px 8px 0;cursor:pointer}button:first-of-type{background:#14201B;color:#F9FBF6}";
    [h.textContent, p.textContent] = hit; no.textContent = "Don't paste"; yes.textContent = "Allow the next paste";
    const close = () => { d.close(); host.remove(); e.target?.focus?.(); };
    no.onclick = close; yes.onclick = () => { letThrough = text; close(); }; d.oncancel = close;
    d.append(h, p, no, yes); root.append(s, d); document.documentElement.append(host); d.showModal();
  }, true);
})();
