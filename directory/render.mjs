/**
 * Renders the public-data.org directory site: a static, dependency-free set of
 * files generated from app/lib/govDataDirectory.ts. Pure functions only; the
 * CLI in build.mjs writes the result to disk.
 *
 * The page works fully without JavaScript. The inline script only narrows the
 * visible list (search, nation, access and publisher filters) and adds the
 * optional Chromium-only glass refraction. No third-party requests, fonts,
 * analytics or cookies.
 *
 * The glass surfaces follow bilalgursen/liquid-glass
 * (MIT, Copyright (c) 2026 Bilal Abdullah Gürşen), ported to plain CSS and an
 * inline SVG displacement filter.
 */

import { createHash } from "node:crypto";

export const SITE_ORIGIN = "https://public-data.org";
export const SITE_NAME = "public-data.org";

const NATIONS = ["England", "Scotland", "Wales", "Northern Ireland"];
const POPULAR = ["house prices", "crime", "schools", "NHS waiting", "census", "company", "spending"];
const ACCESS_FILTERS = ["API", "Download", "Map", "Dashboard", "Request"];

// A UK-wide service also serves each nation; GB excludes Northern Ireland.
export const COVERS = {
  UK: NATIONS,
  GB: ["England", "Scotland", "Wales"],
  England: ["England"],
  "England and Wales": ["England", "Wales"],
  Scotland: ["Scotland"],
  Wales: ["Wales"],
  "Northern Ireland": ["Northern Ireland"],
};

// Everyday words readers type, mapped to words the directory uses. Applied in
// the browser as query expansion; the rendered list itself is never altered.
export const SYNONYMS = {
  nhs: ["health", "hospital"],
  doctor: ["health", "gp"],
  gp: ["health", "doctor"],
  hospital: ["health", "nhs"],
  police: ["crime", "policing"],
  crime: ["police", "justice"],
  school: ["education", "pupil"],
  university: ["higher education", "students"],
  jobs: ["employment", "labour", "work"],
  unemployment: ["labour", "employment"],
  wages: ["earnings", "pay"],
  salary: ["earnings", "pay"],
  inflation: ["prices", "cpi"],
  house: ["housing", "property"],
  home: ["housing", "property"],
  rent: ["housing", "rental"],
  property: ["housing", "land"],
  weather: ["climate", "met office"],
  flood: ["flooding", "environment agency"],
  pollution: ["air quality", "environment"],
  council: ["local authority", "local"],
  mp: ["parliament", "member"],
  vote: ["election", "elections"],
  law: ["legislation"],
  tax: ["hmrc", "revenue"],
  benefits: ["welfare", "dwp"],
  population: ["census", "people"],
  companies: ["company", "business"],
  money: ["spending", "finance", "economy"],
  roads: ["transport", "traffic"],
  trains: ["rail", "transport"],
  energy: ["electricity", "gas"],
  postcode: ["local", "area"],
  foi: ["freedom of information"],
  covid: ["coronavirus", "ukhsa"],
};

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const slug = (value) => value.toLowerCase().replaceAll(" ", "-");
const hostOf = (url) => new URL(url).hostname.replace(/^www\./, "");

// Category hues decorate only (rules, numbers, monograms); text stays ink.
const HUES = [168, 262, 32, 350, 205, 140, 290, 12, 190, 48, 228, 320, 100, 0];

function monogram(publisher) {
  const words = publisher.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !/^(of|and|the|for|uk)$/i.test(w));
  if (/^[A-Z0-9]{2,5}$/.test(publisher)) return publisher.slice(0, 3);
  return (words.slice(0, 2).map((w) => w[0]).join("") || publisher.slice(0, 2)).toUpperCase();
}

function renderEntry(entry, category) {
  const nations = COVERS[entry.coverage];
  if (!nations) throw new Error(`Unknown coverage for ${entry.id}: ${entry.coverage}`);
  const host = hostOf(entry.url);
  const search = [entry.name, entry.publisher, entry.description, entry.access.join(" "), entry.coverage, category.title, host].join(" ").toLowerCase();
  return `
          <li class="entry lg" data-entry="${escapeHtml(entry.id)}" data-nations="${escapeHtml(nations.map(slug).join(" "))}" data-access="${escapeHtml(entry.access.map(slug).join(" "))}" data-owner="${escapeHtml(entry.owner)}" data-search="${escapeHtml(search)}">
            <div class="entry__head">
              <span class="entry__mono" aria-hidden="true">${escapeHtml(monogram(entry.publisher))}</span>
              <div class="entry__title">
                <h3 class="entry__name"><a href="${escapeHtml(entry.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(entry.name)}<span class="sr-only"> (opens ${escapeHtml(host)} in a new tab)</span><span class="entry__arrow" aria-hidden="true">↗</span></a></h3>
                <p class="entry__publisher">${escapeHtml(entry.publisher)} <span class="entry__host">· ${escapeHtml(host)}</span></p>
              </div>
              ${entry.owner === "independent" ? '<span class="tag tag--independent" title="Built on public data by an independent organisation, not a public body">Independent tool</span>' : ""}
            </div>
            <p class="entry__desc">${escapeHtml(entry.description)}</p>
            <dl class="entry__meta">
              <div><dt>Covers</dt><dd>${escapeHtml(entry.coverage)}</dd></div>
              <div><dt>Access</dt><dd>${entry.access.map((a) => `<span class="chip chip--${slug(a)}">${escapeHtml(a)}</span>`).join("")}</dd></div>
            </dl>
          </li>`;
}

function renderCategory(category, index) {
  const number = String(index + 1).padStart(2, "0");
  const hue = HUES[index % HUES.length];
  return `
      <section class="category" id="${escapeHtml(category.id)}" data-category style="--hue:${hue}" aria-labelledby="h-${escapeHtml(category.id)}">
        <header class="category__head">
          <p class="category__num" aria-hidden="true">${number}</p>
          <div>
            <h2 id="h-${escapeHtml(category.id)}">${escapeHtml(category.title)}</h2>
            <p class="category__summary">${escapeHtml(category.summary)}</p>
          </div>
          <p class="category__count"><span data-category-count>${category.entries.length}</span> <span class="sr-only">sources</span></p>
        </header>
        <ul class="entries">${category.entries.map((e) => renderEntry(e, category)).join("")}
        </ul>
      </section>`;
}

