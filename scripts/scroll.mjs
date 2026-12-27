// Scroll behaviour of the hero. Usage: node scripts/scroll.mjs <desktop|mobile> [url]
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
const [mode = "desktop", url = "http://localhost:3063"] = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const mobile = mode === "mobile", [W, H] = mobile ? [390, 844] : [1440, 900];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), errors = [];
p.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 200)));
p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
p.setDefaultTimeout(12000);
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(pass ? "PASS" : "FAIL", name, info); };
const wait = (ms) => p.waitForTimeout(ms);
// What each part of the page currently says, read from the DOM
const read = () => p.evaluate(() => {
  const hero = document.querySelector("section"), h = hero.firstElementChild.clientHeight, off = (el) => +(el.style.transform.match(/,\s*(-?[\d.]+)%/)?.[1] ?? 0) / 106;
  const at = (g) => { const vis = [...g.querySelectorAll("[data-layer]")].filter((l) => l.style.visibility !== "hidden"); return vis.length ? +vis[0].dataset.layer - off(vis[0]) / 2 : NaN; };
  const bars = [...document.querySelectorAll("[data-bar]")].map((x) => parseFloat(x.style.width));
  return { scroll: +(scrollY / h).toFixed(3), clash: [...document.querySelectorAll("[data-roll-group]")].some((g) => [...g.querySelectorAll("[data-layer]")].filter((l) => l.style.visibility !== "hidden").length > 1), rows: [...document.querySelectorAll("[data-roll-group]")].map((g) => +at(g).toFixed(2)), bar: bars.indexOf(Math.max(...bars)), bg: hero.firstElementChild.firstElementChild.style.backgroundColor, live: document.querySelector("[aria-live]").textContent, top: hero.firstElementChild.getBoundingClientRect().top };
});
const BG = ["#b5a58e", "#5e160c", "#4b2e2a", "#96401a", "#5c6832", "#cc8430"].map((c) => `rgb(${[1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)).join(", ")})`);
const rests = async (name, i) => { const s = await read(); ok(name, Math.abs(s.scroll - i) < 0.01 && s.rows.every((r) => Math.abs(r - i) < 0.02) && s.bar === i && s.bg === BG[i] && s.live.includes(`Drink ${i + 1} of`), JSON.stringify(s)); };
// A real finger: down, a series of moves, up. ms is how long the drag takes.
const swipe = async (dy, ms) => {
  const x = W / 2, y0 = dy < 0 ? H * 0.88 : H * 0.12, n = Math.max(5, Math.round(ms / 16)), pt = (y) => [{ x, y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(y0) });
  for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(y0 + (dy * i) / n) }); await wait(ms / n); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const move = async (screens, steps, gap) => { // positive = down the page
  if (mobile) { for (let i = 0; i < steps; i++) await swipe((-screens * H) / steps, gap > 20 ? 900 : 90); return; }
  await p.mouse.move(W / 2, H / 2);
  for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, (screens * H) / steps); await wait(gap); }
};

await p.goto(url, { waitUntil: "domcontentloaded" });
await p.getByText("Skip intro").click();
await p.waitForFunction(() => !document.querySelector(".lamp"), null, { timeout: 12000 });
await wait(4500); await rests("no autoplay after 4.5s", 0);
const hint = () => p.getByText("Scroll", { exact: true }).evaluate((e) => getComputedStyle(e).opacity);
ok("hint shown", (await hint()) === "1");

// Slow: sample while moving; order must only ever go up
let seen = [], run = true;
const sampler = (async () => { while (run) { seen.push(await read()); await wait(60); } })();
await move(1, mobile ? 2 : 24, 60); run = false; await sampler; await wait(1800);
await rests("slow scroll, one screen = next drink", 1);
const rows = seen.map((s) => s.rows[0]).filter((r) => !Number.isNaN(r)); // NaN: between two names
ok("slow scroll is monotonic", rows.every((r, i) => !i || r >= rows[i - 1] - 0.02), `${seen.length} samples, ${new Set(rows).size} distinct`);
ok("two names never overlap", seen.every((s) => !s.clash));
ok("hint gone", (await hint()) === "0");

await move(0.35, mobile ? 1 : 6, 40); await wait(2000); ok("stops short, settles on a drink", Number.isInteger(+(await read()).scroll.toFixed(2)), JSON.stringify((await read()).scroll));

const burst = async (n) => { if (mobile) for (let i = 0; i < 6; i++) await move(n * 0.7, 1, 0); else await move(n * 3.2, 6, 12); };
await p.evaluate(() => scrollTo(0, 0)); await wait(1500);
const frames = []; cdp.on("Page.screencastFrame", (f) => { frames.push(f.data); void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 60, maxWidth: 480, maxHeight: 480 });
if (mobile) await burst(1); else await move(4.4, 5, 12);
await wait(2600); await cdp.send("Page.stopScreencast");
const gaps = await p.evaluate(async (fs) => { let n = 0; for (const d of fs) { const i = new Image(); i.src = "data:image/jpeg;base64," + d; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); const q = g.getImageData(i.width >> 1, 2, 1, 1).data; if (q[0] < 32 && q[1] < 26) n++; } return n; }, frames);
if (!(await read()).scroll || (await read()).scroll <= 5) ok("no black gap in painted frames", gaps === 0, `${gaps} of ${frames.length}`); else console.log("INFO went past the pin,", gaps, "of", frames.length, "frames show the next section");
frames.forEach((d, i) => { if (i % Math.ceil(frames.length / 8) === 0) writeFileSync(`shots/cast-${mode}-${String(i).padStart(3, "0")}.jpg`, Buffer.from(d, "base64")); });
let s = await read(); ok("fast scroll ends whole", s.scroll > 5 || (s.scroll >= 3 && Number.isInteger(+s.scroll.toFixed(2)) && s.rows.every((r) => Math.abs(r - Math.round(s.scroll)) < 0.02)), JSON.stringify(s));
await burst(-1); await burst(-1); await wait(2400); await rests("fast scroll back to the top", 0);

await p.getByRole("button", { name: "Biscoff Hot Chocolate" }).click(); await wait(2600); await rests("progress stripe goes to drink 4", 3);
await p.getByLabel("Previous drink").click(); await wait(1700); await rests("previous arrow", 2);
if (!mobile) {
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await wait(2200); await rests("arrow key twice adds up", 4);
  await p.keyboard.press("ArrowUp"); await wait(1700); await rests("arrow up", 3);
}
await p.getByRole("button", { name: "Salted Caramel Latte" }).click(); await wait(2600); await rests("last is Salted Caramel", 5);
ok("next disabled at the end", await p.getByLabel("Next drink").isDisabled());
await move(0.6, mobile ? 1 : 10, 30); await wait(1500); s = await read(); ok("pin releases after the last drink", s.top < -20 && s.bar === 5, `hero top ${s.top}`);
await p.screenshot({ path: `shots/scroll-${mode}-release.png` });
await move(-0.6, mobile ? 1 : 10, 30); await wait(1800); await rests("scrolling back re-pins on last drink", 5);
const snd = p.getByRole("button", { name: /sound/i }); const was = await snd.getAttribute("aria-pressed"); await snd.click(); ok("sound off by default, toggles", was === "false" && (await snd.getAttribute("aria-pressed")) === "true");
ok("no sideways overflow", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
console.log("tier", await p.evaluate(() => document.querySelector("[data-tier]").dataset.tier), "| failures:", bad, "| console:", errors.length ? [...new Set(errors)] : "none");
await b.close(); process.exit(bad ? 1 : 0);
