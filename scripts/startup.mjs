// Where does the time before the first 3D frame go?
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:3063";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (let run = 0; run < 2; run++) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true }); });
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => document.querySelectorAll('.lamp[data-on="true"]').length === 10); const lit = await p.evaluate(() => performance.now());
  await p.waitForFunction(() => !document.querySelectorAll('.lamp[data-on="true"]').length); const out = await p.evaluate(() => performance.now());
  await p.waitForFunction(() => !document.querySelector(".lamp")); const end = await p.evaluate(() => performance.now());
  console.log({ allLit: Math.round(lit), lightsOut: Math.round(out), introDone: Math.round(end), longTasks: JSON.stringify(await p.evaluate(() => window.__long)) });
  if (!run) console.log(await p.evaluate(() => performance.getEntriesByType("resource").filter((r) => r.decodedBodySize > 60000).map((r) => `${r.name.split("/").pop()} ${Math.round(r.encodedBodySize / 1024)}KB done@${Math.round(r.responseEnd)}`)));
}
await b.close();
