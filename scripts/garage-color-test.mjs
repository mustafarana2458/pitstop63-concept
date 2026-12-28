// Fails if the garage shows wrong colours: the black car turning silver, the staircase or its light strip going black, or blue patches.
// Scrolls it in every way that has gone wrong or could, takes a picture at each stop, and measures the pixels.
// Usage: node scripts/garage-color-test.mjs <desktop|mobile> [url] [chromium|webkit] [folder for the pictures] [only these scenarios, separated by commas]
import { chromium, webkit } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
const [mode = "desktop", url = "http://localhost:3063", engine = "chromium", out = `shots/raw/garage-${mode}-${engine}`, only = ""] = process.argv.slice(2), mobile = mode === "mobile";
mkdirSync(out, { recursive: true });
const b = engine === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const size = mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1536, height: 826 }, deviceScaleFactor: 2.5 };
const context = await b.newContext(size), p = await context.newPage(), lab = await context.newPage(), errors = []; p.setDefaultTimeout(30000);
p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
await p.bringToFront(); await p.goto(url, { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => document.querySelector("[data-stage]") && !document.querySelector(".lamp")); await p.waitForTimeout(800);

const wait = (ms) => p.waitForTimeout(ms);
/** Position in screens since the garage pinned. It leaves the screen between 2.2 and 3.2. */
const at = (k) => p.evaluate((k) => { dispatchEvent(new Event("touchstart")); scrollTo(0, document.getElementById("garage").getBoundingClientRect().top + scrollY + k * innerHeight); }, k);
const glide = (a, z, ms) => p.evaluate(([a, z, ms]) => new Promise((r) => { dispatchEvent(new Event("touchstart")); const y = document.getElementById("garage").getBoundingClientRect().top + scrollY, s = performance.now(); const f = (t) => { const k = Math.min(1, Math.max(0, (t - s) / ms)); scrollTo(0, y + (a + (z - a) * k) * innerHeight); if (k < 1) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }), [a, z, ms]);

let bad = 0, taken = 0;
/** Measures one picture. Positions are parts of the garage picture, which slides up as the section leaves. */
async function look(name) {
  const png = await p.screenshot({ scale: "css" }), info = await p.evaluate(() => { const g = document.getElementById("garage"), c = g.querySelector("canvas")?.getBoundingClientRect(); return { top: c?.top ?? 0, h: c?.height ?? 0, w: c?.width ?? 0, p: -g.getBoundingClientRect().top / innerHeight, lights: +(g.dataset.lights || 0), tier: g.querySelector("[data-garage-tier]")?.dataset.garageTier }; });
  const m = await lab.evaluate(async ([src, i, mobile]) => {
    const im = await createImageBitmap(await (await fetch(src)).blob()), cv = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }), g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const box = (x0, y0, x1, y1) => { const X = Math.round(x0 * i.w), Y = Math.max(0, Math.round(i.top + y0 * i.h)), W = Math.round((x1 - x0) * i.w), H = Math.min(im.height, Math.round(i.top + y1 * i.h)) - Y; return H > (y1 - y0) * i.h * 0.6 ? g.getImageData(X, Y, W, H).data : null; };
    const lum = (d, k) => 0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2];
    const car = mobile ? box(0.2, 0.37, 0.72, 0.5) : box(0.4, 0.26, 0.6, 0.46), stairs = mobile ? box(0, 0.4, 0.45, 0.6) : box(0, 0.35, 0.3, 0.68), all = mobile ? box(0, 0, 1, 0.68) : box(0, 0, 1, 0.76), r = {};
    if (car) { let bright = 0; for (let k = 0; k < car.length; k += 4) if (lum(car, k) > 125) bright++; r.silver = bright / (car.length / 4); }
    if (stairs) { let s = 0, warm = 0; for (let k = 0; k < stairs.length; k += 4) { s += lum(stairs, k); if (stairs[k] > 170 && stairs[k] > stairs[k + 2] + 40) warm++; } r.stairs = s / (stairs.length / 4); r.strip = warm / (stairs.length / 4); }
    if (all) { let blue = 0; for (let k = 0; k < all.length; k += 4) if (all[k + 2] > all[k] + 14) blue++; r.blue = blue / (all.length / 4); }
    return r;
  }, ["data:image/png;base64," + png.toString("base64"), info, mobile]);
  const why = []; if (info.lights >= 6) { if (m.silver > 0.3) why.push("car is silver"); if (m.stairs < 25) why.push("staircase is black"); if (m.strip < 0.0004) why.push("light strip is off"); }
  if (m.blue > 0.01) why.push("blue patches");
  taken++; if (why.length) bad++;
  const file = `${out}/${String(taken).padStart(3, "0")}-${name}${why.length ? "-WRONG" : ""}.png`; writeFileSync(file, png);
  const num = Object.entries(m).map(([k, v]) => `${k} ${v < 1 ? v.toFixed(4) : v.toFixed(1)}`).join(", ");
  console.log(why.length ? "FAIL" : "PASS", name.padEnd(22), `at ${info.p.toFixed(2)}, lights ${info.lights}, tier ${info.tier} | ${num}`, why.join(", "));
}
const ready = async () => { await at(-0.9); await p.waitForSelector('[data-garage-ready="true"]'); };
/** First arrival: lets the lights finish coming on, which takes seconds on a machine without a graphics card. Gives up quietly, so lights that never come on are still judged. */
const lit = () => p.waitForFunction(() => document.getElementById("garage").style.getPropertyValue("--lit") === "1.000", null, { timeout: 8000 }).then(() => wait(800), () => {});
const scenarios = {
  slow: async () => { for (const k of [0.5, 1.2, 1.45]) { await glide(k - 0.3, k, 900); await wait(700); await look(`slow-${k}`); } },
  flash: async () => { await at(1.4); await wait(900); await at(1.55); for (const t of [0, 1, 2, 3]) await look(`flash-${t}`); await wait(900); await look("headlights-on"); },
  out: async () => { await at(1.8); await lit(); for (const k of [2, 2.3, 2.5, 2.7]) { await glide(k - 0.2, k, 500); await wait(150); await look(`out-${k}`); } },
  back: async () => { await at(2); await wait(1500); await glide(2, 3.9, 900); await wait(700); await glide(3.9, 2.6, 500); await look("back-2.6"); await glide(2.6, 2.3, 300); await look("back-2.3"); await glide(2.3, 1.9, 300); await look("back-1.9"); await wait(1500); await look("back-later"); await glide(1.9, 1.3, 400); await wait(300); await look("back-1.3"); },
  fast: async () => { await at(1.2); await wait(700); for (let i = 0; i < 3; i++) { await glide(1.2, 4, 260); await wait(260); await glide(4, 1.8, 260); await look(`fast-${i}`); } },
  halfway: async () => { await at(2.45); await wait(1200); await look("halfway"); await at(3.6); await wait(600); await at(2.45); await wait(200); await look("halfway-again"); },
  above: async () => { await at(1.7); await wait(1000); await at(-1.5); await wait(700); await glide(-1.5, 1.7, 700); await wait(1200); await look("from-above"); },
  tab: async () => { await at(1.8); await wait(1500); await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }); await wait(700); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); }); await wait(200); await look("tab-return"); await wait(700); await look("tab-return-later"); },
  // Someone who lingers at the menu cards, where the garage clock already runs, so the lights come on late. The old bug grew with that wait: this is what turned the car silver
  reader: async () => { await at(-1.3); await wait(+process.env.READ || 25000); await at(1.8); await wait(1600); await look("reader-first"); await at(4.2); await wait(700); await glide(4.2, 2.35, 500); await look("reader-2.35"); await at(1.8); await wait(300); await look("reader-1.8"); },
  // The headlights come on long after the other lights
  late: async () => { await at(1.2); await wait(8000); await at(1.8); await wait(1500); await at(4.2); await wait(700); await at(1.8); await wait(300); await look("late-headlights"); },
  resize: async () => { await at(1.8); await wait(1200); const v = size.viewport; await p.setViewportSize({ width: v.width - 60, height: v.height - 90 }); await wait(250); await at(1.8); await wait(250); await p.setViewportSize(v); await wait(250); await at(1.8); await wait(400); await look("resized"); },
};
await ready();
for (const [name, run] of Object.entries(scenarios)) if (!only || only.split(",").includes(name)) await run();
console.log(bad ? "FAIL" : "PASS", `${taken} pictures, ${bad} wrong | errors: ${errors.length ? [...new Set(errors)].join(" | ") : "none"}`);
await b.close(); process.exit(bad || errors.length ? 1 : 0);