const STYLES = `
/* Liquid-glass surfaces after bilalgursen/liquid-glass — MIT, Copyright (c) 2026 Bilal Abdullah Gürşen */
:root{color-scheme:light dark;
--bg:#eef1f6;--ink:#0d1321;--muted:#3f4a5c;--line:rgb(13 19 33/.12);--line-strong:#0d1321;--accent:#0b6e5a;--accent-2:#5b3fd1;--focus:#c2410c;
--tag:#fbe7b0;--tag-ink:#4a3606;--chip:rgb(255 255 255/.7);
--lg-tint:255 255 255;--lg-a:.86;--lg-line:rgb(255 255 255/.75);--lg-edge:rgb(13 19 33/.08);--lg-blur:14px;
--lg-shadow:0 10px 30px rgb(30 41 59/.08),0 22px 50px rgb(30 41 59/.06);
--aurora-1:#7dd3c0;--aurora-2:#a5b4fc;--aurora-3:#fcd38d;--aurora-4:#f9a8c4;--aurora-5:#93c5fd;
--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,"Times New Roman",serif;--sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#070a12;--ink:#eef1f7;--muted:#b4bccb;--line:rgb(255 255 255/.12);--line-strong:#eef1f7;--accent:#5fd6b8;--accent-2:#a99bff;--focus:#fb923c;
--tag:#4a3a10;--tag-ink:#fde8b0;--chip:rgb(255 255 255/.08);
--lg-tint:20 24 34;--lg-a:.84;--lg-line:rgb(255 255 255/.16);--lg-edge:rgb(0 0 0/.35);
--lg-shadow:0 10px 30px rgb(0 0 0/.35),0 22px 50px rgb(0 0 0/.3);
--aurora-1:#0f6b5a;--aurora-2:#3b2d8f;--aurora-3:#7a4a0c;--aurora-4:#7a1f48;--aurora-5:#1d4f8f}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:150px}
body{margin:0;background:var(--bg);color:var(--ink);font:400 1rem/1.6 var(--sans);min-height:100vh;overflow-x:hidden}
/* Aurora backdrop: the colour the glass refracts. Decorative, fixed, behind everything. */
.aurora{position:fixed;inset:-20vmax;z-index:-1;pointer-events:none;filter:blur(60px) saturate(1.2);opacity:.9}
.aurora i{position:absolute;width:55vmax;height:55vmax;border-radius:50%;mix-blend-mode:normal;opacity:.75;animation:drift 38s ease-in-out infinite alternate}
.aurora i:nth-child(1){background:var(--aurora-1);left:5%;top:0}
.aurora i:nth-child(2){background:var(--aurora-2);right:0;top:10%;animation-duration:46s;animation-delay:-12s}
.aurora i:nth-child(3){background:var(--aurora-3);left:30%;top:45%;width:40vmax;height:40vmax;animation-duration:52s;animation-delay:-20s}
.aurora i:nth-child(4){background:var(--aurora-4);right:15%;bottom:0;width:38vmax;height:38vmax;animation-duration:44s;animation-delay:-5s}
.aurora i:nth-child(5){background:var(--aurora-5);left:-5%;bottom:5%;width:42vmax;height:42vmax;animation-duration:58s;animation-delay:-30s}
@keyframes drift{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(6vmax,-4vmax,0) scale(1.08)}100%{transform:translate3d(-5vmax,5vmax,0) scale(.95)}}
.grain{position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.05;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
a{color:inherit}a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid var(--focus);outline-offset:3px;border-radius:6px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.skip{position:absolute;left:16px;top:-60px;background:var(--ink);color:var(--bg);padding:10px 14px;z-index:30;border-radius:12px}.skip:focus{top:12px}
.wrap{max-width:78rem;margin:0 auto;padding:0 16px}@media(min-width:48rem){.wrap{padding:0 32px}}
/* Glass primitive */
.lg{position:relative;color:var(--ink);background:linear-gradient(180deg,rgb(255 255 255/.32),rgb(255 255 255/0) 42%),rgb(var(--lg-tint)/var(--lg-a));border:1px solid var(--lg-line);
box-shadow:inset 0 1px 0 rgb(255 255 255/.6),inset 0 -1px 0 var(--lg-edge),inset 0 0 18px rgb(255 255 255/.12),var(--lg-shadow)}
@media (prefers-color-scheme:dark){.lg{background:linear-gradient(180deg,rgb(255 255 255/.09),rgb(255 255 255/0) 42%),rgb(var(--lg-tint)/var(--lg-a));box-shadow:inset 0 1px 0 rgb(255 255 255/.18),inset 0 -1px 0 var(--lg-edge),var(--lg-shadow)}}
@supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
.lg{-webkit-backdrop-filter:blur(var(--lg-blur)) saturate(1.6);backdrop-filter:blur(var(--lg-blur)) saturate(1.6)}
:root{--lg-a:.72}@media (prefers-color-scheme:dark){:root{--lg-a:.7}}}
.lg-refract .lg--refract{-webkit-backdrop-filter:url(#lg-bend) blur(var(--lg-blur)) saturate(1.6);backdrop-filter:url(#lg-bend) blur(var(--lg-blur)) saturate(1.6)}
/* Masthead */
.masthead{position:relative;z-index:20;padding:14px 0 0}
.masthead .bar{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:6px 8px 6px 18px;border-radius:999px}
.brand{display:inline-flex;align-items:center;gap:10px;font:600 1.05rem/1 var(--serif);letter-spacing:-.01em;text-decoration:none;min-height:44px}
.brand b{color:var(--accent);font-weight:600}
.brand__mark{display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:conic-gradient(from 200deg,var(--accent),var(--accent-2),#f59e0b,var(--accent));color:#fff;font:700 1rem/1 var(--serif);box-shadow:inset 0 1px 0 rgb(255 255 255/.5)}
.masthead nav{display:flex;gap:2px;flex-wrap:nowrap}.brand span{white-space:nowrap}@media(max-width:26rem){.masthead nav a{padding:0 10px}.masthead .bar{padding-left:12px}}
.masthead nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;font-size:.9rem;font-weight:500;color:var(--muted);text-decoration:none}
.masthead nav a:hover{color:var(--ink);background:rgb(var(--lg-tint)/.6)}
@media(max-width:34rem){.masthead nav a.opt{display:none}}
/* Hero */
.hero{padding:36px 0 24px}@media(min-width:48rem){.hero{padding:64px 0 36px}}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font:600 .75rem/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--ink);margin:0 0 22px;padding:9px 14px;border-radius:999px}
.eyebrow i{width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px rgb(11 110 90/.18)}
.hero h1{font:400 clamp(2.4rem,6.6vw,5rem)/1 var(--serif);letter-spacing:-.03em;margin:0;max-width:15ch;text-wrap:balance}
.hero h1 em{font-style:italic;background:linear-gradient(100deg,var(--accent) 10%,var(--accent-2) 60%,#c2410c);-webkit-background-clip:text;background-clip:text;color:transparent}
@media (prefers-contrast:more){.hero h1 em{background:none;color:var(--accent)}}
.lede{font-size:clamp(1.05rem,1.6vw,1.3rem);line-height:1.6;color:var(--muted);max-width:44rem;margin:24px 0 0}
.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:36px 0 0;padding:0;list-style:none;max-width:52rem}@media(min-width:40rem){.stats{grid-template-columns:repeat(4,minmax(0,1fr))}}
.stats li{padding:16px 18px;border-radius:22px}.stats b{display:block;font:400 2.3rem/1.05 var(--serif);letter-spacing:-.02em}.stats span{font-size:.85rem;color:var(--muted)}
.hero__cta{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0 0}
.btn{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 22px;border-radius:999px;font:600 .95rem/1 var(--sans);text-decoration:none;cursor:pointer;transition:transform .15s ease,filter .15s ease}
.btn:hover{filter:brightness(1.04)}.btn:active{transform:scale(.97)}
.btn--solid{background:var(--ink);color:var(--bg);border:1px solid var(--ink);box-shadow:0 10px 24px rgb(13 19 33/.18)}
/* Finder */
.finder{position:sticky;top:10px;z-index:15;margin:8px 0 0}
.finder__panel{display:grid;gap:10px;padding:12px;border-radius:26px}.finder__panel>*,.finder__row>*,.finder__filters>*,.finder__more>*{min-width:0}.seg{max-width:100%}
@media(min-width:60rem){.finder__panel{grid-template-columns:minmax(0,1fr) auto;align-items:center}}
.search{position:relative}
.search input{width:100%;min-height:50px;border:1px solid var(--line);background:rgb(var(--lg-tint)/.75);color:var(--ink);font:inherit;font-size:1.05rem;padding:0 92px 0 46px;border-radius:999px;-webkit-appearance:none;appearance:none;box-shadow:inset 0 1px 2px rgb(13 19 33/.06)}
.search input::-webkit-search-cancel-button{display:none}
.search input::placeholder{color:var(--muted);opacity:1}
.search>svg{position:absolute;left:16px;top:50%;transform:translateY(-50%);width:19px;height:19px;color:var(--muted)}
.search__end{position:absolute;right:6px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:4px}
.kbd{font:600 .75rem/1 var(--mono);padding:6px 8px;border-radius:8px;border:1px solid var(--line);color:var(--muted);background:rgb(var(--lg-tint)/.6)}
@media(pointer:coarse){.kbd{display:none}}
.clear{min-width:44px;min-height:44px;border:0;border-radius:999px;background:transparent;color:var(--muted);font-size:1.2rem;cursor:pointer}.clear:hover{color:var(--ink);background:rgb(var(--lg-tint)/.8)}
.seg{display:flex;flex-wrap:wrap;gap:4px;border:0;margin:0;padding:4px;border-radius:999px;background:rgb(var(--lg-tint)/.45);box-shadow:inset 0 1px 3px rgb(13 19 33/.08)}
.seg legend{float:left;font-size:.78rem;font-weight:600;color:var(--muted);margin:0 6px 0 8px;line-height:44px}
.pill{min-height:44px;padding:0 15px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--ink);font:500 .9rem var(--sans);cursor:pointer;transition:background .15s ease,transform .12s ease,box-shadow .15s ease}
.pill:hover{background:rgb(var(--lg-tint)/.7)}
.pill:active{transform:scale(.96)}
.pill[aria-pressed=true]{background:var(--ink);color:var(--bg);box-shadow:0 6px 16px rgb(13 19 33/.22),inset 0 1px 0 rgb(255 255 255/.25)}
.finder__more{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.finder__more .seg{border-radius:22px}
.toggle{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 14px 0 10px;border-radius:999px;cursor:pointer;font-size:.9rem;font-weight:500;user-select:none}
.toggle input{appearance:none;-webkit-appearance:none;width:42px;height:24px;margin:0;border-radius:999px;background:rgb(13 19 33/.18);position:relative;cursor:pointer;transition:background .2s ease;flex:none}
.toggle input::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0/.3);transition:transform .2s ease}
.toggle input:checked{background:var(--accent)}.toggle input:checked::after{transform:translateX(18px)}
@media (prefers-color-scheme:dark){.toggle input{background:rgb(255 255 255/.22)}}
.status{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:0;padding:0 8px;font-size:.88rem;color:var(--muted);min-height:28px}
.status__text{margin:0}
.reset{border:0;background:none;color:var(--accent);font:600 .88rem var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer;min-height:44px;padding:0 6px}
/* Section chips */
.toc{padding:28px 0 4px}.toc h2{font:600 .75rem/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:0 0 12px}
.toc ol{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.toc a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 8px 0 14px;border-radius:999px;text-decoration:none;font-size:.92rem;font-weight:500;transition:transform .15s ease}
.toc a:hover{transform:translateY(-1px)}
.toc a::before{content:"";width:9px;height:9px;border-radius:50%;background:hsl(var(--hue) 70% 45%)}
.toc a span{display:inline-grid;place-items:center;min-width:28px;height:28px;padding:0 6px;border-radius:999px;font:600 .78rem/1 var(--mono);background:rgb(13 19 33/.07);color:var(--muted)}
@media (prefers-color-scheme:dark){.toc a span{background:rgb(255 255 255/.1)}}
.toc li[data-empty] a{opacity:.55}
/* Categories */
.category{padding:52px 0 8px}
.category__head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 18px;align-items:start;padding:20px 0 0;margin-bottom:22px;border-top:2px solid var(--line-strong);position:relative}
.category__head::before{content:"";position:absolute;top:-2px;left:0;width:96px;height:2px;background:hsl(var(--hue) 70% 42%)}
.category__num{font:600 .8rem/2.6 var(--mono);color:hsl(var(--hue) 65% 32%);margin:0}
@media (prefers-color-scheme:dark){.category__num{color:hsl(var(--hue) 70% 72%)}}
.category h2{font:400 clamp(1.7rem,3.2vw,2.5rem)/1.12 var(--serif);letter-spacing:-.02em;margin:0}
.category__summary{margin:8px 0 0;color:var(--muted);max-width:44rem}
.category__count{font:400 1.7rem/1.3 var(--serif);color:var(--muted);margin:0;min-width:2ch;text-align:right}
.entries{list-style:none;margin:0;padding:0;display:grid;gap:14px}
@media(min-width:44rem){.entries{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(min-width:70rem){.entries{grid-template-columns:repeat(3,minmax(0,1fr))}}
.entry{padding:20px 20px 16px;display:flex;flex-direction:column;border-radius:24px;overflow:hidden;transition:transform .25s cubic-bezier(.2,.8,.2,1),box-shadow .25s ease}
.entry::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s ease;background:radial-gradient(240px circle at var(--mx,50%) var(--my,0%),rgb(255 255 255/.45),transparent 60%)}
@media (prefers-color-scheme:dark){.entry::after{background:radial-gradient(240px circle at var(--mx,50%) var(--my,0%),rgb(255 255 255/.08),transparent 60%)}}
.entry:hover{transform:translateY(-3px)}.entry:hover::after{opacity:1}
.entry:focus-within{box-shadow:0 0 0 3px var(--focus),var(--lg-shadow)}
.entry__head{display:flex;align-items:flex-start;gap:12px}
.entry__mono{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:14px;font:700 .78rem/1 var(--mono);letter-spacing:.02em;color:hsl(var(--hue) 70% 22%);background:linear-gradient(160deg,hsl(var(--hue) 80% 90%),hsl(var(--hue) 70% 80%));box-shadow:inset 0 1px 0 rgb(255 255 255/.7),0 4px 10px hsl(var(--hue) 50% 40%/.18)}
@media (prefers-color-scheme:dark){.entry__mono{color:hsl(var(--hue) 80% 88%);background:linear-gradient(160deg,hsl(var(--hue) 45% 32%),hsl(var(--hue) 50% 22%));box-shadow:inset 0 1px 0 rgb(255 255 255/.15)}}
.entry__title{flex:1;min-width:0}
.entry__name{font:600 1.1rem/1.3 var(--sans);letter-spacing:-.01em;margin:0;overflow-wrap:anywhere}
.entry__name a{text-decoration:none}
.entry__name a::before{content:"";position:absolute;inset:0;border-radius:inherit;z-index:1}
.entry__name a:focus-visible{outline:none}
.entry:hover .entry__name a{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.entry__arrow{display:inline-block;margin-left:5px;font-weight:400;color:var(--muted);transition:transform .2s ease}
.entry:hover .entry__arrow{transform:translate(2px,-2px);color:var(--accent)}
.entry__publisher{margin:4px 0 0;font:600 .75rem/1.4 var(--mono);letter-spacing:.05em;text-transform:uppercase;color:var(--muted);overflow-wrap:anywhere}.entry__host{text-transform:none;letter-spacing:0;font-weight:400}
.entry__desc{margin:14px 0 0;flex:1;color:var(--ink);font-size:.95rem}
.entry__meta{margin:16px 0 0;padding-top:12px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:6px 18px;font-size:.8rem;color:var(--muted)}
.entry__meta div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.entry__meta dt{font-weight:600}.entry__meta dd{margin:0;display:flex;flex-wrap:wrap;gap:4px}
.chip{border:1px solid var(--line);background:var(--chip);padding:2px 9px;border-radius:999px;font-size:.75rem;font-weight:500;color:var(--ink)}
.chip--api{border-color:hsl(262 60% 55%/.45);background:hsl(262 80% 96%/.9);color:#3b2690}
@media (prefers-color-scheme:dark){.chip--api{background:hsl(262 40% 25%/.8);color:#ddd6ff}}
.tag{position:relative;z-index:2;flex:none;font:600 .75rem/1 var(--sans);padding:6px 9px;border-radius:999px;letter-spacing:.02em}.tag--independent{background:var(--tag);color:var(--tag-ink)}
.empty{margin:40px 0;padding:28px;border-radius:24px}
.empty h2{font:400 1.6rem/1.2 var(--serif);margin:0 0 8px}.empty p{margin:0}
/* Guide and downloads */
.guide{margin:80px 0 0;padding:32px;border-radius:32px;display:grid;gap:24px}@media(min-width:56rem){.guide{grid-template-columns:1fr 2fr;padding:44px}}
.guide h2{font:400 clamp(1.8rem,3vw,2.4rem)/1.12 var(--serif);margin:0;letter-spacing:-.02em}.guide>div>p{color:var(--muted);margin:12px 0 0}
.guide ol{margin:0;padding:0;list-style:none;display:grid;gap:14px;counter-reset:g}
.guide li{counter-increment:g;display:grid;grid-template-columns:auto 1fr;gap:14px;color:var(--muted)}
.guide li::before{content:counter(g);display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--ink);color:var(--bg);font:600 .85rem/1 var(--mono)}
.guide strong{color:var(--ink)}
.data{margin:20px 0 0;padding:28px 32px;border-radius:28px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.data h2{font:400 1.5rem/1.2 var(--serif);margin:0}.data p{margin:4px 0 0;color:var(--muted);font-size:.92rem}
.data__links{display:flex;flex-wrap:wrap;gap:8px}
.data__links a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--line);background:rgb(var(--lg-tint)/.7);text-decoration:none;font:600 .9rem var(--mono)}
.data__links a:hover{border-color:var(--ink)}
.footer{margin-top:48px;padding:0 0 40px;font-size:.88rem;color:var(--muted)}
.footer .lg{padding:28px;border-radius:28px;display:grid;gap:14px}@media(min-width:56rem){.footer .lg{grid-template-columns:2fr 1fr}}
.footer p{margin:0;max-width:42rem}.footer a{color:var(--ink);font-weight:500}
.top{position:fixed;right:16px;bottom:16px;z-index:20;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;text-decoration:none;font-size:1.2rem;opacity:0;visibility:hidden;transform:translateY(10px);pointer-events:none;transition:opacity .25s ease,transform .25s ease,visibility 0s .25s}
.top.is-on{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .25s ease,transform .25s ease}
.popular{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:22px 0 0;padding:0;list-style:none;font-size:.88rem;color:var(--muted)}
.popular a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;text-decoration:none;color:var(--ink);font-weight:500}
.filters-toggle{display:none}
@media(max-width:59.99rem){.finder{top:6px}.finder__panel{gap:8px;padding:8px;border-radius:24px}.filters-toggle{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:rgb(var(--lg-tint)/.75);color:var(--ink);font:600 .9rem var(--sans);cursor:pointer}
.finder__row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}.finder__filters{display:grid;gap:8px}.js .finder__filters:not(.is-open){display:none}
.filters-toggle b{display:inline-grid;place-items:center;min-width:20px;height:20px;border-radius:999px;background:var(--ink);color:var(--bg);font:600 .72rem/1 var(--mono);padding:0 5px}
.seg{overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}.seg::-webkit-scrollbar{display:none}.pill{flex:none}.seg legend{display:none}}
@media(max-width:47.99rem){.toc ol{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:4px 16px 8px;scroll-snap-type:x proximity}.toc ol::-webkit-scrollbar{display:none}.toc li{flex:none;scroll-snap-align:start}}
@media(min-width:60rem){.finder__row,.finder__filters{display:contents}}
.note{font-size:.8rem;color:var(--muted);margin:0 8px}
[hidden]{display:none!important}
/* Preferences */
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation:none!important;transition:none!important}.entry:hover{transform:none}}
@media (prefers-reduced-transparency:reduce){.lg,.lg-refract .lg--refract{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgb(var(--lg-tint)/1)}.aurora{opacity:.35}}
@media (prefers-contrast:more){:root{--muted:var(--ink);--line:var(--ink)}.lg,.lg-refract .lg--refract{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgb(var(--lg-tint)/1);border:2px solid var(--ink);box-shadow:none}.aurora,.grain{display:none}}
@media (forced-colors:active){.lg{background:Canvas;color:CanvasText;border:1px solid CanvasText;box-shadow:none}.aurora,.grain{display:none}.pill[aria-pressed=true]{background:Highlight;color:HighlightText}}
@media print{.aurora,.grain,.finder,.toc,.top,.masthead nav{display:none!important}.lg{background:#fff;box-shadow:none;border:1px solid #999;-webkit-backdrop-filter:none;backdrop-filter:none}.entry{break-inside:avoid}}
`;

