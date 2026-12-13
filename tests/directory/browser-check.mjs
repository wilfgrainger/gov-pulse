#!/usr/bin/env node
/**
 * Real-browser check of the built directory site, served exactly as Pages
 * serves it (directory/dist-worker/_worker.js, with its headers and CSP).
 * Run `node directory/build.mjs` first; `npm run directory:check` does both.
 *
 * Asserts: the CSP lets the inline script run (no console errors or CSP
 * violations), the filters work, and at phone and desktop sizes in light and
 * dark there is no horizontal overflow, interactive targets are >= 44px,
 * small text is >= 12px, axe-core finds nothing, and reduced motion stops the
 * aurora animation. Set CHROMIUM_PATH to use a preinstalled Chromium.
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const workerFile = join(root, "directory/dist-worker/_worker.js");
if (!existsSync(workerFile)) {
  console.error(`Missing ${workerFile}. Run: node directory/build.mjs`);
  process.exit(2);
}
const worker = (await import(pathToFileURL(workerFile).href)).default;
const { chromium } = require("playwright");

let axeSource = null;
try {
  axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
} catch {
  console.warn("axe-core not installed; skipping the accessibility scan.");
}

// Serve the worker over node:http, passing every response header through.
const server = createServer(async (req, res) => {
  try {
    const url = `http://${req.headers.host}${req.url}`;
    const response = await worker.fetch(new Request(url, { method: req.method, headers: req.headers }));
    const headers = {};
    response.headers.forEach((value, name) => (headers[name] = value));
    // HSTS on plain-HTTP localhost is ignored by browsers but harmless; keep every header.
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end(String(error?.stack ?? error));
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (context, message) => failures.push(`[${context}] ${message}`);
const check = (context, ok, message) => {
  if (!ok) fail(context, message);
};

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

/** Opens the home page, recording console errors, page errors and CSP violations. */
async function open(context, options = {}, path = "/") {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} blocked ${e.blockedURI || "inline"}`));
  });
  const response = await page.goto(base + path, { waitUntil: "load" });
  check(context, response?.status() === 200, `GET ${path} returned ${response?.status()}`);
  const csp = response?.headers()["content-security-policy"] ?? "";
  check(context, /script-src [^;]*'sha256-/.test(csp), `response has no hashed script-src CSP: ${csp}`);
  return {
    ctx,
    page,
    async errors() {
      const csp = await page.evaluate(() => window.__csp);
      return [...errors, ...csp.map((v) => `csp: ${v}`)];
    },
  };
}

const visibleIds = (page) => page.$$eval("[data-entry]", (els) => els.filter((el) => !el.hidden).map((el) => el.dataset.entry));

// 1. Behaviour, at desktop size where every filter is on screen.
{
  const ctx = "behaviour";
  const { ctx: bctx, page, errors } = await open(ctx, { viewport: { width: 1280, height: 800 } });
  check(ctx, await page.locator("#finder").isVisible(), "#finder is not visible: the inline script did not run");
  check(ctx, await page.evaluate(() => document.documentElement.classList.contains("js")), "html.js not set");
  const all = await visibleIds(page);
  check(ctx, all.length > 0, "no entries rendered");

  await page.fill("#q", "house prices");
  let ids = await visibleIds(page);
  check(ctx, ids.includes("ukhpi") && !ids.includes("hansard") && ids.length < all.length, `"house prices" did not narrow correctly: ${ids.join(", ")}`);
  await page.fill("#q", "");
  check(ctx, (await visibleIds(page)).length === all.length, "clearing the query did not restore every entry");

  await page.click('[data-nation="northern-ireland"]');
  ids = await visibleIds(page);
  check(ctx, ids.includes("nisra") && !ids.includes("stat-xplore"), `Northern Ireland pill did not filter: ${ids.join(", ")}`);
  check(ctx, /covering Northern Ireland/.test(await page.textContent("#status-text")), "status does not mention Northern Ireland");
  check(ctx, new URL(page.url()).searchParams.get("nation") === "northern-ireland", `URL not updated: ${page.url()}`);
  await page.click('[data-nation="all"]');

  await page.click('[data-access-filter="api"]');
  const apiOk = await page.$$eval("[data-entry]", (els) => els.every((el) => el.hidden !== el.dataset.access.split(" ").includes("api")));
  check(ctx, apiOk, "API filter does not show exactly the entries offering an API");
  check(ctx, (await page.getAttribute('[data-access-filter="api"]', "aria-pressed")) === "true", "API pill not pressed");
  await page.click('[data-access-filter="api"]');
  check(ctx, (await visibleIds(page)).length === all.length, "second API click did not restore every entry");

  await page.fill("#q", "crime");
  await page.press("#q", "Escape");
  check(ctx, (await page.inputValue("#q")) === "" && (await visibleIds(page)).length === all.length, "Escape did not clear the search");

  await page.keyboard.press("/");
  check(ctx, await page.evaluate(() => document.activeElement?.id === "q"), "pressing / does not focus the search");

  // URL state is applied on load.
  await page.goto(`${base}/?q=statistics&nation=scotland&access=download&official=1`);
  check(ctx, (await page.inputValue("#q")) === "statistics", "q from URL not applied");
  check(ctx, (await page.getAttribute('[data-nation="scotland"]', "aria-pressed")) === "true", "nation from URL not applied");
  check(ctx, await page.isChecked("#official"), "official from URL not applied");

  for (const e of await errors()) fail(ctx, e);
  await bctx.close();
}

// 2. Layout in each viewport and colour scheme.
const viewports = [
  { name: "phone", width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: "desktop", width: 1280, height: 800 },
];
for (const vp of viewports) {
  for (const colorScheme of ["light", "dark"]) {
    const ctx = `${vp.name} ${colorScheme}`;
    const { ctx: bctx, page, errors } = await open(ctx, {
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile ?? false,
      hasTouch: vp.hasTouch ?? false,
      colorScheme,
    });
    const check2 = async (label) => {
      const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, view: window.innerWidth }));
      check(ctx, overflow.doc <= overflow.view, `${label}: horizontal overflow (${overflow.doc} > ${overflow.view})`);

      const small = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll(".finder a, .finder button, .finder input, .finder label.toggle, .masthead a, .masthead button, .toc a")) {
          const style = getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || el.closest("[hidden]")) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          // The switch input is sized by its 44px label; check the label instead.
          if (el.matches(".toggle input")) continue;
          if (r.height < 44) out.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${[...el.classList].join(".")} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" height ${r.height.toFixed(1)}`);
        }
        return out;
      });
      for (const s of small) fail(ctx, `${label}: target under 44px: ${s}`);

      const tiny = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll(".entry__publisher, .chip, .tag")) {
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < 12) out.push(`${el.className} ${size}px`);
        }
        return [...new Set(out)];
      });
      for (const s of tiny) fail(ctx, `${label}: text under 12px: ${s}`);
    };
    await check2("closed");
    if (vp.name === "phone") {
      check(ctx, await page.locator("#filters-toggle").isVisible(), "filters toggle hidden on phone");
      await page.click("#filters-toggle");
      check(ctx, await page.locator('[data-nation="scotland"]').isVisible(), "filters panel did not open");
      await check2("filters open");
    }
    for (const e of await errors()) fail(ctx, e);
    await bctx.close();

    // Accessibility scan in a CSP-bypassing context so axe can be injected.
    if (axeSource) {
      const actx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, colorScheme, bypassCSP: true, reducedMotion: "reduce" });
      const apage = await actx.newPage();
      await apage.goto(base + "/");
      if (vp.name === "phone") await apage.click("#filters-toggle");
      await apage.addScriptTag({ content: axeSource });
      const result = await apage.evaluate(async () => {
        const r = await window.axe.run(document, { resultTypes: ["violations"] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")}${n.failureSummary ? ` (${n.failureSummary.split("\n").slice(1).join(" ").trim()})` : ""}`), count: v.nodes.length }));
      });
      for (const v of result) fail(`${ctx} axe`, `${v.id} [${v.impact}] ${v.help}: ${v.count} node(s), e.g. ${v.nodes.join("; ")}`);
      await actx.close();
    }
  }
}

