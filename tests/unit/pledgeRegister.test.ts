// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadRegister, validateRegister } from "@/scripts/lib/pledge-register.mjs";

const register = loadRegister(join(process.cwd(), "pledges"));
const doc = { id: "doc-a", title: "Doc", author: "Party", government: "uk", kind: "manifesto", url: "https://example.org/doc.pdf", published: "2024-06-13" };
const measurable = {
  id: "p-one", government: "uk", title: "Thing goes up", topic: "economy", geography: "UK", type: "measurable",
  source: { document: "doc-a", location: "p. 1", quote: "We will make the thing go up." },
  test: {
    metric: "Thing", series: { publisher: "ONS", title: "Thing series", url: "https://www.ons.gov.uk/", measure: "Thing", unit: "count", frequency: "monthly", geography: "UK" },
    baseline: { value: 10, period: "May 2024", source: "https://www.ons.gov.uk/", published: "2024-06-01" },
    target: { comparator: ">=", value: 20, description: "20 or more" },
    deadline: { date: "2029-07-09", basis: "End of Parliament" },
    trajectory: "linear", rationale: "Official series.", alternatives: [], collector: { status: "missing" },
  },
  lock: { state: "proposed" },
  verification: { quoteVerified: true, against: "https://example.org/doc.pdf", on: "2026-12-13" },
};
const check = (pledges: unknown[], documents: unknown[] = [doc]) => validateRegister({ documents, pledges } as never);

describe("pledge register", () => {
  it("the committed register is valid", () => {
    expect(validateRegister(register)).toEqual([]);
  });

  it("every committed pledge cites a document and keeps ids unique", () => {
    const docs = new Set(register.documents.map((d: { id: string }) => d.id));
    for (const p of register.pledges) expect(docs.has(p.source.document), p.id).toBe(true);
    expect(new Set(register.pledges.map((p: { id: string }) => p.id)).size).toBe(register.pledges.length);
  });

  it("accepts a complete measurable pledge", () => {
    expect(check([measurable])).toEqual([]);
  });

  it("treats a missing baseline as unavailable, never zero, and demands a reason", () => {
    const missing = { ...measurable, test: { ...measurable.test, baseline: { value: null, period: "May 2024" } } };
    expect(check([missing]).join()).toMatch(/baseline.note must explain why/);
    const explained = { ...missing, test: { ...missing.test, baseline: { value: null, period: "May 2024", note: "Not yet published" } } };
    expect(check([explained])).toEqual([]);
  });

  it("rejects an unverified-looking verification and unknown documents", () => {
    expect(check([{ ...measurable, verification: { quoteVerified: true } }]).join()).toMatch(/verified quote needs/);
    expect(check([{ ...measurable, source: { ...measurable.source, document: "nope" } }]).join()).toMatch(/source.document/);
  });

  it("requires the type-specific test", () => {
    expect(check([{ ...measurable, type: "action", test: {} }]).join()).toMatch(/doneWhen/);
    expect(check([{ ...measurable, type: "vague", test: {} }]).join()).toMatch(/whyUntestable/);
    expect(check([{ ...measurable, test: { ...measurable.test, deadline: { date: "soon" } } }]).join()).toMatch(/deadline/);
    expect(check([{ ...measurable, test: { ...measurable.test, target: { comparator: ">=", description: "x" } } }]).join()).toMatch(/target.value/);
  });

  it("rejects duplicate ids, dangling related links and a lock without a date", () => {
    expect(check([measurable, measurable]).join()).toMatch(/duplicate pledge id/);
    expect(check([{ ...measurable, related: ["ghost"] }]).join()).toMatch(/related pledge ghost/);
    expect(check([{ ...measurable, lock: { state: "locked" } }]).join()).toMatch(/lock.on/);
  });
});
