// The garage exactly as on the owner's laptop: 3840x2400 at 250%, so a 1536x826 page at 2.5x. Usage: node scripts/real.mjs <label> [url] [noshots]
import { chromium } from "playwright-core";
const [label = "after", url = "http://localhost:3063", noshots] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1536, height: 826 }, deviceScaleFactor: 2.5 }), errors = []; p.setDefaultTimeout(25000);
p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 900)));
await p.goto(url); await p.waitForFunction(() => !document.querySelector(".lamp")); await p.waitForTimeout(800);
const run = (name, from, to, T) => p.evaluate(([name, from, to, T]) => new Promise((res) => {
  dispatchEvent(new Event("touchstart"));
  const top = document.getElementById("garage").getBoundingClientRect().top + scrollY, d = [], s = performance.now(); let q = s;
  const f = (t) => { d.push(t - q); q = t; scrollTo(0, top + (from + (to - from) * Math.min(1, (t - s) / T)) * innerHeight); if (t - s < T) requestAnimationFrame(f); else { d.shift(); d.sort((m, n) => m - n); const g = document.querySelector("[data-garage-tier]"), c = g?.querySelector("canvas"); res(`${name.padEnd(18)} ${(1000 * d.length / d.reduce((m, n) => m + n)).toFixed(1)} fps  p95 ${d[Math.floor(d.length * .95)].toFixed(0)}ms  worst ${d.at(-1).toFixed(0)}ms  canvas ${c?.width}x${c?.height}  tier ${g?.dataset.garageTier}  car ${g?.dataset.garageReady}`); } };
  requestAnimationFrame(f);
}), [name, from, to, T]).then((x) => console.log(x));
const snap = async (n) => { if (!noshots) await p.screenshot({ path: `shots/polish/${label}-${n}.png` }); };
await run("arriving", -1.6, 0, 4000); await run("lights coming on", 0, 1.4, 5000); await p.waitForTimeout(1500); await snap("lit");
await run("headlights", 1.4, 1.9, 1500); await run("still", 1.9, 1.9, 7000); await p.waitForTimeout(500); await snap("head");
await run("fast scroll", 1.9, 0, 1200); console.log("errors:", errors.length ? errors.join("\n") : "none"); await b.close();
