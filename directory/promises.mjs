/**
 * Renders the promise tracker pages for public-data.org from the pledge
 * register (pledges/) and its official observations. Static HTML with no
 * script: statuses are computed at build time by scripts/lib/pledge-status.mjs
 * and every number shown links to its official source.
 */
import { computeStatus, requiredAt, STATUS_LABELS, summarise } from "../scripts/lib/pledge-status.mjs";
import { escapeHtml as e, page, SITE_ORIGIN } from "./render.mjs";

const STATUS_ORDER = ["achieved", "on-track", "off-track", "missed", "too-early", "not-yet", "unavailable", "not-measurable"];
const TYPE_LABELS = { measurable: "Measurable", action: "Action", vague: "Too vague to test" };
const TRAJECTORY_TEXT = {
  linear: "On track means at or beyond a straight line drawn from the baseline to the target at the deadline.",
  none: "Judged at the deadline only: the target can legitimately be reached late in the period.",
  "each-period": "Every published period must meet the target on its own.",
};

const STYLES = `
figure.panel{margin:0}.unit{margin:-8px 0 8px;font-size:.85rem;color:var(--muted)}.pt-hero .eyebrow{flex-wrap:wrap;max-width:100%;line-height:1.4;overflow-wrap:anywhere}
.pt-hero{padding:40px 0 20px}.pt-hero h1{font:400 clamp(2.2rem,6vw,4.4rem)/1.02 var(--serif);letter-spacing:-.03em;margin:0;max-width:18ch}
.crumbs{font-size:.88rem;color:var(--muted);margin:0 0 18px}.crumbs a{color:var(--ink)}
.counts{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0 0;padding:0;list-style:none}
.counts li{display:flex;align-items:center;gap:10px;padding:10px 16px;border-radius:18px}
.counts b{font:400 1.8rem/1 var(--serif)}.counts span{font-size:.85rem;color:var(--muted)}
.badge{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;font:600 .82rem/1 var(--sans);background:var(--chip);border:1px solid var(--line);color:var(--ink);white-space:nowrap}
.badge::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--st)}
.route-direct{--st:#b91c1c}.route-indirect{--st:#ca8a04}.st-achieved{--st:#15803d}.st-on-track{--st:#0d9488}.st-off-track{--st:#ea580c}.st-missed{--st:#b91c1c}.st-too-early{--st:#64748b}.st-not-yet{--st:#ca8a04}.st-unavailable{--st:#94a3b8}.st-not-measurable{--st:#7c3aed}
.provisional{margin:18px 0 0;padding:14px 18px;border-radius:18px;font-size:.92rem;border-left:4px solid #ca8a04}
.group{padding:40px 0 0}.group h2{font:400 clamp(1.5rem,3vw,2.1rem)/1.15 var(--serif);margin:0 0 6px;display:flex;align-items:center;gap:12px}
.group>p{margin:0 0 18px;color:var(--muted)}
.cards{list-style:none;margin:0;padding:0;display:grid;gap:14px}@media(min-width:44rem){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(min-width:70rem){.cards{grid-template-columns:repeat(3,minmax(0,1fr))}}
.pcard{padding:20px;border-radius:22px;display:flex;flex-direction:column;gap:10px}
.pcard h3{font:600 1.08rem/1.3 var(--sans);margin:0}.pcard h3 a{text-decoration:none}.pcard h3 a::before{content:"";position:absolute;inset:0;border-radius:inherit}
.pcard:hover h3 a{text-decoration:underline;text-underline-offset:4px}.pcard:focus-within{box-shadow:0 0 0 3px var(--focus),var(--lg-shadow)}
.pcard p{margin:0;font-size:.9rem;color:var(--muted)}.pcard .meta{font:600 .75rem/1.4 var(--mono);letter-spacing:.04em;text-transform:uppercase}
.pledge{display:grid;gap:18px;padding:8px 0 0}.pledge>*{min-width:0}.quote,.panel{overflow-wrap:anywhere}
.quote{margin:0;padding:24px 28px;border-radius:24px;font:400 clamp(1.15rem,2vw,1.45rem)/1.5 var(--serif)}
.quote footer{margin-top:12px;font:500 .85rem/1.4 var(--sans);color:var(--muted)}
.panel{padding:24px 28px;border-radius:24px}.panel h2{font:400 1.5rem/1.2 var(--serif);margin:0 0 14px}
.facts{display:grid;gap:10px 24px;margin:0}@media(min-width:48rem){.facts{grid-template-columns:12rem 1fr}}
.facts dt{font-weight:600;font-size:.9rem}.facts dd{margin:0;color:var(--muted)}
.status-line{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:18px 0 0}.status-line p{margin:0;color:var(--muted);max-width:50rem}
.chart-scroll{overflow-x:auto}.chart{width:100%;min-width:640px;height:auto;display:block;color:var(--ink)}.chart text{font:14px var(--sans);fill:currentColor}
.chart .grid{stroke:var(--line)}.chart .target{stroke:#0d9488;stroke-dasharray:6 5}.chart .path{stroke:var(--muted);stroke-dasharray:2 4}
.chart .series{stroke:var(--accent-2);fill:none;stroke-width:2.5}.chart .pt{fill:var(--accent-2)}.chart .deadline{stroke:var(--muted);stroke-dasharray:4 4}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;margin:10px 0 0;padding:0;list-style:none;font-size:.85rem;color:var(--muted)}
.legend i{display:inline-block;width:22px;height:0;border-top:2px solid;vertical-align:middle;margin-right:6px}
.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{font-weight:600}td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.timeline{list-style:none;margin:0;padding:0;display:grid;gap:12px}.timeline li{display:grid;grid-template-columns:7.5rem 1fr;gap:12px}.timeline time{font:600 .85rem/1.6 var(--mono);color:var(--muted)}
.method h2{font:400 1.6rem/1.2 var(--serif);margin:32px 0 10px}.method p,.method li{color:var(--muted);max-width:48rem}.method strong{color:var(--ink)}
`;

