// Real graphics time per frame in the garage, at the owner's screen scaling: each frame is forced to finish and timed. Usage: node scripts/cost.mjs <label> [url]
import { chromium } from "playwright-core";
const [list = "", url = "http://localhost:3063"] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const q of list.split(",")) {
  const p = await b.newPage({ viewport: { width: 1536, height: 826 }, deviceScaleFactor: 2.5 }); p.setDefaultTimeout(20000);
  await p.goto(`${url}/?${q}`); await p.getByText("Skip intro").click().catch(() => {}); await p.waitForFunction(() => !document.querySelector(".lamp"));
  const at = (k) => p.evaluate((k) => { dispatchEvent(new Event("touchstart")); scrollTo(0, document.getElementById("garage").getBoundingClientRect().top + scrollY + k * innerHeight); }, k);
  await at(-0.9); await p.waitForSelector('[data-garage-ready="true"]'); if (q.includes("free")) await p.evaluate(() => { const c = document.querySelector("[data-tier] canvas"); c.width = c.height = 4; }); await at(1.9); await p.waitForTimeout(1200);
  console.log((q || "as built").padEnd(30), await p.evaluate(() => new Promise((r) => { const d = [], c = document.querySelector("[data-garage-tier] canvas"), gl = c.getContext("webgl2"), px = new Uint8Array(4); let s; const f = (t) => { s ??= t; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); d.push(performance.now() - t); if (t - s > 2500) { d.sort((a, b) => a - b); r(`median ${d[d.length >> 1].toFixed(1)}ms, p90 ${d[Math.floor(d.length * 0.9)].toFixed(1)}ms, ${c.width}x${c.height}`); } else requestAnimationFrame(f); }; requestAnimationFrame(f); }))); await p.close();
}
await b.close();
