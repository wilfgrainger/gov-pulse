#!/usr/bin/env node
// Builds the static directory site into directory/dist. Requires Node 24+
// (imports the TypeScript directory data directly).
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GOV_DATA_DIRECTORY } from "../app/lib/govDataDirectory.ts";
import { renderSite } from "./render.mjs";
import { renderWorker } from "./worker.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "dist");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
// Committed binary assets (share card, touch icon; regenerate with og.mjs).
const assetsDir = join(dirname(out), "assets");
const assets = Object.fromEntries(await Promise.all((await readdir(assetsDir)).map(async (name) => [name, await readFile(join(assetsDir, name))])));
const files = { ...renderSite(GOV_DATA_DIRECTORY), ...assets };
for (const [name, content] of Object.entries(files)) await writeFile(join(out, name), content);
console.log(`Directory site: ${Object.keys(files).length} files written to ${out}`);

// Single-module variant for deployments without static asset upload.
const workerOut = join(dirname(out), "dist-worker");
await rm(workerOut, { recursive: true, force: true });
await mkdir(workerOut, { recursive: true });
await writeFile(join(workerOut, "_worker.js"), renderWorker(files));
console.log(`Directory worker: ${join(workerOut, "_worker.js")}`);
