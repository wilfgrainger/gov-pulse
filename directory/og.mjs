#!/usr/bin/env node
// Renders the share card (og.png, 1200x630) and the Apple touch icon (180x180)
// into directory/assets/ with the pre-installed Playwright Chromium. Run by
// hand when the brand changes; the PNGs are committed and copied by build.mjs.
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GOV_DATA_DIRECTORY } from "../app/lib/govDataDirectory.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = join(dirname(fileURLToPath(import.meta.url)), "assets");
const entries = GOV_DATA_DIRECTORY.flatMap((c) => c.entries);
const official = entries.filter((e) => e.owner === "official").length;
const publishers = new Set(entries.map((e) => e.publisher)).size;

const base = `*{box-sizing:border-box;margin:0}body{font-family:"Iowan Old Style","Palatino Linotype",Georgia,serif;background:#eef1f6;color:#0d1321;overflow:hidden}
.a{position:absolute;inset:-200px;filter:blur(70px)}.a i{position:absolute;border-radius:50%;opacity:.85}
.a i:nth-child(1){background:#7dd3c0;width:700px;height:700px;left:60px;top:40px}.a i:nth-child(2){background:#a5b4fc;width:760px;height:760px;right:40px;top:0}
.a i:nth-child(3){background:#fcd38d;width:520px;height:520px;left:520px;top:420px}.a i:nth-child(4){background:#f9a8c4;width:480px;height:480px;right:120px;bottom:20px}
.g{position:absolute;background:linear-gradient(180deg,rgb(255 255 255/.45),rgb(255 255 255/0) 45%),rgb(255 255 255/.6);border:1.5px solid rgb(255 255 255/.85);box-shadow:inset 0 1.5px 0 rgb(255 255 255/.8),0 30px 80px rgb(30 41 59/.14);backdrop-filter:blur(18px) saturate(1.6)}
.m{display:grid;place-items:center;color:#fff;background:conic-gradient(from 200deg,#0b6e5a,#5b3fd1,#f59e0b,#0b6e5a)}`;

const og = `<style>${base}
.card{left:64px;top:64px;right:64px;bottom:64px;border-radius:48px;padding:64px 72px}
.brand{display:flex;align-items:center;gap:18px;font-size:34px;font-weight:600}.brand .m{width:56px;height:56px;border-radius:18px;font-size:34px}.brand b{color:#0b6e5a}
h1{font-size:84px;line-height:1;letter-spacing:-2.5px;font-weight:400;margin-top:44px;max-width:900px}
h1 em{background:linear-gradient(100deg,#0b6e5a 10%,#5b3fd1 60%,#c2410c);-webkit-background-clip:text;color:transparent}
p{position:absolute;left:72px;bottom:56px;font:500 26px/1.3 system-ui,sans-serif;color:#3f4a5c}</style>
<div class="a"><i></i><i></i><i></i><i></i></div>
<div class="g card"><div class="brand"><span class="m">p</span><span>public-data<b>.org</b></span></div>
<h1>Every official route to <em>UK public data</em>, in one place.</h1>
<p>${official} official sources · ${publishers} publishers · all four nations</p></div>`;

const icon = `<style>${base}body{background:none}.m{width:180px;height:180px;font-size:118px;padding-bottom:10px}</style><div class="m">p</div>`;

// CHROMIUM_PATH points at a system Chromium when the pinned browser is not installed.
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const [name, html, width, height] of [["og.png", og, 1200, 630], ["apple-touch-icon.png", icon, 180, 180]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await writeFile(join(out, name), await page.screenshot({ type: "png" }));
  console.log(`${name} written`);
}
await browser.close();
