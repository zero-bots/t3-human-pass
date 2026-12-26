// Films today's run of the twenty attacks on the practice engine. Serve site/ on port 8391 first.
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), size = { width: 1280, height: 720 }, c = await b.newContext({ viewport: size, recordVideo: { dir: "clip", size } }), p = await c.newPage();
  await p.goto("http://localhost:8391/proof.html"); await p.locator("#arun").scrollIntoViewIfNeeded(); await p.click("#arun");
  await p.waitForFunction(() => /blocked/.test(document.getElementById("asum").textContent)); await p.waitForTimeout(1500);
  const said = await p.textContent("#asum"); console.log(said); await c.close(); await b.close(); if (!said.startsWith("20 of 20")) process.exit(1);
})();
