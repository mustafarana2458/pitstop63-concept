// Usage: node scripts/shots.mjs <desktop|mobile|reduced|fps> [url]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [mode = "desktop", url = "http://localhost:3063"] = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const mobile = mode === "mobile" || mode === "tablet", brief = ["laptop", "tablet", "reduced"].includes(mode);
const SIZE = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 657] }[mode] ?? [1440, 900];
const ctx = await browser.newContext({
  viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile, hasTouch: mobile, reducedMotion: mode === "reduced" ? "reduce" : "no-preference",
});
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errors.push(m.text().slice(0, 300)); });
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
const t0 = Date.now();
const snap = async (n) => { await page.screenshot({ path: `shots/${mode}-${n}.png` }); console.log(mode, n, Date.now() - t0, "ms"); };
await page.goto(url, { waitUntil: "domcontentloaded" });
if (mode === "fps") {
  console.log("gpu:", await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); return g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); }));
  await page.waitForFunction(() => !document.querySelector(".lamp"), null, { timeout: 12000 });
  console.log("intro finished", Date.now() - t0, "ms");
  for (const k of ["rest", "hero", "story", "tunnel", "tunnel fast", "back up"]) console.log(k, await page.evaluate((k) => new Promise((res) => {
    const h = innerHeight, [from, to, T] = { rest: [0, 0, 4000], hero: [0, 5, 5000], story: [5, 9, 5000], tunnel: [9, 13, 5000], "tunnel fast": [9, 13, 1300], "back up": [13, 0, 7000] }[k];
    const d = []; let p = performance.now(); const s = p;
    const f = (t) => { d.push(t - p); p = t; scrollTo(0, h * (from + (to - from) * Math.min(1, (t - s) / T))); if (t - s < T) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ fps: +(1000 * d.length / d.reduce((a, b) => a + b)).toFixed(1), p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1), max: +d.at(-1).toFixed(0), canvas: document.querySelector("canvas").width, tier: document.querySelector("[data-tier]").dataset.tier }); } };
    requestAnimationFrame(f);
  }), k));
} else {
  if (!brief) {
    await page.waitForFunction(() => document.querySelectorAll('.lamp[data-on="true"]').length >= 6); await snap("1-lights");
    await page.waitForFunction(() => document.querySelectorAll('.lamp[data-on="true"]').length === 0); await page.waitForTimeout(450); await snap("2-flag");
  }
  await page.waitForFunction(() => !document.querySelector(".lamp"), null, { timeout: 12000 });
  await page.waitForTimeout(1500); await snap("3-hero");
  // Stops the settle so a half-way frame can be captured
  const hold = (y) => page.evaluate((y) => { dispatchEvent(new Event("touchstart")); const h = document.querySelector("[data-stage]").clientHeight; scrollTo(0, y * h); }, y);
  for (const y of brief ? [1, 2.5, 5] : [0.5, 1, 1.5, 2, 3, 3.5, 4, 5]) { await hold(y); await page.waitForTimeout(1100); await snap(`5-at${y}`); }
}
console.log("console problems:", errors.length ? [...new Set(errors)] : "none");
await browser.close();