const docShort = (doc) => (doc.kind.includes("manifesto") ? `${doc.author} manifesto ${doc.published.slice(0, 4)}` : doc.title);

// Units are shown once beside each chart and table, so values carry only % or £.
export function formatValue(value, unit = "") {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Not available";
  const a = Math.abs(value);
  const n = a >= 1000 ? Math.round(a).toLocaleString("en-GB") : (Math.round(a * 10) / 10).toLocaleString("en-GB", { maximumFractionDigits: 1 });
  const sign = value < 0 ? "−" : "";
  if (/^(percent|%)/i.test(unit)) return `${sign}${n}%`;
  if (/^(£|gbp|pounds)/i.test(unit)) return `${sign}£${n}`;
  return `${sign}${n}`;
}

function badge(status) {
  return `<span class="badge st-${status}">${e(STATUS_LABELS[status])}</span>`;
}

function niceTicks(min, max, count = 4) {
  const span = max - min || Math.abs(max) || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? 10 * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}

/** Inline SVG of the official series against the target and, for linear tests, the required path. */
export function renderChart(pledge, obs, unit) {
  const test = pledge.test;
  const points = (obs?.points ?? []).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!points.length) return "";
  const W = 720, H = 300, L = 84, R = 20, T = 20, B = 36;
  const t = (d) => Date.parse(`${d}T00:00:00Z`);
  const x0 = Math.min(t(obs.baselineDate), t(points[0].date));
  const x1 = Math.max(t(test.deadline.date), t(points.at(-1).date));
  const ys = points.map((p) => p.value);
  const baseline = test.baseline?.value;
  const tv = test.target?.value;
  if (typeof baseline === "number") ys.push(baseline);
  if (typeof tv === "number") ys.push(tv);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0 || Math.abs(y1) || 1) * 0.1;
  y0 -= pad; y1 += pad;
  const ticks = niceTicks(y0, y1);
  y0 = Math.min(y0, ticks[0]); y1 = Math.max(y1, ticks.at(-1));
  const X = (d) => L + ((t(d) - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const years = [];
  for (let y = new Date(x0).getUTCFullYear(); y <= new Date(x1).getUTCFullYear(); y++) if (t(`${y}-01-01`) >= x0 && t(`${y}-01-01`) <= x1) years.push(y);
  const parts = [];
  for (const v of ticks) parts.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${e(formatValue(v, unit))}</text>`);
  for (const y of years) parts.push(`<text x="${X(`${y}-01-01`).toFixed(1)}" y="${H - 12}" text-anchor="middle">${y}</text>`);
  parts.push(`<line class="deadline" x1="${X(test.deadline.date).toFixed(1)}" x2="${X(test.deadline.date).toFixed(1)}" y1="${T}" y2="${H - B}"/>`);
  if (typeof tv === "number") parts.push(`<line class="target" x1="${L}" x2="${W - R}" y1="${Y(tv).toFixed(1)}" y2="${Y(tv).toFixed(1)}"/>`);
  if (test.trajectory === "linear" && typeof baseline === "number" && typeof tv === "number") {
    const end = requiredAt(test, obs.baselineDate, test.deadline.date);
    parts.push(`<line class="path" x1="${X(obs.baselineDate).toFixed(1)}" y1="${Y(baseline).toFixed(1)}" x2="${X(test.deadline.date).toFixed(1)}" y2="${Y(end).toFixed(1)}"/>`);
  }
  const line = points.map((p) => `${X(p.date).toFixed(1)},${Y(p.value).toFixed(1)}`).join(" ");
  parts.push(`<polyline class="series" points="${line}"/>`);
  for (const p of points) parts.push(`<circle class="pt" cx="${X(p.date).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="${p === points.at(-1) ? 5 : 3}"/>`);
  const last = points.at(-1);
  const desc = `${test.metric}. ${points.length} official figures from ${points[0].period} to ${last.period}; latest ${formatValue(last.value, unit)}. Target: ${test.target.description} by ${test.deadline.date}.`;
  return `<figure class="panel lg"><h2>The numbers</h2><p class="unit">Unit: ${e(unit)}</p>
<div class="chart-scroll" tabindex="0" role="group" aria-label="Chart, scrolls sideways on small screens"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="chart-t chart-d"><title id="chart-t">${e(test.metric)}</title><desc id="chart-d">${e(desc)}</desc>${parts.join("")}</svg></div>
<ul class="legend"><li><i style="border-color:var(--accent-2)"></i>Official figures</li>${typeof tv === "number" ? '<li><i style="border-color:#0d9488;border-top-style:dashed"></i>Target</li>' : ""}${test.trajectory === "linear" ? '<li><i style="border-color:var(--muted);border-top-style:dotted"></i>Required straight path</li>' : ""}<li><i style="border-color:var(--muted);border-top-style:dashed"></i>Deadline</li></ul></figure>`;
}

function renderTable(obs, unit) {
  const points = (obs?.points ?? []).slice().sort((a, b) => b.date.localeCompare(a.date));
  if (!points.length) return "";
  const revised = points.some((p) => typeof p.firstValue === "number");
  return `<section class="panel lg" aria-labelledby="h-table"><h2 id="h-table">Every figure we use</h2><div class="table-wrap" tabindex="0" role="region" aria-label="Table of figures, scrolls sideways on small screens"><table>
<thead><tr><th scope="col">Period</th><th scope="col">Value <small>(${e(unit)})</small></th>${revised ? '<th scope="col">First published as</th>' : ""}<th scope="col">Published</th><th scope="col">Source</th></tr></thead><tbody>
${points.map((p) => `<tr><td>${e(p.period)}${p.note ? `<br><small>${e(p.note)}</small>` : ""}</td><td class="num">${e(formatValue(p.value, unit))}</td>${revised ? `<td class="num">${typeof p.firstValue === "number" ? e(formatValue(p.firstValue, unit)) : "—"}</td>` : ""}<td class="num">${e(p.published)}</td><td><a href="${e(p.source)}" rel="noopener noreferrer">${e(new URL(p.source).hostname.replace(/^www\./, ""))}</a></td></tr>`).join("\n")}
</tbody></table></div>${obs.notes ? `<p>${e(obs.notes)}</p>` : ""}</section>`;
}

function renderTest(pledge) {
  const test = pledge.test;
  if (pledge.type === "vague") return `<section class="panel lg" aria-labelledby="h-test"><h2 id="h-test">Why it can't be tested</h2><p>${e(test.whyUntestable)}</p>${test.couldBecomeTestable ? `<p><strong>What would make it testable:</strong> ${e(test.couldBecomeTestable)}</p>` : ""}</section>`;
  if (pledge.type === "action") return `<section class="panel lg" aria-labelledby="h-test"><h2 id="h-test">The test</h2><dl class="facts"><dt>Done when</dt><dd>${e(test.doneWhen)}</dd><dt>Evidence</dt><dd>${e(test.evidence)}</dd>${test.notes || test.note ? `<dt>Notes</dt><dd>${e(test.notes ?? test.note)}</dd>` : ""}</dl></section>`;
  const unit = test.series.unit;
  const b = test.baseline;
  const baseline = typeof b.value === "number"
    ? `${e(formatValue(b.value, unit))} (${e(b.period)}, published ${e(b.published)}) · <a href="${e(b.source)}" rel="noopener noreferrer">source</a>${b.note ? `<br><small>${e(b.note)}</small>` : ""}`
    : `Not confirmed (${e(b.period)}). ${e(b.note ?? "")}`;
  return `<section class="panel lg" aria-labelledby="h-test"><h2 id="h-test">The test</h2><dl class="facts">
<dt>Measure</dt><dd>${e(test.metric)}</dd>
<dt>Official series</dt><dd><a href="${e(test.series.url)}" rel="noopener noreferrer">${e(test.series.title)}</a> · ${e(test.series.publisher)} · ${e(test.series.frequency)} · ${e(test.series.geography)}</dd>
<dt>Baseline</dt><dd>${baseline}</dd>
<dt>Target</dt><dd>${e(test.target.description)}</dd>
<dt>Deadline</dt><dd>${e(test.deadline.date)} · ${e(test.deadline.basis)}</dd>
<dt>How it's judged</dt><dd>${e(TRAJECTORY_TEXT[test.trajectory])}</dd>
<dt>Why this measure</dt><dd>${e(test.rationale)}</dd>
${test.alternatives.length ? `<dt>Other fair measures</dt><dd><ul>${test.alternatives.map((a) => `<li><strong>${e(a.metric)}</strong>: ${e(a.whyNotChosen)}</li>`).join("")}</ul></dd>` : ""}
</dl></section>`;
}

function renderEvents(obs) {
  const events = (obs?.events ?? []).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!events.length) return "";
  return `<section class="panel lg" aria-labelledby="h-events"><h2 id="h-events">What has happened</h2><ol class="timeline">${events.map((ev) => `<li><time datetime="${e(ev.date)}">${e(ev.date)}</time><span>${e(ev.description)} <a href="${e(ev.evidence)}" rel="noopener noreferrer">Evidence</a></span></li>`).join("")}</ol>${obs.notes ? `<p>${e(obs.notes)}</p>` : ""}</section>`;
}

