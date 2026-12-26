// Builds site/ from web/. The name and logo live here only, so a rename is one edit.
import { readFileSync as read, writeFileSync as write, readdirSync, cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { ERRORS } from "../packages/js/src/errors.js";
import { chapters, renderDocs, llms } from "./docs.mjs";
import { renderUses } from "./uses.mjs";

export const NAME = "Yesper", SITE = "https://yesper.gmcrypto.work", LOGO = "assets/yesper-icon.svg";
const root = new URL("../", import.meta.url), at = (p) => new URL(p, root), out = (p) => at("site/" + p);
const PAGES = {
  index: [`${NAME} on Terminal 3`, "AI agents can ask if you're human. They learn yes or no, never your wallet, score or name."],
  wallet: ["My pass", "Try the pass from the owner's side: make one, answer requests, set limits, stop an agent. Practice data only."],
  try: ["Try to break it", "Play the agent and try to get the wallet out. Then check an agent before you trust it."],
  uses: ["Where it helps", "Working examples for shops, groups and payments. Each one runs on this page."],
  docs: ["Docs", "Ask your first question in five minutes. Every example runs on the page."],
  proof: ["Proof and status", "What works, what waits, what isn't built, and how to check each claim."],
  verify: ["Check a receipt", "Paste a receipt to see if it is real, still valid and made for you."],
  press: ["Press and brand", "Logos, colours, pictures and short descriptions."],
  404: ["No pass here", "This page doesn't exist."],
};
const NAV = [["wallet", "My pass"], ["try", "Try it"], ["uses", "Uses"], ["docs", "Docs"], ["proof", "Proof"]];

const page = (id, body, base = "") => {
  const [title, desc] = PAGES[id], full = id === "index" ? title : `${title} · ${NAME}`, share = existsSync(out(`assets/share-${id}.jpg`)) ? `share-${id}.jpg` : "share-1.png", script = existsSync(at(`web/${id}.js`)) ? `<script type="module" src="${base}${id}.js"></script>` : "";
  const scripts = id === "docs" ? "script-src 'self' blob:; " : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${full}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; ${scripts}style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://t3app.zerobots.network https://api.github.com; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="description" content="${desc}">
${id === "404" ? "" : `<link rel="canonical" href="${SITE}/${id === "index" ? "" : id + ".html"}">
`}<meta property="og:title" content="${full}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${SITE}/assets/${share}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#EDF1EA">
<link rel="icon" href="${base}${LOGO}" type="image/svg+xml">
<link rel="manifest" href="${base}manifest.webmanifest">
<link rel="apple-touch-icon" href="${base}assets/icon-192.png">
<link rel="preload" href="${base}fonts/bricolage-grotesque-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}base.css">
</head>
<body class="p-${id}">
<a class="skip" href="#main">Skip to content</a>
<nav aria-label="Main"><div class="in"><a class="brand" href="${base || "./"}"><img src="${base}${LOGO}" alt="">${NAME}</a><button id="menu" class="mini" aria-expanded="false" aria-controls="links">Menu</button><div id="links">${NAV.map(([p, t]) => `<a href="${base}${p}.html"${p === id ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<a href="https://x.com/zero_bots">X</a><a href="https://t.me/zerobots_chat">Telegram</a><button class="mini" data-uv-button aria-pressed="false">UV light</button><button class="mini" data-theme-button>Night</button></div></div><canvas id="prog" aria-hidden="true"></canvas></nav>
<main id="main">
${body.replaceAll("{{NAME}}", NAME).replaceAll("{{BASE}}", base)}
</main>
<footer><div class="in foot"><div><a class="brand" href="${base || "./"}"><img src="${base}${LOGO}" alt="">${NAME}</a><p>A ZeroBots project on Terminal 3. The contract is adapted from Terminal-3/agent-vault-starter (Apache-2.0).</p></div>
<div>${NAV.map(([p, t]) => `<a href="${base}${p}.html">${t}</a>`).join("")}</div>
<div><a href="${base}verify.html">Check a receipt</a><a href="${base}press.html">Press and brand</a><a href="https://t3app.zerobots.network">Sign-up page</a><a href="https://github.com/zero-bots/t3-human-pass">GitHub</a></div>
<div><a href="https://x.com/zero_bots">X</a><a href="https://t.me/zerobots_chat">Telegram</a><a href="https://zerobots.network">ZeroBots</a><a href="mailto:contact@zerobots.network">contact@zerobots.network</a></div></div></footer>
<div class="ink" aria-hidden="true"><i>yes or no and nothing else</i></div>
<script type="module" src="${base}ui.js"></script>
${script}
</body>
</html>
`;
};

rmSync(out("lib"), { recursive: true, force: true }); mkdirSync(out("lib"), { recursive: true });
for (const f of ["engine", "sha256", "errors", "receipt", "people", "issuers", "gateway", "index"]) cpSync(at(`packages/js/src/${f}.js`), out(`lib/${f}.js`));
for (const f of readdirSync(at("web"))) if (/\.(js|css)$/.test(f)) cpSync(at("web/" + f), out(f));
const made = { docs: renderDocs(ERRORS), uses: renderUses() };
for (const id of Object.keys(PAGES)) write(out(id + ".html"), page(id, (existsSync(at(`web/pages/${id}.html`)) ? read(at(`web/pages/${id}.html`), "utf8") : "") + (made[id] || ""), id === "404" ? "/" : ""));
write(out("llms.txt"), llms(NAME, SITE, ERRORS));
write(out("manifest.webmanifest"), JSON.stringify({ name: NAME, short_name: NAME, start_url: "wallet.html", display: "standalone", background_color: "#EDF1EA", theme_color: "#EDF1EA", icons: [192, 512].map((s) => ({ src: `assets/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any maskable" })) }));
write(out("sitemap.txt"), Object.keys(PAGES).filter((p) => p !== "404").map((p) => `${SITE}/${p === "index" ? "" : p + ".html"}`).join("\n") + "\n");
console.log(`Built ${Object.keys(PAGES).length} pages, ${chapters.length} docs chapters.`);
