// Frame rate from the menu to the footer, on this PC's real GPU. Usage: node scripts/end-fps.mjs [url]
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:3063";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.setDefaultTimeout(20000);
await p.goto(url); await p.waitForFunction(() => !document.querySelector(".lamp")); await p.waitForTimeout(1500);
const run = (name, from, to, T) => p.evaluate(([name, from, to, T]) => new Promise((res) => {
  dispatchEvent(new Event("touchstart"));
  const top = (id) => document.getElementById(id).getBoundingClientRect().top + scrollY, y = (v) => v === "end" ? document.documentElement.scrollHeight - innerHeight : top(v[0]) + v[1] * innerHeight;
  const a = y(from), z = y(to), d = []; let q = performance.now(); const s = q;
  const f = (t) => { d.push(t - q); q = t; scrollTo(0, a + (z - a) * Math.min(1, (t - s) / T)); if (t - s < T) requestAnimationFrame(f); else { d.shift(); d.sort((m, n) => m - n); res([name.padEnd(22), (1000 * d.length / d.reduce((m, n) => m + n)).toFixed(1) + " fps", "p95 " + d[Math.floor(d.length * .95)].toFixed(0) + "ms", "worst " + d.at(-1).toFixed(0) + "ms", "car " + (document.querySelector("[data-garage-ready]")?.dataset.garageReady === "true" ? "visible" : "not yet") + ", tier " + document.querySelector("[data-garage-tier]")?.dataset.garageTier].join("  ")); } };
  requestAnimationFrame(f);
}), [name, from, to, T]).then((x) => console.log(x));
await run("menu, car loading", ["garage", -2.6], ["garage", -0.2], 5000);
await run("garage, lights on", ["garage", -0.2], ["garage", 2.1], 6000);
await run("garage, still", ["garage", 1.8], ["garage", 1.8], 4000);
await run("garage, fast", ["garage", 2.1], ["garage", 0], 1200);
await run("visit and footer", ["visit", -0.6], "end", 4000);
await run("back up", "end", ["garage", -1], 3000);
await b.close();
