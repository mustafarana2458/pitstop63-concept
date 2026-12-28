// Screenshots of both cars into shots/polish/. Usage: node scripts/cars.mjs <desktop|mobile|tablet|laptop|reduced> [url]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [mode = "desktop", url = "http://localhost:3063"] = process.argv.slice(2);
const mobile = mode === "mobile" || mode === "tablet", [width, height] = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 657] }[mode] ?? [1440, 900];
mkdirSync("shots/polish", { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: mode === "reduced" ? "reduce" : "no-preference" });
const p = await c.newPage(), errors = []; p.setDefaultTimeout(20000);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 600))); p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForFunction(() => !document.querySelector(".lamp"));
const to = (sel, k) => p.evaluate(([sel, k]) => { dispatchEvent(new Event("touchstart")); scrollTo(0, document.querySelector(sel).getBoundingClientRect().top + scrollY + k * innerHeight); }, [sel, k]);
const snap = (n) => p.screenshot({ path: `shots/polish/${n}-${mode}.png` }), on = () => p.evaluate(() => document.querySelector(".next-car").dataset.on);
await to("#garage", -0.9); await p.waitForSelector('[data-garage-ready="true"]');
for (const [n, k] of [["black-1-strip", 0], ["black-2-lit", 1.3], ["black-3-headlights", 1.9]]) { await to("#garage", k); await p.waitForTimeout(3200); await snap(n); }
const part = await p.evaluate(() => document.querySelector(".next-car").offsetHeight / innerHeight);
await to(".next-car", -1 + part * 0.4); await p.waitForTimeout(900); const before = await on(); await snap("white-1-waiting");
await to(".next-car", -(1 - part) / 2); await p.waitForTimeout(1800); const after = await on(); await snap("white-2-lit");
console.log(mode, "white car lights:", before, "->", after, "| pictures:", await p.evaluate(() => [...document.querySelectorAll(".next-car img")].map((i) => i.currentSrc.split("/").pop() + (i.naturalWidth ? "" : " BROKEN")).join(", ")), "| sideways overflow:", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "| console:", errors.length ? [...new Set(errors)].join("\n") : "clean");
await b.close();
