// Screenshots along the whole lap. Usage: node scripts/lap.mjs <desktop|mobile|tablet|laptop|reduced> [url] [positions,comma,separated]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [mode = "desktop", url = "http://localhost:3063", list] = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const mobile = mode === "mobile" || mode === "tablet", [width, height] = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 657] }[mode] ?? [1440, 900];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: mode === "reduced" ? "reduce" : "no-preference" });
const p = await c.newPage(), errors = []; p.setDefaultTimeout(12000);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 300))); p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
await p.goto(url, { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => !document.querySelector(".lamp")); await p.waitForTimeout(2600);
for (const y of (list ?? "0,5,5.45,6,6.45,7,7.5,8,8.5,9,10.6,12,12.5,13,99").split(",")) {
  // a fake finger on the screen stops the settle, so half-way frames can be captured
  await p.evaluate((y) => { dispatchEvent(new Event("touchstart")); scrollTo(0, y * document.querySelector("[data-stage]").clientHeight); }, +y);
  await p.waitForTimeout(1000); await p.screenshot({ path: `shots/lap-${mode}-${y === "99" ? "end" : y}.png` });
}
console.log(mode, "console problems:", errors.length ? [...new Set(errors)] : "none");
await b.close();
