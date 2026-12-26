// Keeps the practice pass usable offline. The network always wins when there is one.
const NAME = "yesper-1", FILES = ["wallet.html", "base.css", "art.js", "ui.js", "wallet.js", "qrcode.js", "lib/engine.js", "lib/sha256.js", "lib/people.js", "lib/receipt.js", "lib/errors.js", "assets/yesper-icon.svg", "fonts/bricolage-grotesque-latin-500-normal.woff2", "fonts/bricolage-grotesque-latin-700-normal.woff2"];
addEventListener("install", (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => skipWaiting())); });
addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== NAME).map((x) => caches.delete(x)))).then(() => clients.claim())); });
addEventListener("fetch", (e) => { if (e.request.method === "GET" && new URL(e.request.url).origin === location.origin) e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error()))); });