// Search script. Kept ES5 so it runs on old tablets; the list is usable without it.
const SCRIPT = `
(function(){
var $=function(s){return document.querySelector(s)},$$=function(s){return [].slice.call(document.querySelectorAll(s))};
var q=$("#q"),nationBtns=$$("[data-nation]"),accessBtns=$$("[data-access-filter]"),official=$("#official"),entries=$$("[data-entry]"),cats=$$("[data-category]"),
status=$("#status-text"),empty=$("#empty"),reset=$("#reset"),clear=$("#clear"),tocItems=$$("[data-toc]"),nation="all",access="any";
var SYN=__SYNONYMS__;
var vocab={};entries.forEach(function(el){el.dataset.search.split(/[^a-z0-9]+/).forEach(function(w){if(w.length>3)vocab[w]=1})});vocab=Object.keys(vocab);
function near(a,b){if(Math.abs(a.length-b.length)>1)return false;var i=0,j=0,e=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++e>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return e+(a.length-i)+(b.length-j)<=1}
function alts(t){var out=[t];if(t.length>4&&/s$/.test(t))out.push(t.slice(0,-1));(SYN[t]||SYN[t.replace(/s$/,"")]||[]).forEach(function(s){out.push(s)});if(t.length>=5)vocab.forEach(function(w){if(w!==t&&near(t,w))out.push(w)});return out}
function label(btns,attr,val){var b=btns.filter(function(x){return x.getAttribute(attr)===val})[0];return b?b.textContent:""}
function apply(){var raw=q.value.trim(),terms=raw.toLowerCase().split(/\\s+/).filter(Boolean).map(alts),shown=0,off=official.checked;
entries.forEach(function(el){var s=el.dataset.search,ok=(nation==="all"||(" "+el.dataset.nations+" ").indexOf(" "+nation+" ")>-1)&&(access==="any"||(" "+el.dataset.access+" ").indexOf(" "+access+" ")>-1)&&(!off||el.dataset.owner==="official")&&terms.every(function(a){return a.some(function(t){return s.indexOf(t)>-1})});el.hidden=!ok;if(ok)shown++});
cats.forEach(function(c){var n=c.querySelectorAll("[data-entry]:not([hidden])").length;c.hidden=n===0;c.querySelector("[data-category-count]").textContent=n;var t=$('[data-toc="'+c.id+'"]');if(t){t.querySelector("span").textContent=n;n?t.removeAttribute("data-empty"):t.setAttribute("data-empty","")}});
tocItems.forEach(function(li){var a=li.querySelector("a");if(li.hasAttribute("data-empty")){a.setAttribute("aria-disabled","true");a.tabIndex=-1}else{a.removeAttribute("aria-disabled");a.removeAttribute("tabindex")}});
empty.hidden=shown>0;$(".toc").hidden=shown===0;var fc=(nation!=="all")+(access!=="any")+off,fcEl=$("#filters-count");fcEl.textContent=fc;fcEl.hidden=!fc;var active=raw||nation!=="all"||access!=="any"||off;reset.hidden=!active;clear.hidden=!raw;
status.textContent=shown+(shown===1?" source":" sources")+(off?" from official publishers":"")+(nation==="all"?"":" covering "+label(nationBtns,"data-nation",nation))+(access==="any"?"":" offering "+label(accessBtns,"data-access-filter",access))+(raw?" matching \\u2018"+raw+"\\u2019":"")+".";
var u=new URL(location.href),p=u.searchParams;raw?p.set("q",raw):p.delete("q");nation!=="all"?p.set("nation",nation):p.delete("nation");access!=="any"?p.set("access",access):p.delete("access");off?p.set("official","1"):p.delete("official");try{history.replaceState(null,"",u)}catch(e){}}
function press(btns,attr,val){btns.forEach(function(x){x.setAttribute("aria-pressed",String(x.getAttribute(attr)===val))})}
nationBtns.forEach(function(b){b.addEventListener("click",function(){nation=b.dataset.nation;press(nationBtns,"data-nation",nation);apply()})});
accessBtns.forEach(function(b){b.addEventListener("click",function(){access=access===b.dataset.accessFilter?"any":b.dataset.accessFilter;press(accessBtns,"data-access-filter",access);apply()})});
official.addEventListener("change",apply);q.addEventListener("input",apply);
clear.addEventListener("click",function(){q.value="";apply();q.focus()});
reset.addEventListener("click",function(){q.value="";nation="all";access="any";official.checked=false;press(nationBtns,"data-nation","all");press(accessBtns,"data-access-filter","any");apply();q.focus()});
q.addEventListener("keydown",function(e){if(e.key==="Escape"&&q.value){e.preventDefault();q.value="";apply()}});
document.addEventListener("keydown",function(e){var t=document.activeElement;if(e.key==="/"&&!e.metaKey&&!e.ctrlKey&&t!==q&&!/input|textarea|select/i.test(t.tagName)&&!t.isContentEditable){e.preventDefault();q.focus();q.select()}});
tocItems.forEach(function(li){li.querySelector("a").addEventListener("click",function(e){if(li.hasAttribute("data-empty"))e.preventDefault()})});
var p=new URLSearchParams(location.search);if(p.get("q"))q.value=p.get("q");
var pn=p.get("nation");if(pn&&nationBtns.some(function(b){return b.dataset.nation===pn})){nation=pn;press(nationBtns,"data-nation",pn)}
var pa=p.get("access");if(pa&&accessBtns.some(function(b){return b.dataset.accessFilter===pa})){access=pa;press(accessBtns,"data-access-filter",pa)}
if(p.get("official")==="1")official.checked=true;
document.documentElement.classList.add("js");$("#finder").hidden=false;
var ft=$("#filters-toggle"),fl=$("#filters");ft.addEventListener("click",function(){var o=ft.getAttribute("aria-expanded")!=="true";ft.setAttribute("aria-expanded",String(o));fl.classList.toggle("is-open",o)});if(q.value||pn||pa||official.checked)apply();
var top=$("#top");if(top&&window.addEventListener){var tick=false;window.addEventListener("scroll",function(){if(tick)return;tick=true;requestAnimationFrame(function(){top.classList.toggle("is-on",window.scrollY>900);tick=false})},{passive:true})}
var mm=window.matchMedia;if(mm&&mm("(hover:hover) and (pointer:fine)").matches&&!mm("(prefers-reduced-motion:reduce)").matches){entries.forEach(function(el){el.addEventListener("pointermove",function(e){var r=el.getBoundingClientRect();el.style.setProperty("--mx",(e.clientX-r.left)+"px");el.style.setProperty("--my",(e.clientY-r.top)+"px")})})}
/* Chromium-only refraction: bake a rim displacement map (port of liquid-glass refractionMap.ts). */
try{var ua=navigator.userAgentData,chromium=ua&&ua.brands&&ua.brands.some(function(b){return /Chromium/.test(b.brand)});
if(chromium&&!(mm&&mm("(prefers-reduced-transparency:reduce),(prefers-contrast:more)").matches)){var N=96,c=document.createElement("canvas");c.width=c.height=N;var x=c.getContext("2d"),im=x.createImageData(N,N),R=.22;
function ss(a,b,t){t=Math.min(Math.max((t-a)/(b-a),0),1);return t*t*(3-2*t)}
for(var j=0;j<N;j++)for(var i=0;i<N;i++){var px=(i+.5)/N-.5,py=(j+.5)/N-.5,dx=Math.abs(px)-(.5-R),dy=Math.abs(py)-(.5-R),d=Math.hypot(Math.max(dx,0),Math.max(dy,0))+Math.min(Math.max(dx,dy),0)-R,ratio=Math.min(Math.max(1-Math.abs(d)/.5,0),1),k=Math.pow(ratio,8)*ss(.03,-.01,d)*.5,len=Math.hypot(px,py)||1e-4,o=(j*N+i)*4;im.data[o]=Math.round((.5-px/len*k)*255);im.data[o+1]=Math.round((.5-py/len*k)*255);im.data[o+2]=128;im.data[o+3]=255}
x.putImageData(im,0,0);$("#lg-map").setAttribute("href",c.toDataURL());document.documentElement.classList.add("lg-refract")}}catch(e){}
})();
`;