function renderDecisions(pledge) {
  if (!pledge.decisions?.length) return "";
  return `<section class="panel lg" aria-labelledby="h-dec"><h2 id="h-dec">Editorial rulings</h2><p>Where the promise's wording left a choice, the ruling is recorded here with its date, before or alongside the figures it affects.</p><dl class="facts">${pledge.decisions.map((d) => `<dt>${e(d.question)}</dt><dd>${e(d.decision)} <small>(${e(d.on)})</small></dd>`).join("")}</dl></section>`;
}

function renderChanges(obs) {
  const changes = (obs?.changes ?? []).slice().sort((a, b) => a.effective.localeCompare(b.effective));
  if (!changes.length) return "";
  return `<section class="panel lg" aria-labelledby="h-changes"><h2 id="h-changes">What changed for working people</h2>
<p>Every tax change since 4 July 2024 that reaches working people's pockets, with how it gets there. Direct changes alter a rate or charge someone pays; indirect ones reach pay or take-home income by another route, set out in each case.</p>
<div class="table-wrap" tabindex="0" role="region" aria-label="Tax changes, scrolls sideways on small screens"><table>
<thead><tr><th scope="col">From</th><th scope="col">Change</th><th scope="col">Route</th><th scope="col">How it reaches wallets</th><th scope="col">Source</th></tr></thead><tbody>
${changes.map((c) => `<tr><td class="num">${e(c.effective)}<br><small>announced ${e(c.announced)}</small></td><td><strong>${e(c.tax)}: ${e(c.measure)}</strong><br>${e(c.from)} → ${e(c.to)}${c.namedInPledge ? "<br><small>Named in the promise</small>" : ""}</td><td><span class="badge route-${e(c.kind)}">${c.kind === "direct" ? "Direct" : "Indirect"}</span></td><td>${e(c.howItReachesWallets)}${c.impactNote ? `<br><small>${e(c.impactNote)}${c.impactEvidence ? ` <a href="${e(c.impactEvidence)}" rel="noopener noreferrer">Estimate</a>` : ""}</small>` : ""}</td><td><a href="${e(c.evidence)}" rel="noopener noreferrer">${e(new URL(c.evidence).hostname.replace(/^www\./, ""))}</a></td></tr>`).join("\n")}
</tbody></table></div></section>`;
}

