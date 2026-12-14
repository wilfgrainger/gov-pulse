/**
 * Computes a pledge's status from its test and official observations, by
 * published rule only. No judgement lives here: every branch is a rule a
 * reader can check against the numbers shown.
 *
 * Statuses: achieved · on-track · off-track · missed · too-early · not-yet ·
 * unavailable · not-measurable. There is deliberately no overall score.
 */

export const STATUS_LABELS = {
  achieved: "Achieved",
  "on-track": "On track",
  "off-track": "Off track",
  missed: "Missed",
  "too-early": "Too early to say",
  "not-yet": "Not yet done",
  unavailable: "Data unavailable",
  "not-measurable": "Can't be measured",
};

const DAY = 86400000;
const time = (d) => Date.parse(`${d}T00:00:00Z`);

export function meets(value, target, baseline) {
  switch (target.comparator) {
    case ">=": return value >= target.value;
    case "<=": return value <= target.value;
    case "==": return value === target.value;
    case "increase": return typeof baseline === "number" && value > baseline;
    case "decrease": return typeof baseline === "number" && value < baseline;
    default: return false;
  }
}

/** Value the linear path requires at `date`, or null when it cannot be drawn. */
export function requiredAt(test, baselineDate, date) {
  const b = test.baseline?.value;
  const t = test.target?.value;
  if (typeof b !== "number" || typeof t !== "number" || !["<=", ">=", "=="].includes(test.target.comparator)) return null;
  const t0 = time(baselineDate);
  const t1 = time(test.deadline.date);
  if (!(t1 > t0)) return null;
  const share = Math.min(Math.max((time(date) - t0) / (t1 - t0), 0), 1);
  return b + (t - b) * share;
}

export function fmtValue(v, unit = "") {
  const a = Math.abs(v);
  const n = a >= 1000 ? Math.round(a).toLocaleString("en-GB") : String(Math.round(a * 100) / 100);
  const sign = v < 0 ? "−" : "";
  if (/^(percent|%)/i.test(unit)) return `${sign}${n}%`;
  if (/^(£|gbp|pounds)/i.test(unit)) return `${sign}£${n}`;
  return `${sign}${n}`;
}

export function computeStatus(pledge, obs) {
  if (pledge.type === "vague") return { status: "not-measurable", reason: pledge.test?.whyUntestable ?? "The pledge sets no testable measure." };
  if (pledge.type === "action") {
    if (!obs) return { status: "unavailable", reason: "No evidence has been recorded yet." };
    const last = [...(obs.events ?? [])].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    return obs.done
      ? { status: "achieved", reason: `Done: ${pledge.test.doneWhen}`, lastEvent: last ?? null }
      : { status: "not-yet", reason: `Not yet done. Done when: ${pledge.test.doneWhen}`, lastEvent: last ?? null };
  }

  const test = pledge.test;
  const unit = test.series?.unit;
  if (!obs || !obs.baselineDate) return { status: "unavailable", reason: "No official figures have been recorded against this test yet." };
  // A break in the series (redefinition, withdrawn data) means the baseline and
  // later figures cannot be compared: unavailable, never a misleading verdict.
  if (obs.seriesBreak) return { status: "unavailable", reason: `The official series changed after the baseline, so progress cannot be judged fairly: ${obs.seriesBreak}` };
  // Revisions: when the latest release also publishes the baseline period,
  // compare like with like (same vintage) rather than with the first estimate.
  const sameVintage = (obs.points ?? []).find((p) => p.date === obs.baselineDate);
  const baseline = sameVintage ? sameVintage.value : test.baseline?.value;
  const points = (obs.points ?? []).filter((p) => p.date > obs.baselineDate).sort((a, b) => a.date.localeCompare(b.date));
  if (!points.length) return { status: "unavailable", reason: "No official figure has been published since the baseline." };
  const latest = points.at(-1);
  const final = time(latest.date) >= time(test.deadline.date) - DAY;
  const relative = test.target.relativeTo === "baseline";
  const needsBaseline = relative || ["increase", "decrease"].includes(test.target.comparator) || test.trajectory === "linear";
  if (needsBaseline && typeof baseline !== "number") return { status: "unavailable", reason: "The baseline figure is not confirmed, so progress cannot be judged.", latest };

  const base = { latest, baseline: baseline ?? null, baselineFrom: sameVintage ? "latest-release" : "register", target: test.target, deadline: test.deadline.date, points: points.length };

  // relativeTo "baseline": the target is a change from the baseline (e.g. "700,000 more a year").
  const judged = (v) => (relative ? v - baseline : v);
  const change = (p) => (relative ? ` (${fmtValue(Math.abs(p.value - baseline), unit)} ${p.value >= baseline ? "above" : "below"} the baseline)` : "");

  if (test.trajectory === "each-period") {
    const failing = points.filter((p) => !meets(judged(p.value), test.target, baseline));
    if (failing.length) {
      const list = failing.map((p) => `${p.period}${change(p)}`).join(", ");
      // A broken lock ("will not raise X") cannot be repaired later: missed at once.
      const settled = final || test.failureIsFinal === true;
      return { ...base, status: settled ? "missed" : "off-track", failing: failing.map((p) => p.period), reason: `The target (${test.target.description}) was not met in ${list}.${test.failureIsFinal && !final ? " A breach cannot be undone, so the promise is already missed." : ""}` };
    }
    return { ...base, status: final ? "achieved" : "on-track", reason: `Every published period so far meets the target (${test.target.description}). Latest: ${latest.period}${change(latest)}.` };
  }

  const met = meets(judged(latest.value), test.target, baseline);
  if (final) return { ...base, status: met ? "achieved" : "missed", reason: `${latest.period}: ${fmtValue(latest.value, unit)} against a target of ${test.target.description}.` };

  if (test.trajectory === "linear" && test.target.value !== undefined && ["<=", ">=", "=="].includes(test.target.comparator)) {
    const required = requiredAt(test, obs.baselineDate, latest.date);
    if (required === null) return { ...base, status: "unavailable", reason: "The required path cannot be drawn from this baseline and deadline." };
    const rising = test.target.value >= baseline;
    const ok = met || (rising ? latest.value >= required : latest.value <= required);
    return { ...base, required, status: ok ? "on-track" : "off-track", reason: `${latest.period}: ${fmtValue(latest.value, unit)}, where a straight path from ${fmtValue(baseline, unit)} to the target needed ${fmtValue(required, unit)} by then.` };
  }

  if (["increase", "decrease"].includes(test.target.comparator)) {
    return { ...base, status: met ? "on-track" : "off-track", reason: `${latest.period}: ${fmtValue(latest.value, unit)}, against ${fmtValue(baseline, unit)} for the baseline period${sameVintage ? " in the same release" : ""} (target: ${test.target.description}).` };
  }

  // trajectory "none": judged only at the deadline, unless already met.
  return { ...base, status: met ? "on-track" : "too-early", reason: met ? `Already at the target level (${test.target.description}).` : `This target is judged at the deadline (${test.deadline.date}); the latest figure is ${fmtValue(latest.value, unit)} for ${latest.period}.` };
}

export function summarise(statuses) {
  const counts = Object.fromEntries(Object.keys(STATUS_LABELS).map((k) => [k, 0]));
  for (const s of statuses) counts[s.status] += 1;
  return counts;
}