const GLASS_FILTER = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><filter id="lg-bend" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage id="lg-map" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b6e5a"/><stop offset=".6" stop-color="#5b3fd1"/><stop offset="1" stop-color="#d97706"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#g)"/><text x="16" y="23" font-family="Georgia,serif" font-size="20" fill="white" text-anchor="middle">p</text></svg>`;

function jsonLd(value) {
  // Escape "<" so data can never close the script element.
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

export function page({ title, description, path, body, script = "", structuredData = null, noindex = false, styles = "" }) {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE_ORIGIN}${path}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="en_GB">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${SITE_ORIGIN}${path}">
<meta property="og:image" content="${SITE_ORIGIN}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="public-data.org — the directory of UK government data">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#eef1f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#070a12" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${structuredData ? `<script type="application/ld+json">${jsonLd(structuredData)}</script>\n` : ""}<style>${STYLES}${styles}</style>
</head>
<body>
<div class="aurora" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="grain" aria-hidden="true"></div>
${GLASS_FILTER}
<a class="skip" href="#main">Skip to the directory</a>
<header class="masthead"><div class="wrap"><div class="bar lg lg--refract">
  <a class="brand" href="/"><span class="brand__mark" aria-hidden="true">p</span><span>public-data<b>.org</b></span></a>
  <nav aria-label="Site"><a href="/#directory">Directory</a><a href="/promises/">Promises</a><a class="opt" href="/#how-to-use">How to use it</a><a class="opt" href="/#data">Get the list</a></nav>
</div></div></header>
${body}
<footer class="footer"><div class="wrap"><div class="lg">
  <p>public-data.org is an independent directory. It is not a government website and is not affiliated with any publisher listed. Every link goes to the publisher's own service; we do not copy, host or alter their data.</p>
  <p>Spotted a broken link or a missing source? <a href="https://github.com/wilfgrainger/gov-pulse/issues/new?title=Directory%3A%20" rel="noopener noreferrer">Tell us on GitHub</a>.</p>
</div></div></footer>
${script ? `<script>${script}</script>` : ""}
</body>
</html>
`;
}

function structuredHome(categories, description) {
  const entries = categories.flatMap((c) => c.entries);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: SITE_NAME,
        description,
        inLanguage: "en-GB",
        potentialAction: { "@type": "SearchAction", target: `${SITE_ORIGIN}/?q={search_term_string}`, "query-input": "required name=search_term_string" },
      },
      {
        "@type": "ItemList",
        name: "Where to find UK government data",
        numberOfItems: entries.length,
        itemListElement: entries.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.name, url: e.url })),
      },
    ],
  };
}

export function renderHome(categories) {
  const entries = categories.flatMap((c) => c.entries);
  const official = entries.filter((e) => e.owner === "official").length;
  const publishers = new Set(entries.map((e) => e.publisher)).size;
  const apis = entries.filter((e) => e.access.includes("API")).length;
  const title = "public-data.org — The directory of UK government data";
  const description = `Where to find UK government data: ${official} official sources from ${publishers} publishers, covering national statistics, your local area, health, schools, crime, money, Parliament and your right to ask for more.`;
  const accessCounts = Object.fromEntries(ACCESS_FILTERS.map((a) => [a, entries.filter((e) => e.access.includes(a)).length]));

  const body = `
<main id="main">
  <section class="hero"><div class="wrap">
    <p class="eyebrow lg"><i aria-hidden="true"></i>The UK public data directory</p>
    <h1>Every official route to <em>UK public data</em>, in one place.</h1>
    <p class="lede">A curated, plain-English index of where government data actually lives — national statistics, devolved governments, your local area, public services, Parliament and the law — and how to ask for what isn't published.</p>
    <ul class="stats" aria-label="Directory at a glance">
      <li class="lg"><b>${official}</b><span>official sources</span></li>
      <li class="lg"><b>${publishers}</b><span>publishers</span></li>
      <li class="lg"><b>${apis}</b><span>with an API</span></li>
      <li class="lg"><b>4</b><span>nations covered</span></li>
    </ul>
    <p class="hero__cta"><a class="btn btn--solid" href="#directory">Browse ${categories.length} topics</a><a class="btn lg" href="#how-to-use">Before you reuse a figure</a></p>
    <ul class="popular" aria-label="Popular searches"><li>Popular:</li>${POPULAR.map((t) => `<li><a class="lg" href="/?q=${encodeURIComponent(t)}#directory">${escapeHtml(t)}</a></li>`).join("")}</ul>
  </div></section>

  <div class="finder" id="finder" hidden><div class="wrap"><div class="finder__panel lg lg--refract" role="search" aria-label="Filter the directory">
    <div class="finder__row"><div class="search">
      <label class="sr-only" for="q">Search the directory</label>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-describedby="status-text" placeholder="Search ${entries.length} sources">
      <span class="search__end"><button class="clear" id="clear" type="button" aria-label="Clear search" hidden>×</button><kbd class="kbd" aria-hidden="true" title="Press / to search">/</kbd></span>
    </div><button class="filters-toggle" id="filters-toggle" type="button" aria-expanded="false" aria-controls="filters">Filters <b id="filters-count" hidden>0</b></button></div>
    <div class="finder__filters" id="filters">
    <fieldset class="seg" aria-describedby="nation-note">
      <legend>Where</legend>
      <button class="pill" type="button" data-nation="all" aria-pressed="true">All</button>
      ${NATIONS.map((n) => `<button class="pill" type="button" data-nation="${slug(n)}" aria-pressed="false">${n}</button>`).join("")}
    </fieldset>
    <div class="finder__more">
      <fieldset class="seg">
        <legend>Offers</legend>
        ${ACCESS_FILTERS.map((a) => `<button class="pill" type="button" data-access-filter="${slug(a)}" aria-pressed="false" title="${accessCounts[a]} sources">${a}</button>`).join("")}
      </fieldset>
      <label class="toggle lg"><input type="checkbox" id="official" role="switch"> Official publishers only</label>
      <p class="note" id="nation-note">A nation includes UK-wide and GB-wide sources that serve it.</p>
    </div>
    </div>
    <div class="status"><p class="status__text" id="status-text" role="status" aria-live="polite">${entries.length} sources: ${official} official, ${entries.length - official} independent.</p><button class="reset" id="reset" type="button" hidden>Reset filters</button></div>
  </div></div></div>

  <div class="wrap" id="directory">
    <nav class="toc" aria-labelledby="toc-h"><h2 id="toc-h">Jump to a topic</h2><ol>
      ${categories.map((c, i) => `<li data-toc="${escapeHtml(c.id)}" style="--hue:${HUES[i % HUES.length]}"><a class="lg" href="#${escapeHtml(c.id)}">${escapeHtml(c.title)}<span>${c.entries.length}</span></a></li>`).join("")}
    </ol></nav>
    <div class="empty lg" id="empty" hidden><h2>Nothing matches that yet.</h2><p>Try a broader word or reset the filters, start with <a href="https://www.data.gov.uk/" rel="noopener noreferrer">data.gov.uk</a>, or <a href="https://www.gov.uk/make-a-freedom-of-information-request" rel="noopener noreferrer">make a freedom of information request</a>.</p></div>
    ${categories.map(renderCategory).join("")}

    <section class="guide lg" id="how-to-use" aria-labelledby="h-guide">
      <div><h2 id="h-guide">Before you reuse a figure</h2><p>Five checks that stop most mistakes with official numbers.</p></div>
      <ol>
        <li><span><strong>Check the licence.</strong> Most government data is under the Open Government Licence, but not all of it — the publisher's page says which.</span></li>
        <li><span><strong>Check the geography.</strong> England-only, England and Wales, Great Britain and UK figures are not interchangeable.</span></li>
        <li><span><strong>Check the period and the version.</strong> Statistics are revised; note the publication date of the release you use.</span></li>
        <li><span><strong>Prefer the producer.</strong> Cite the organisation that collected the data, not a site that republished it — including this one.</span></li>
        <li><span><strong>Can't find it?</strong> Public authorities must answer freedom of information requests for recorded information; Scotland has its own law and commissioner.</span></li>
      </ol>
    </section>

    <section class="data lg" id="data" aria-labelledby="h-data">
      <div><h2 id="h-data">Take the list with you</h2><p>The whole directory as open data: every source, publisher, link, coverage and access route.</p></div>
      <p class="data__links"><a href="/directory.json" download>JSON</a><a href="/directory.csv" download>CSV</a></p>
    </section>
  </div>
<a class="top lg" id="top" href="#main" aria-label="Back to top">↑</a>
</main>`;

  return page({ title, description, path: "/", body, script: SCRIPT.replace("__SYNONYMS__", JSON.stringify(SYNONYMS)), structuredData: structuredHome(categories, description) });
}

export function renderNotFound() {
  const body = `
<main id="main"><section class="hero"><div class="wrap">
  <p class="eyebrow lg"><i aria-hidden="true"></i>Not found</p>
  <h1>That page isn't here.</h1>
  <p class="lede">public-data.org is now a directory of UK government data.</p>
  <p class="hero__cta"><a class="btn btn--solid" href="/">Browse the directory</a></p>
</div></section></main>`;
  return page({ title: "Page not found — public-data.org", description: "Page not found.", path: "/404", body, noindex: true });
}

function csvCell(value) {
  const text = String(value);
  // Quote everything; neutralise spreadsheet formula prefixes.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function renderData(categories) {
  const rows = categories.flatMap((c) => c.entries.map((e) => ({ category: c.title, categoryId: c.id, ...e, nations: COVERS[e.coverage] })));
  const json = JSON.stringify({
    name: "public-data.org directory of UK government data",
    url: `${SITE_ORIGIN}/`,
    note: "Signposting only. Each URL is the publisher's own service; check its licence before reuse.",
    count: rows.length,
    entries: rows.map(({ categoryId, category, id, name, publisher, url, description, coverage, nations, access, owner }) => ({ id, name, publisher, url, description, category, categoryId, coverage, nations, access, owner })),
  }, null, 2);
  const head = ["id", "name", "publisher", "url", "description", "category", "coverage", "access", "owner"];
  const csv = [head.join(","), ...rows.map((r) => [r.id, r.name, r.publisher, r.url, r.description, r.category, r.coverage, r.access.join("; "), r.owner].map(csvCell).join(","))].join("\r\n") + "\r\n";
  return { json: `${json}\n`, csv };
}

// CSP hashes for every inline executable script, so script-src needs no 'unsafe-inline'.
export function scriptHashes(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
}

export function renderSite(categories, extra = { files: {}, paths: [] }) {
  const data = renderData(categories);
  const home = renderHome(categories);
  const hashes = scriptHashes(home).join(" ");
  return {
    "index.html": home,
    ...extra.files,
    "404.html": renderNotFound(),
    "favicon.svg": FAVICON_SVG,
    "directory.json": data.json,
    "directory.csv": data.csv,
    "robots.txt": `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
    "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_ORIGIN}/</loc><changefreq>monthly</changefreq></url>${(extra.paths ?? []).map((p) => `<url><loc>${SITE_ORIGIN}${escapeHtml(p)}</loc><changefreq>weekly</changefreq></url>`).join("")}</urlset>\n`,
    // Old evidence-site paths and the directory alias land on the directory.
    _redirects: "/find-data / 301\n/find-data/ / 301\n/sources / 302\n/sources/ / 302\n",
    _headers: [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  X-Frame-Options: DENY",
      "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "  Cross-Origin-Opener-Policy: same-origin",
      "  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()",
      `  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src ${hashes}; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      "",
    ].join("\n"),
  };
}