const PROVISIONAL = `<p class="provisional lg">Provisional: this test is still under editorial review and has not been locked. <a href="/promises/method/#provisional">What that means</a>.</p>`;

function renderPledge(pledge, doc, status, obs, byId) {
  const unit = pledge.test?.series?.unit;
  const related = (pledge.related ?? []).map((id) => byId.get(id)).filter(Boolean);
  const body = `
<main id="main"><div class="wrap">
  <section class="pt-hero">
    <p class="crumbs"><a href="/promises/">Promises</a> / ${e(pledge.topic)}</p>
    <p class="eyebrow lg"><i aria-hidden="true"></i>${e(docShort(doc))} · ${e(TYPE_LABELS[pledge.type])} · ${e(pledge.geography)}</p>
    <h1>${e(pledge.title)}</h1>
    <div class="status-line">${badge(status.status)}<p>${e(status.reason)}</p></div>
    ${pledge.lock?.state === "locked" ? "" : PROVISIONAL}
  </section>
  <div class="pledge">
    <blockquote class="quote lg"><p>“${e(pledge.source.quote)}”</p><footer><cite><a href="${e(doc.url)}" rel="noopener noreferrer">${e(doc.title)}</a></cite>, ${e(pledge.source.location)}. ${doc.archive ? `<a href="${e(doc.archive)}" rel="noopener noreferrer">Archived copy</a>.` : ""}</footer></blockquote>
    ${pledge.type === "measurable" ? renderChart(pledge, obs, unit) : ""}
    ${renderDecisions(pledge)}
    ${renderChanges(obs)}
    ${renderTest(pledge)}
    ${pledge.type === "measurable" ? renderTable(obs, unit) : renderEvents(obs)}
    ${related.length ? `<section class="panel lg" aria-labelledby="h-rel"><h2 id="h-rel">Related promises</h2><ul>${related.map((r) => `<li><a href="/promises/${e(r.id)}/">${e(r.title)}</a></li>`).join("")}</ul></section>` : ""}
  </div>
</div></main>`;
  return page({
    title: `${pledge.title} — Promise tracker — public-data.org`,
    description: `${STATUS_LABELS[status.status]}: ${status.reason}`.slice(0, 300),
    path: `/promises/${pledge.id}/`,
    body,
    styles: STYLES,
  });
}

