#!/usr/bin/env node
// Validates the pledge register in pledges/. Exit 1 on any error.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadObservations, loadRegister, validateObservations, validateRegister } from "./lib/pledge-register.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "pledges");
const register = loadRegister(root);
const observations = loadObservations(root);
const errors = [...validateRegister(register), ...validateObservations(observations, register.pledges)];
const by = (k) => register.pledges.reduce((m, p) => ({ ...m, [p[k]]: (m[p[k]] ?? 0) + 1 }), {});
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
const unverified = register.pledges.filter((p) => !p.verification.quoteVerified).length;
console.log(`Pledge register: ${register.pledges.length} pledges, ${register.documents.length} documents. Types ${JSON.stringify(by("type"))}. Unverified quotes: ${unverified}. Observation files: ${Object.keys(observations).length}.`);
