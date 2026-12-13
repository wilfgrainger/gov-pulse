#!/usr/bin/env node
// Builds the static directory site into directory/dist. Requires Node 24+
// (imports the TypeScript directory data directly).
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GOV_DATA_DIRECTORY } from "../app/lib/govDataDirectory.ts";
import { loadObservations, loadRegister, validateObservations, validateRegister } from "../scripts/lib/pledge-register.mjs";
import { renderPromises } from "./promises.mjs";
import { renderSite } from "./render.mjs";
import { renderWorker } from "./worker.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "dist");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
// Committed binary assets (share card, touch icon; regenerate with og.mjs).
const assetsDir = join(dirname(out), "assets");
const assets = Object.fromEntries(await Promise.all((await readdir(assetsDir)).map(async (name) => [name, await readFile(join(assetsDir, name))])));
// The promise tracker is built only from a valid register.
const pledgeRoot = join(dirname(out), "..", "pledges");
const register = loadRegister(pledgeRoot);
const observations = loadObservations(pledgeRoot);
const pledgeErrors = [...validateRegister(register), ...validateObservations(observations, register.pledges)];
if (pledgeErrors.length) throw new Error(`Pledge register is invalid:\n${pledgeErrors.join("\n")}`);
const promises = renderPromises(register, observations);
const files = { ...renderSite(GOV_DATA_DIRECTORY, promises), ...assets };
for (const [name, content] of Object.entries(files)) {
  await mkdir(dirname(join(out, name)), { recursive: true });
  await writeFile(join(out, name), content);
}
console.log(`Directory site: ${Object.keys(files).length} files written to ${out}`);

// Single-module variant for deployments without static asset upload.
const workerOut = join(dirname(out), "dist-worker");
await rm(workerOut, { recursive: true, force: true });
await mkdir(workerOut, { recursive: true });
await writeFile(join(workerOut, "_worker.js"), renderWorker(files));
console.log(`Directory worker: ${join(workerOut, "_worker.js")}`);
