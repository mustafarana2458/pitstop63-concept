// Frame rate second by second from page load. Usage: node scripts/pace.mjs [url]
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(process.argv[2] ?? "http://localhost:3063", { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => !document.querySelector(".lamp"), null, { timeout: 15000 });
console.log(await p.evaluate(() => new Promise((res) => {
  const out = []; let n = 0, s = performance.now(), worst = 0, q = s;
  const f = (t) => { n++; worst = Math.max(worst, t - q); q = t; if (t - s > 1000) { out.push(`${Math.round((n * 1000) / (t - s))}(t${document.querySelector("[data-tier]").dataset.tier},${Math.round(worst)}ms)`); n = worst = 0; s = t; } out.length < 14 ? requestAnimationFrame(f) : res(out.join(" ")); };
  requestAnimationFrame(f);
})));
await b.close();