function renderIndex(rows, documents) {
  const counts = summarise(rows.map((r) => r.status));
  const groups = STATUS_ORDER.filter((s) => counts[s] > 0);
  const GROUP_TEXT = {
    achieved: "Met in full on the pledge's own terms.",
    "on-track": "The latest official figure is at or ahead of what the target needs by now.",
    "off-track": "The latest official figure is behind what the target needs by now.",
    missed: "The deadline has passed and the target was not met.",
    "too-early": "Judged only at the deadline; progress so far is shown on each page.",
    "not-yet": "The promised action has not yet happened in full.",
    unavailable: "No confirmed official figure yet. Unknown is shown as unknown, never as zero.",
    "not-measurable": "Worded so that no official statistic can test it. That is itself a finding.",
  };
  const card = ({ pledge, doc, status }) => `<li class="pcard lg"><span class="meta">${e(docShort(doc))} · ${e(pledge.topic)}</span><h3><a href="/promises/${e(pledge.id)}/">${e(pledge.title)}</a></h3>${badge(status.status)}<p>${e(status.reason)}</p></li>`;
  const body = `
<main id="main"><div class="wrap">
  <section class="pt-hero">
    <p class="eyebrow lg"><i aria-hidden="true"></i>Promise tracker</p>
    <h1>Are they keeping their promises?</h1>
    <p class="lede">Every pledge quoted word for word, tested against the official statistic chosen in advance, and updated when the figures are published. No overall score: each promise stands on its own evidence.</p>
    <ul class="counts" aria-label="Promises by status">${groups.map((s) => `<li class="lg"><b>${counts[s]}</b>${badge(s)}</li>`).join("")}</ul>
    <p class="provisional lg">All tests are provisional while the method is reviewed. <a href="/promises/method/">How we test promises</a>.</p>
  </section>
  ${groups.map((s) => `<section class="group" id="${s}" aria-labelledby="g-${s}"><h2 id="g-${s}">${badge(s)} <span>${counts[s]} ${counts[s] === 1 ? "promise" : "promises"}</span></h2><p>${e(GROUP_TEXT[s])}</p><ul class="cards">${rows.filter((r) => r.status.status === s).map(card).join("")}</ul></section>`).join("")}
  <section class="group" aria-labelledby="g-docs"><h2 id="g-docs">Documents covered</h2><ul>${documents.map((d) => `<li><a href="${e(d.url)}" rel="noopener noreferrer">${e(d.title)}</a> (${e(d.author)}, ${e(d.published)})</li>`).join("")}</ul></section>
</div></main>`;
  return page({
    title: "Promise tracker — public-data.org",
    description: `${rows.length} UK government promises tested against official statistics chosen in advance, with every figure sourced.`,
    path: "/promises/",
    body,
    styles: STYLES,
  });
}

