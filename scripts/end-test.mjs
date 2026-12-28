// Behaviour of the garage, visit and footer. Usage: node scripts/end-test.mjs <desktop|mobile> [url]
import { chromium } from "playwright-core";
const [mode = "desktop", url = "http://localhost:3063"] = process.argv.slice(2), mobile = mode === "mobile";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, timezoneId: "America/New_York" });
const p = await c.newPage(), bad = [], got = []; p.setDefaultTimeout(15000);
p.on("pageerror", (e) => bad.push(e.message)); p.on("console", (m) => m.type() === "error" && bad.push(m.text())); p.on("request", (r) => got.push(r.url()));
const ok = (n, v, x = "") => console.log(v ? "PASS" : "FAIL", n, x);
await p.goto(url); await p.waitForFunction(() => !document.querySelector(".lamp")); await p.waitForTimeout(1500);
const at = (id, k) => p.evaluate(([id, k]) => { dispatchEvent(new Event("touchstart")); scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY + k * innerHeight); }, [id, k]);
const car = () => got.some((u) => u.includes("car.glb"));
await p.evaluate(() => { dispatchEvent(new Event("touchstart")); scrollTo(0, 9 * innerHeight); }); await p.waitForTimeout(900);
ok("car not fetched in the hero, story or tunnel", !car());
const inTime = await p.evaluate(() => new Promise((r) => { dispatchEvent(new Event("touchstart")); const y = document.getElementById("garage").getBoundingClientRect().top + scrollY, s = performance.now(); const f = (t) => { const k = -1.6 + (t - s) / 2000; scrollTo(0, y + k * innerHeight); if (document.querySelector('[data-garage-ready="true"]')) r(k.toFixed(2)); else if (k > 2) r("never"); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
ok("car appears while still scrolling, before the first tube lights", +inTime < 0.12, "at " + inTime + " screens"); await at("garage", -1.05); await p.waitForSelector('[data-garage-ready="true"]'); ok("car fetched near the garage", car());
const lights = () => p.evaluate(() => +document.getElementById("garage").dataset.lights || 0), seen = [];
for (const k of [-0.6, -0.1, 0.2, 0.45, 0.7, 0.95, 1.2, 1.7]) { await at("garage", k); await p.waitForTimeout(k > 1.5 ? 1100 : 450); seen.push(await lights()); }
ok("lights come on one by one, headlights last", seen.join() === "0,1,2,3,4,5,6,7", seen.join());
await at("garage", 0.2); await p.waitForTimeout(450); ok("lights go off again when scrolling back", await lights() === 2);
await at("garage", 1.9); await p.waitForTimeout(300); ok("hero 3D paused in the garage", await p.evaluate(() => document.querySelector("[data-live]")?.dataset.live) === "false");
await at("visit", 0.1);
for (const [t, want] of [["02:59:30", "open"], ["03:00:00", "closed"], ["08:59:30", "closed"], ["09:00:00", "open"]]) {
  await p.clock.setFixedTime(new Date(`2026-12-28T${t}+05:00`)); await p.waitForTimeout(1300);
  const s = await p.evaluate(() => { const e = document.querySelector("[data-status]"); return [e.dataset.status, e.innerText.replace(/\s+/g, " ")]; }); ok(`page at ${t} in Lahore`, s[0] === want, s[1]);
}
await p.clock.setSystemTime(new Date());
const href = (t) => p.getByRole("link", { name: t, exact: true }).getAttribute("href");
ok("directions link", /google\.com\/maps\/dir\/.*182%20CCA-1/.test(await href("Get directions"))); ok("Instagram link", (await href("@pitstopcoffeee")) === "https://www.instagram.com/pitstopcoffeee/");
await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(1400);
ok("garage 3D paused at the footer", await p.evaluate(() => document.querySelector("[data-garage-live]").dataset.garageLive) === "false");
ok("footer text and car credit", await p.evaluate(() => { const t = document.querySelector("footer").innerText; return t.includes("Unofficial concept by Mustafa Rana") && t.includes("Eric Chadwick") && t.includes("CC BY 4.0"); }));
const over = await p.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll("#visit *, footer button, footer a, footer p, #garage h2")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1); }).length; });
ok("nothing runs off the sides", over === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.getByRole("button", { name: "Back to the start" }).click(); await p.waitForTimeout(4600);
ok("back to the start", await p.evaluate(() => scrollY) < 2, await p.evaluate(() => scrollY));
ok("hero 3D running again", await p.evaluate(() => document.querySelector("[data-live]")?.dataset.live) === "true");
const m = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("meta[name],meta[property]")].map((e) => [e.name || e.getAttribute("property"), e.content])));
ok("noindex, title, description", /noindex/.test(m.robots) && !!m.description && (await p.title()).includes("PitStop 63"));
for (const u of [m["og:image"], ...(await p.$$eval("link[rel~=icon],link[rel=apple-touch-icon]", (l) => l.map((x) => x.href)))]) ok("image loads", !!u && (await p.request.get(u)).ok(), u?.split("?")[0]);
ok("no errors", !bad.length, bad.join(" | ").slice(0, 400)); await b.close();
