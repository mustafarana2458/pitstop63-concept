// Screenshots of the garage, visit and footer. Usage: node scripts/end.mjs <desktop|mobile|tablet|laptop|reduced> [url] [shots,comma,separated]
import { chromium } from "playwright-core";
const [mode = "desktop", url = "http://localhost:3063", list] = process.argv.slice(2);
const mobile = mode === "mobile" || mode === "tablet", [width, height] = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 657] }[mode] ?? [1440, 900];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: mode === "reduced" ? "reduce" : "no-preference" });
const p = await c.newPage(), errors = []; p.setDefaultTimeout(20000);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 600))); p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
await p.goto(url, { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => !document.querySelector(".lamp"));
const to = (id, k) => p.evaluate(([id, k]) => { dispatchEvent(new Event("touchstart")); const t = id === "footer" ? document.documentElement.scrollHeight : document.getElementById(id).getBoundingClientRect().top + scrollY; scrollTo(0, t + k * innerHeight); }, [id, k]);
await to("garage", -0.9); const t0 = Date.now();
await p.waitForSelector('[data-garage-ready="true"]').then(() => console.log(mode, "car ready after", Date.now() - t0, "ms"), () => errors.push("car never became ready"));
for (const [name, id, k] of [["garage-dark", "garage", 0], ["garage-1", "garage", 0.4], ["garage-3", "garage", 0.9], ["garage-lit", "garage", 1.3], ["garage-head", "garage", 1.9], ["visit", "visit", 0], ["footer-mid", "footer", -1.45], ["footer", "footer", 0]].filter((x) => !list || list.split(",").includes(x[0]))) {
  await to(id, k); await p.waitForTimeout(1700); await p.screenshot({ path: `shots/${name}-${mode}.png` });
}
const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(mode, "sideways overflow:", wide, "| console:", errors.length ? [...new Set(errors)].join("\n") : "none");
await b.close();