function renderMethod() {
  const body = `
<main id="main"><div class="wrap method">
  <section class="pt-hero"><p class="crumbs"><a href="/promises/">Promises</a> / Method</p><h1>How we test promises</h1></section>
  <div class="panel lg">
  <h2>The rules</h2>
  <ol>
    <li><strong>Quote, don't paraphrase.</strong> Every promise is quoted word for word from the source document, with the page, and checked against an archived copy.</li>
    <li><strong>Judge on the promise's own terms.</strong> Its own target, geography and deadline. Where it is silent, we say which assumption we made.</li>
    <li><strong>Choose the test before the result.</strong> The official series, baseline, target and deadline are fixed in advance, with the reasons and the fair alternatives shown.</li>
    <li><strong>Same method for every party and government.</strong></li>
    <li><strong>Unknown is unknown.</strong> A figure we cannot confirm is shown as unavailable, never as zero or an estimate.</li>
    <li><strong>No overall score.</strong> Each promise stands on its own evidence.</li>
  </ol>
  <h2>What the statuses mean</h2>
  <ul>
    <li>${badge("on-track")} / ${badge("off-track")}: for most targets, we draw a straight line from the baseline to the target at the deadline. At or ahead of that line is on track. Some targets are judged only at the deadline (${badge("too-early")}); targets set "every year" must be met in every published year.</li>
    <li>${badge("achieved")} / ${badge("missed")}: the final judgement once the deadline's figures are published.</li>
    <li>${badge("not-yet")}: a promised action (a law, a new body, a published plan) that has not fully happened, with dated primary evidence for each step.</li>
    <li>${badge("unavailable")}: no confirmed official figure yet.</li>
    <li>${badge("not-measurable")}: worded so that no statistic can test it.</li>
  </ul>
  <h2 id="provisional">Provisional tests</h2>
  <p>A test stays provisional until it has been reviewed and locked. Once locked, it changes only with a public note explaining why, and the old test is kept. The questions still open are listed in the <a href="https://github.com/wilfgrainger/gov-pulse/blob/main/pledges/OPEN-QUESTIONS.md" rel="noopener noreferrer">register's open questions</a>.</p>
  <h2>Revisions</h2>
  <p>Official statistics are revised. We use the latest published figure and, where it changed, show what it was first published as.</p>
  <h2>Corrections and sources</h2>
  <p>The whole register, every figure and every rule is public in the <a href="https://github.com/wilfgrainger/gov-pulse/tree/main/pledges" rel="noopener noreferrer">pledge register</a>. Spotted a mistake? <a href="https://github.com/wilfgrainger/gov-pulse/issues/new?title=Promise%20tracker%3A%20" rel="noopener noreferrer">Tell us on GitHub</a>.</p>
  </div>
</div></main>`;
  return page({ title: "How we test promises — public-data.org", description: "The rules the promise tracker uses: verbatim quotes, tests fixed in advance, official statistics, no overall score.", path: "/promises/method/", body, styles: STYLES });
}

/** Files and sitemap paths for the tracker. */
export function renderPromises({ documents, pledges }, observations) {
  const docs = new Map(documents.map((d) => [d.id, d]));
  const byId = new Map(pledges.map((p) => [p.id, p]));
  const rows = pledges
    .map((pledge) => ({ pledge, doc: docs.get(pledge.source.document), status: computeStatus(pledge, observations[pledge.id]) }))
    .sort((a, b) => a.pledge.title.localeCompare(b.pledge.title));
  const files = { "promises/index.html": renderIndex(rows, documents), "promises/method/index.html": renderMethod() };
  for (const r of rows) files[`promises/${r.pledge.id}/index.html`] = renderPledge(r.pledge, r.doc, r.status, observations[r.pledge.id], byId);
  const paths = Object.keys(files).map((f) => `/${f.replace(/index\.html$/, "")}`);
  return { files, paths, statuses: Object.fromEntries(rows.map((r) => [r.pledge.id, r.status.status])) };
}

export { SITE_ORIGIN };
