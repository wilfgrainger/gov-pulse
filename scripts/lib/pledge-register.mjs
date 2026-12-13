/**
 * Pledge register: loading and validation.
 *
 * The register is editorial ground truth for the promise tracker. Each pledge
 * quotes its source document exactly and, when it can be measured, fixes the
 * test (metric, series, baseline, target, deadline) before any status is
 * computed. See pledges/README.md for the method. No dependency: plain checks
 * so the rules read as code.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const TYPES = ["measurable", "action", "vague"];
export const GOVERNMENTS = ["uk", "scotland", "wales", "northern-ireland"];
export const GEOGRAPHIES = ["UK", "GB", "England", "England and Wales", "Scotland", "Wales", "Northern Ireland"];
export const COMPARATORS = [">=", "<=", "==", "increase", "decrease"];
export const TRAJECTORIES = ["linear", "none"];
export const COLLECTOR_STATES = ["existing", "partial", "missing"];
export const LOCK_STATES = ["proposed", "locked"];

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const https = (v) => typeof v === "string" && /^https:\/\/[^\s]+$/.test(v);
const text = (v) => typeof v === "string" && v.trim().length > 0;
const isDate = (v) => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));

export function loadRegister(root) {
  const docDir = join(root, "documents");
  const documents = readdirSync(docDir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ ...JSON.parse(readFileSync(join(docDir, f), "utf8")), _file: `documents/${f}` }));
  const pledges = [];
  const registerDir = join(root, "register");
  for (const government of readdirSync(registerDir).sort()) {
    for (const file of readdirSync(join(registerDir, government)).filter((f) => f.endsWith(".json")).sort()) {
      const pledge = JSON.parse(readFileSync(join(registerDir, government, file), "utf8"));
      pledges.push({ ...pledge, _file: `${government}/${file}`, _folder: government });
    }
  }
  return { documents, pledges };
}

function checkSeries(series, where, errors) {
  if (!series || typeof series !== "object") return errors.push(`${where}: series is required`);
  for (const key of ["publisher", "title", "measure", "unit", "frequency"]) if (!text(series[key])) errors.push(`${where}: series.${key} is required`);
  if (!https(series.url)) errors.push(`${where}: series.url must be an https URL`);
  if (!GEOGRAPHIES.includes(series.geography)) errors.push(`${where}: series.geography must be one of ${GEOGRAPHIES.join(", ")}`);
}

function checkMeasurable(test, where, errors) {
  if (!test || typeof test !== "object") return errors.push(`${where}: measurable pledges need a test`);
  if (!text(test.metric)) errors.push(`${where}: test.metric is required`);
  checkSeries(test.series, where, errors);
  const b = test.baseline;
  if (!b || typeof b !== "object") errors.push(`${where}: test.baseline is required`);
  else {
    if (!text(b.period)) errors.push(`${where}: baseline.period is required`);
    // Unknown is unavailable, never zero: a missing value must say why.
    if (b.value === null || b.value === undefined) {
      if (!text(b.note)) errors.push(`${where}: baseline.value is missing, so baseline.note must explain why`);
    } else if (typeof b.value !== "number" || !Number.isFinite(b.value)) errors.push(`${where}: baseline.value must be a finite number or null`);
    if (b.value !== null && b.value !== undefined && !https(b.source)) errors.push(`${where}: a baseline value needs an https baseline.source`);
    if (b.value !== null && b.value !== undefined && !isDate(b.published)) errors.push(`${where}: a baseline value needs baseline.published (YYYY-MM-DD)`);
  }
  const t = test.target;
  if (!t || typeof t !== "object") errors.push(`${where}: test.target is required`);
  else {
    if (!COMPARATORS.includes(t.comparator)) errors.push(`${where}: target.comparator must be one of ${COMPARATORS.join(", ")}`);
    if ([">=", "<=", "=="].includes(t.comparator) && (typeof t.value !== "number" || !Number.isFinite(t.value))) errors.push(`${where}: target.value must be a number for ${t.comparator}`);
    if (!text(t.description)) errors.push(`${where}: target.description is required`);
  }
  const d = test.deadline;
  if (!d || typeof d !== "object" || !isDate(d.date)) errors.push(`${where}: test.deadline.date (YYYY-MM-DD) is required`);
  else if (!text(d.basis)) errors.push(`${where}: test.deadline.basis must say where the date comes from`);
  if (!TRAJECTORIES.includes(test.trajectory)) errors.push(`${where}: test.trajectory must be one of ${TRAJECTORIES.join(", ")}`);
  if (!text(test.rationale)) errors.push(`${where}: test.rationale is required`);
  if (!Array.isArray(test.alternatives)) errors.push(`${where}: test.alternatives must be an array (empty if none)`);
  else test.alternatives.forEach((a, i) => { if (!text(a.metric) || !text(a.whyNotChosen)) errors.push(`${where}: alternatives[${i}] needs metric and whyNotChosen`); });
  const c = test.collector;
  if (!c || !COLLECTOR_STATES.includes(c.status)) errors.push(`${where}: test.collector.status must be one of ${COLLECTOR_STATES.join(", ")}`);
  else if (c.status !== "missing" && !text(c.ref)) errors.push(`${where}: test.collector.ref must name the existing code`);
}

export function validateRegister({ documents, pledges }) {
  const errors = [];
  const docIds = new Set();
  for (const [i, doc] of documents.entries()) {
    const where = doc._file ?? `documents[${i}]`;
    if (!ID.test(doc.id ?? "")) errors.push(`${where}: id must be kebab-case`);
    if (doc._file && doc._file !== `documents/${doc.id}.json`) errors.push(`${where}: file name must be documents/<id>.json`);
    if (docIds.has(doc.id)) errors.push(`${where}: duplicate document id ${doc.id}`);
    docIds.add(doc.id);
    for (const key of ["title", "author", "kind"]) if (!text(doc[key])) errors.push(`${where}: ${key} is required`);
    if (!GOVERNMENTS.includes(doc.government)) errors.push(`${where}: government must be one of ${GOVERNMENTS.join(", ")}`);
    if (!https(doc.url)) errors.push(`${where}: url must be https`);
    if (!isDate(doc.published)) errors.push(`${where}: published must be YYYY-MM-DD`);
    // Party sites move or bot-block files; keep a durable copy for checking quotes.
    if (doc.archive !== undefined && !https(doc.archive)) errors.push(`${where}: archive must be an https URL`);
  }
  const ids = new Set();
  for (const p of pledges) {
    const where = p._file ?? p.id;
    if (!ID.test(p.id ?? "")) errors.push(`${where}: id must be kebab-case`);
    if (ids.has(p.id)) errors.push(`${where}: duplicate pledge id ${p.id}`);
    ids.add(p.id);
    if (p._file && p._file !== `${p._folder}/${p.id}.json`) errors.push(`${where}: file name must be <government>/<id>.json`);
    if (!GOVERNMENTS.includes(p.government)) errors.push(`${where}: government must be one of ${GOVERNMENTS.join(", ")}`);
    if (p._folder && p.government !== p._folder) errors.push(`${where}: government does not match its folder`);
    if (!text(p.title)) errors.push(`${where}: title is required`);
    if (!text(p.topic)) errors.push(`${where}: topic is required`);
    if (!GEOGRAPHIES.includes(p.geography)) errors.push(`${where}: geography must be one of ${GEOGRAPHIES.join(", ")}`);
    if (!TYPES.includes(p.type)) errors.push(`${where}: type must be one of ${TYPES.join(", ")}`);
    if (!LOCK_STATES.includes(p.lock?.state)) errors.push(`${where}: lock.state must be one of ${LOCK_STATES.join(", ")}`);
    if (p.lock?.state === "locked" && !isDate(p.lock.on)) errors.push(`${where}: a locked test needs lock.on`);
    const s = p.source;
    if (!s || !docIds.has(s.document)) errors.push(`${where}: source.document must name a file in pledges/documents/`);
    if (!text(s?.quote)) errors.push(`${where}: source.quote (verbatim) is required`);
    if (!text(s?.location)) errors.push(`${where}: source.location (page or section) is required`);
    const v = p.verification;
    if (!v || typeof v.quoteVerified !== "boolean") errors.push(`${where}: verification.quoteVerified is required`);
    else if (v.quoteVerified && (!isDate(v.on) || !https(v.against))) errors.push(`${where}: a verified quote needs verification.on and verification.against`);
    if (p.type === "measurable") checkMeasurable(p.test, where, errors);
    if (p.type === "action") {
      if (!text(p.test?.doneWhen)) errors.push(`${where}: action pledges need test.doneWhen`);
      if (!text(p.test?.evidence)) errors.push(`${where}: action pledges need test.evidence (where proof would appear)`);
    }
    if (p.type === "vague" && !text(p.test?.whyUntestable)) errors.push(`${where}: vague pledges need test.whyUntestable`);
    for (const r of p.related ?? []) if (!ID.test(r)) errors.push(`${where}: related ids must be kebab-case`);
  }
  for (const p of pledges) for (const r of p.related ?? []) if (!ids.has(r)) errors.push(`${p._file ?? p.id}: related pledge ${r} does not exist`);
  return errors;
}
