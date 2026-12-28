// Phase 2 behaviour. Usage: node scripts/lap-test.mjs <desktop|mobile> <motion|menu> [url]
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
const [mode = "desktop", part = "motion", url = "http://localhost:3063"] = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const mobile = mode === "mobile", [W, H] = mobile ? [390, 844] : [1440, 900];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), errors = []; p.setDefaultTimeout(10000);
p.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 200))); p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
let bad = 0; const ok = (n, pass, info = "") => { if (!pass) bad++; console.log(pass ? "PASS" : "FAIL", n, info); }, wait = (ms) => p.waitForTimeout(ms);
const at = () => p.evaluate(() => +(scrollY / document.querySelector("[data-stage]").clientHeight).toFixed(3));
const swipe = async (dy, ms) => { const y0 = dy < 0 ? H * 0.88 : H * 0.12, n = Math.max(5, Math.round(ms / 16)), pt = (y) => [{ x: W / 2, y }]; await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(y0) }); for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(y0 + (dy * i) / n) }); await wait(ms / n); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
const go = async (screens, steps, gap) => { if (mobile) { const n = Math.ceil(Math.abs(screens) / 0.7); for (let i = 0; i < n; i++) await swipe((-screens * H) / n, gap > 20 ? 500 : 80); } else { await p.mouse.move(W / 2, H / 2); for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, (screens * H) / steps); await wait(gap); } } };
const jump = async (y) => { await p.evaluate((y) => scrollTo(0, y * document.querySelector("[data-stage]").clientHeight), y); await wait(1500); };
await p.goto(url + "?probe", { waitUntil: "domcontentloaded" });
await p.getByText("Skip intro").click(); await p.waitForFunction(() => !document.querySelector(".lamp")); await wait(2500);
// Records the cup on every frame it is drawn (off screen it is paused)
const record = () => p.evaluate(() => { window.__log = []; window.__on = true; const f = () => { const r = window.__rig; if (r.s > 5 && document.querySelector("[data-live]").dataset.live === "true") window.__log.push([r.s, r.cup.x, r.cup.y, r.cup.k]); if (window.__on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
const stop = () => p.evaluate(() => { window.__on = false; return window.__log; });
const landed = () => p.evaluate(() => { const s = document.querySelector("[data-slot]").getBoundingClientRect(), st = document.querySelector("[data-stage]").getBoundingClientRect(), c = window.__rig.cup; return { dx: +(c.x - (s.left + s.width / 2)).toFixed(2), dy: +(c.y + st.top - (s.bottom - s.height * 0.05)).toFixed(2) }; });
if (part === "motion") {
  await jump(5); await record();
  await go(4, 60, 55); await wait(1500); ok("slow scroll through the story rests on a chapter", [8, 9].includes(await at()), await at());
  await jump(9.3); await go(3.8, 40, 50); await wait(2000); const slow = await stop();
  ok("landing settles at the menu", Math.abs((await at()) - 13) < 0.01, await at());
  let l = await landed(); ok("cup stands exactly in its card", Math.abs(l.dx) < 1 && Math.abs(l.dy) < 1, JSON.stringify(l));
  await record(); const frames = []; cdp.on("Page.screencastFrame", (f) => { frames.push(f.data); void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 720, maxHeight: 720 });
  await go(-8, 8, 14); await wait(2300); const back = await stop(); await record(); await go(9.5, 8, 14); await wait(2300); const fast = await stop();
  await cdp.send("Page.stopScreencast"); frames.forEach((d, i) => { if (i % Math.ceil(frames.length / 12) === 0) writeFileSync(`shots/raw/fast-${mode}-${String(i).padStart(3, "0")}.jpg`, Buffer.from(d, "base64")); });
  // Same scroll position must always mean the same cup position, in any direction and at any speed (tunnel shake is at most a few px)
  const table = {}; for (const [s, x, y, k] of slow) table[Math.round(s * 50)] = [s, x, y, k];
  const check = (name, log) => { let worst = 0, n = 0, step = 0; log.forEach((r, i) => { const t = table[Math.round(r[0] * 50)]; if (t && Math.abs(t[0] - r[0]) < 0.003) { n++; worst = Math.max(worst, Math.hypot(t[1] - r[1], t[2] - r[2])); } if (i) step = Math.max(step, Math.hypot(r[1] - log[i - 1][1], r[2] - log[i - 1][2])); }); ok(name, log.length > 20 && worst < 14, `${log.length} frames, ${n} compared, worst difference ${worst.toFixed(1)}px, biggest move in one frame ${step.toFixed(0)}px`); };
  check("slow", slow); check("very fast backwards", back); check("very fast forwards", fast);
  await jump(13); l = await landed(); ok("still exact after fast scrolling", Math.abs(l.dx) < 1 && Math.abs(l.dy) < 1, JSON.stringify(l));
  await go(mobile ? 2 : 1.6, 6, 14); await wait(2200); const live = await p.evaluate(() => document.querySelector("[data-live]").dataset.live); const room = await p.evaluate(() => document.querySelector("[data-stage]").getBoundingClientRect().bottom);
  ok("3D paused once off screen", room > -160 || live === "false", `live ${live}, stage bottom ${Math.round(room)}`);
  await jump(13); ok("3D resumes", await p.evaluate(() => document.querySelector("[data-live]").dataset.live) === "true");
  if (!mobile) { await p.keyboard.press("ArrowUp"); await wait(3400); ok("arrow up from the menu returns to the last chapter", (await at()) === 9, await at()); await p.keyboard.press("ArrowDown"); await wait(3400); ok("arrow down from the last chapter drives to the menu", Math.abs((await at()) - 13) < 0.01, await at()); }
} else {
  await jump(13); await wait(600);
  const total = () => p.locator("aside p[aria-live]").innerText();
  await p.getByRole("button", { name: "Add Salted Caramel Latte to the order" }).click(); await wait(330); await p.screenshot({ path: `shots/menu-${mode}-fly.png` }); await wait(1100);
  ok("feature drink added", (await total()).includes("Rs.1163"), await total());
  for (const n of ["Cold Foam Americano", "Sea Salt Vanilla Latte", "Cold Foam Americano"]) { await p.getByRole("button", { name: `Add ${n} to the order` }).click(); await wait(150); } await wait(1300);
  ok("total of four drinks", (await total()).includes("Rs.3652"), await total());
  ok("no flying cups left behind", await p.evaluate(() => document.querySelectorAll("body > img").length) === 0);
  await p.getByRole("button", { name: "View" }).click(); await wait(300); await p.screenshot({ path: `shots/menu-${mode}-tray.png` });
  await p.getByRole("button", { name: "Remove one Cold Foam Americano" }).click(); ok("remove one", (await total()).includes("Rs.2889"), await total());
  await p.getByRole("button", { name: "Hide" }).click();
  ok("toast has no price and no add button", !/Rs|\d/.test(await p.locator("[data-card=toast]").innerText()) && await p.locator("[data-card=toast] button").count() === 0);
  ok("six cards labelled Winter Menu", await p.locator("article p", { hasText: /^Winter Menu$/ }).count() === 6);
  await p.evaluate(() => scrollTo(0, 13 * document.querySelector("[data-stage]").clientHeight)); await wait(900);
  await p.getByRole("button", { name: "Full Menu" }).click(); await wait(500);
  ok("3D paused behind the panel", await p.evaluate(() => document.querySelector("[data-live]").dataset.live) === "false"); await p.screenshot({ path: `shots/menu-${mode}-full.png` });
  const counts = []; for (const t of await p.getByRole("tab").all()) { await t.click(); counts.push(await p.locator("#menu-items tbody tr").count()); }
  ok("nine tabs, all items", counts.join() === "19,5,10,6,6,4,1,2,4", counts.join());
  await p.getByRole("tab", { name: "Coffee" }).click(); await p.keyboard.press("ArrowRight"); ok("arrow keys move between tabs", await p.getByRole("tab", { name: "Chocolate" }).getAttribute("aria-selected") === "true");
  const y = await at(); await p.mouse.move(W / 2, H / 2); await p.mouse.wheel(0, -900).catch(() => {}); await wait(500); ok("page behind stays still", Math.abs((await at()) - y) < 0.01);
  await p.keyboard.press("Escape"); await wait(400); ok("Esc closes, 3D back", await p.evaluate(() => !document.querySelector("dialog").open && document.querySelector("[data-live]").dataset.live === "true"));
  await p.evaluate(() => scrollTo(0, 1e6)); await wait(900); await p.screenshot({ path: `shots/menu-${mode}-bottom.png` });
  ok("no sideways overflow", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
console.log("tier", await p.evaluate(() => document.querySelector("[data-tier]").dataset.tier), "| failures:", bad, "| console:", errors.length ? [...new Set(errors)] : "none");
await b.close(); process.exit(bad ? 1 : 0);