// 3. Reduced motion disables the aurora animation.
{
  const ctx = "reduced motion";
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const { ctx: mctx, page, errors } = await open(ctx, { viewport: { width: 1280, height: 800 }, reducedMotion });
    const names = await page.$$eval(".aurora i", (els) => els.map((el) => getComputedStyle(el).animationName));
    if (reducedMotion === "reduce") check(ctx, names.length > 0 && names.every((n) => n === "none"), `aurora still animates: ${names.join(", ")}`);
    else check(ctx, names.some((n) => n !== "none"), `aurora does not animate without the preference: ${names.join(", ")}`);
    for (const e of await errors()) fail(ctx, e);
    await mctx.close();
  }
}

// 4. Promise tracker pages: every page loads cleanly, fits a phone and passes axe.
{
  const ctx = "promises";
  const res = await fetch(`${base}/promises`, { redirect: "manual" });
  check(ctx, res.status === 308 && res.headers.get("location") === "/promises/", `/promises did not redirect to /promises/ (${res.status} ${res.headers.get("location")})`);
  const index = await fetch(`${base}/promises/`).then((r) => r.text());
  const paths = ["/promises/", "/promises/method/", ...new Set([...index.matchAll(/href="(\/promises\/[a-z0-9-]+\/)"/g)].map((m) => m[1]))];
  check(ctx, paths.length > 10, `expected every pledge to be linked from /promises/, found ${paths.length}`);
  for (const path of paths) {
    for (const vp of [{ width: 390, height: 844, isMobile: true, hasTouch: true }, { width: 1280, height: 800 }]) {
      const colorScheme = path === "/promises/" || vp.width === 390 ? "dark" : "light";
      const label = `${ctx} ${path} ${vp.width} ${colorScheme}`;
      const { ctx: pctx, page, errors } = await open(label, { viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile ?? false, hasTouch: vp.hasTouch ?? false, colorScheme }, path);
      const overflow = await page.evaluate(() => [...document.querySelectorAll("main *")].filter((el) => !el.closest(".chart-scroll, .table-wrap") && el.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`));
      for (const o of overflow) fail(label, `element wider than the viewport: ${o}`);
      const tiny = await page.evaluate(() => [...new Set([...document.querySelectorAll("main p, main li, main td, main th, main dd, main dt, main .badge, main small")].filter((el) => el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12).map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).fontSize}`))]);
      for (const t of tiny) fail(label, `text under 12px: ${t}`);
      for (const e of await errors()) fail(label, e);
      await pctx.close();
      if (axeSource) {
        const actx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, colorScheme, bypassCSP: true, reducedMotion: "reduce" });
        const apage = await actx.newPage();
        await apage.goto(base + path);
        await apage.addScriptTag({ content: axeSource });
        const result = await apage.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id} [${v.impact}] ${v.help}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("; ")}`));
        for (const v of result) fail(`${label} axe`, v);
        await actx.close();
      }
    }
  }
}

await browser.close();
server.close();

if (failures.length) {
  console.error(`Directory browser check failed (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`Directory browser check passed${axeSource ? " (including axe-core)" : ""}.`);
