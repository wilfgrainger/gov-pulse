// @vitest-environment node
import { describe, expect, it } from "vitest";
import { computeStatus, requiredAt, summarise } from "@/scripts/lib/pledge-status.mjs";

const pledge = (test: object, type = "measurable") => ({ id: "x", type, test: { series: { unit: "percent" }, trajectory: "linear", ...test } });
const rising = { baseline: { value: 60 }, target: { comparator: ">=", value: 92, description: "92% or more" }, deadline: { date: "2029-01-01" } };
const obs = (points: object[], baselineDate = "2025-01-01") => ({ baselineDate, points });

describe("pledge status", () => {
  it("draws a straight required path from baseline to target", () => {
    expect(requiredAt(rising, "2025-01-01", "2025-01-01")).toBe(60);
    expect(requiredAt(rising, "2025-01-01", "2029-01-01")).toBe(92);
    expect(requiredAt(rising, "2025-01-01", "2027-01-01")).toBeCloseTo(76, 0);
  });

  it("is on track at or above the path and off track below it", () => {
    expect(computeStatus(pledge(rising), obs([{ period: "Jan 2027", date: "2027-01-01", value: 80 }])).status).toBe("on-track");
    const off = computeStatus(pledge(rising), obs([{ period: "Jan 2027", date: "2027-01-01", value: 65 }]));
    expect(off.status).toBe("off-track");
    expect(off.reason).toMatch(/needed 75\.99%/);
  });

  it("handles falling targets", () => {
    const falling = { baseline: { value: 100 }, target: { comparator: "<=", value: 50, description: "50 or fewer" }, deadline: { date: "2029-01-01" } };
    expect(computeStatus(pledge(falling), obs([{ period: "p", date: "2027-01-01", value: 70 }])).status).toBe("on-track");
    expect(computeStatus(pledge(falling), obs([{ period: "p", date: "2027-01-01", value: 90 }])).status).toBe("off-track");
  });

  it("judges at the deadline: achieved or missed", () => {
    expect(computeStatus(pledge(rising), obs([{ period: "Dec 2028", date: "2029-01-01", value: 93 }])).status).toBe("achieved");
    expect(computeStatus(pledge(rising), obs([{ period: "Dec 2028", date: "2029-01-01", value: 91 }])).status).toBe("missed");
  });

  it("never treats missing data as zero", () => {
    expect(computeStatus(pledge(rising), undefined).status).toBe("unavailable");
    expect(computeStatus(pledge(rising), obs([])).status).toBe("unavailable");
    expect(computeStatus(pledge({ ...rising, baseline: { value: null } }), obs([{ period: "p", date: "2027-01-01", value: 80 }])).status).toBe("unavailable");
    expect(computeStatus(pledge(rising), obs([{ period: "old", date: "2024-06-01", value: 99 }])).status).toBe("unavailable");
  });

  it("each-period targets fail on any period that misses, naming it", () => {
    const flow = { trajectory: "each-period", baseline: { value: null }, target: { comparator: ">=", value: 2000000, description: "2m extra" }, deadline: { date: "2029-07-09" } };
    const r = computeStatus(pledge(flow), obs([{ period: "2025", date: "2025-06-30", value: 2.1e6 }, { period: "2026", date: "2026-06-30", value: 1.8e6 }], "2024-06-30"));
    expect(r.status).toBe("off-track");
    expect(r.failing).toEqual(["2026"]);
    expect(computeStatus(pledge(flow), obs([{ period: "2025", date: "2025-06-30", value: 2.1e6 }], "2024-06-30")).status).toBe("on-track");
  });

  it("direction targets compare with the baseline; 'none' waits for the deadline", () => {
    const up = { trajectory: "none", baseline: { value: 100 }, target: { comparator: "increase", description: "higher" }, deadline: { date: "2029-07-09" } };
    expect(computeStatus(pledge(up), obs([{ period: "p", date: "2026-01-01", value: 101 }])).status).toBe("on-track");
    expect(computeStatus(pledge(up), obs([{ period: "p", date: "2026-01-01", value: 99 }])).status).toBe("off-track");
    const cumulative = { trajectory: "none", baseline: { value: 0 }, target: { comparator: ">=", value: 1500000, description: "1.5m" }, deadline: { date: "2029-07-09" } };
    expect(computeStatus(pledge(cumulative), obs([{ period: "2025-26", date: "2026-03-31", value: 400000 }])).status).toBe("too-early");
  });

  it("compares with the baseline period from the same release when it is published", () => {
    const up = { trajectory: "none", baseline: { value: 9259 }, target: { comparator: "increase", description: "higher" }, deadline: { date: "2029-07-09" } };
    const r = computeStatus(pledge(up), obs([{ period: "2024 Q2", date: "2024-06-30", value: 10484 }, { period: "2026 Q3", date: "2026-09-30", value: 10400 }], "2024-06-30"));
    expect(r.status).toBe("off-track");
    expect(r.baseline).toBe(10484);
    expect(r.baselineFrom).toBe("latest-release");
  });

  it("judges a relative target on the change from the baseline, not the total", () => {
    const flow = { series: { unit: "count" }, trajectory: "each-period", baseline: { value: 3785951 }, target: { comparator: ">=", value: 700000, relativeTo: "baseline", description: "700,000 more a year" }, deadline: { date: "2029-07-09" } };
    const r = computeStatus(pledge(flow), obs([{ period: "2025-26", date: "2026-03-31", value: 3966998 }], "2023-03-31"));
    expect(r.status).toBe("off-track");
    expect(r.reason).toMatch(/181,047 above the baseline/);
  });

  it("a broken lock is missed at once when failure is final", () => {
    const lock = { series: { unit: "count" }, trajectory: "each-period", failureIsFinal: true, baseline: { value: 0 }, target: { comparator: "<=", value: 0, description: "no rises" }, deadline: { date: "2029-07-09" } };
    const r = computeStatus(pledge(lock), obs([{ period: "2025-26", date: "2025-04-06", value: 1 }], "2024-07-04"));
    expect(r.status).toBe("missed");
    expect(r.reason).toMatch(/cannot be undone/);
  });

  it("reports a series break as unavailable rather than judging across it", () => {
    const r = computeStatus(pledge(rising), { ...obs([{ period: "p", date: "2027-01-01", value: 10 }]), seriesBreak: "Data withdrawn and revised." });
    expect(r.status).toBe("unavailable");
    expect(r.reason).toMatch(/withdrawn/);
  });

  it("actions and vague pledges", () => {
    const action = { id: "a", type: "action", test: { doneWhen: "Act in force" } };
    expect(computeStatus(action, { done: true, events: [{ date: "2025-01-01", description: "x", evidence: "https://x" }] }).status).toBe("achieved");
    expect(computeStatus(action, { done: false, events: [] }).status).toBe("not-yet");
    expect(computeStatus({ id: "v", type: "vague", test: { whyUntestable: "No measure" } }, undefined).status).toBe("not-measurable");
  });

  it("counts statuses without any overall score", () => {
    const counts = summarise([{ status: "on-track" }, { status: "on-track" }, { status: "missed" }]);
    expect(counts["on-track"]).toBe(2);
    expect(counts.missed).toBe(1);
    expect(Object.keys(counts)).not.toContain("score");
  });
});
