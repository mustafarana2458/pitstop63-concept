// Makes public/share.png (1200x630) and apple-icon.png from the site's own logo, font and cup. Needs the site running. Usage: node scripts/share.mjs [url]
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const url = process.argv[2] ?? "http://localhost:3063";
const b = await chromium.launch({ channel: "chrome", headless: true }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(url, { waitUntil: "load" }); await p.waitForFunction(() => !document.querySelector(".lamp"));
const logo = await p.evaluate(() => document.querySelector(".footer-mark svg").outerHTML);
await p.evaluate(async (logo) => {
  const box = document.createElement("div"); document.body.append(box); box.innerHTML = `<div style="position:fixed;inset:0;z-index:999;overflow:hidden;background:radial-gradient(circle at 76% 45%,#e0a04b,#c98430 38%,#a4661f);color:#2a1714">
    <div style="position:absolute;left:-60px;bottom:-40px;width:1400px;height:104px;transform:rotate(-4deg);background:conic-gradient(#fff3e2 25%,#2a1714 0 50%,#fff3e2 0 75%,#2a1714 0) 0 0/52px 52px"></div>
    <img src="/menu/salted-caramel-latte.webp" style="position:absolute;right:20px;top:14px;height:600px">
    <div class="og" style="position:absolute;left:60px;top:150px;width:690px">${logo}</div>
    <p class="wide" style="position:absolute;left:62px;top:250px;font-size:41px;line-height:1.02;text-transform:uppercase;margin:0">The original vision,<br>rebrewed!</p>
    <p style="position:absolute;left:62px;top:365px;font-size:27px;margin:0;font-weight:600">Cars &amp; Coffee, DHA Phase 6, Lahore</p>
    <p style="position:absolute;left:62px;top:403px;font-size:23px;margin:0">Unofficial concept by Mustafa Rana</p></div>`;
  document.querySelectorAll(".og path[fill]").forEach((e) => e.setAttribute("fill", "#8e1b10"));
  await document.fonts.ready; await box.querySelector("img").decode();
}, logo);
await p.waitForTimeout(400); await p.screenshot({ path: "public/share.png" });
await p.setViewportSize({ width: 180, height: 180 });
await p.setContent(`<style>*{margin:0}svg{display:block;width:180px;height:180px}</style>${readFileSync("src/app/icon.svg", "utf8")}`);
await p.screenshot({ path: "src/app/apple-icon.png" }); await b.close();
