// How long the car takes from "near" to "drawn", with an empty browser cache. Usage: node scripts/car-ready.mjs [url]
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:3063";
for (let i = 0; i < 3; i++) {
  const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); let t0 = 0, glb = 0;
  p.on("requestfinished", (r) => { if (r.url().includes("car.glb")) glb = Date.now() - t0; });
  await p.goto(url); await p.waitForFunction(() => !document.querySelector(".lamp")); await p.waitForTimeout(1500);
  t0 = Date.now(); await p.evaluate(() => { dispatchEvent(new Event("touchstart")); scrollTo(0, document.getElementById("garage").getBoundingClientRect().top + scrollY - 1.05 * innerHeight); });
  await p.waitForSelector("[data-garage-ready]", { state: "attached" }); await p.waitForTimeout(700);
  await p.evaluate(() => scrollTo(0, document.getElementById("garage").getBoundingClientRect().top + scrollY - 0.4 * innerHeight));
  await p.waitForSelector('[data-garage-ready="true"]', { timeout: 25000 });
  console.log("file fetched", glb, "ms, car drawn", Date.now() - t0, "ms"); await b.close();
}
