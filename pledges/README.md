# Pledge register

The editorial ground truth for the promise tracker. Each record quotes a
government commitment exactly and, where it can be measured, fixes how it will
be tested **before** any status is computed. Statuses are calculated later from
official data by published rules; nothing in this folder is a verdict.

Check it with `node scripts/check-pledges.mjs` (also run by the unit tests).

## Principles

1. **Quote, don't paraphrase.** `source.quote` is verbatim from the primary
   document, with page or section. `verification.quoteVerified` is true only
   when a person or agent has matched it against the document at
   `verification.against` on `verification.on`.
2. **Judge only against the pledge's own terms.** The target, geography and
   deadline come from the pledge. If the pledge is silent, the register says
   which assumption was made (`deadline.basis`) and why.
3. **Lock the test early.** A test is `proposed` until reviewed, then
   `locked` with a date. A locked test is changed only with a public note
   explaining why; the old test stays in history.
4. **Same method for every party and government.**
5. **Unknown is unavailable, never zero.** A baseline without a confirmed value
   is `null` with a note saying what is missing.
6. **Keep official statistics, administrative data and other evidence
   separate**, and keep the pledge's geography (England-only stays
   England-only).
7. **No overall score.** The tracker reports counts by status, never a grade.

## Types

| Type | Meaning | The test records |
| --- | --- | --- |
| `measurable` | An official statistic can show whether it was met | metric, series, baseline, target, deadline, trajectory, rationale, alternatives, collector |
| `action` | A thing to do: pass a law, set up a body, publish a strategy | `doneWhen` (the observable event) and `evidence` (where proof appears) |
| `vague` | Cannot be tested as written. Saying so is a finding | `whyUntestable` |

## Statuses (computed later, not stored here)

`achieved` · `on-track` · `off-track` · `too-early` · `missed` ·
`not-measurable`. For `linear` trajectories, on/off track compares the latest
official value with the straight line from baseline to target at the
deadline, and the page shows both lines. `none` means only the final outcome
is judged (for example, a target that legitimately back-loads);
`each-period` means every published period must meet the target (annual
flows, rate locks).

A target stated as a change ("8,500 more staff", "700,000 more a year") sets
`target.relativeTo: "baseline"`, so the official total minus the baseline is
judged, never the total itself. When the latest release also publishes the
baseline period, that same-release value is used as the baseline. An
observation file may declare `seriesBreak` (with the reason) when the series
changed so that the baseline and later figures cannot be compared; the
pledge is then shown as unavailable rather than judged.

## Files

- `documents/<id>.json`: a source document (manifesto, milestone paper).
  `id`, `title`, `author`, `government`, `kind`, `url`, `published`, optional
  `archive` (durable copy) and `notes`.
- `register/<government>/<id>.json`: one pledge.

```json
{
  "id": "rtt-18-weeks",
  "government": "uk",
  "title": "92% of patients start treatment within 18 weeks",
  "topic": "health",
  "geography": "England",
  "type": "measurable",
  "source": { "document": "plan-for-change-2024", "location": "p. 00", "quote": "…verbatim…" },
  "test": {
    "metric": "Share of incomplete RTT pathways waiting under 18 weeks",
    "series": { "publisher": "NHS England", "title": "Referral to Treatment waiting times", "url": "https://…", "measure": "…", "unit": "percent", "frequency": "monthly", "geography": "England" },
    "baseline": { "value": 59.1, "period": "July 2024", "source": "https://…", "published": "2024-09-12", "note": "" },
    "target": { "comparator": ">=", "value": 92, "description": "92% or more by March 2029" },
    "deadline": { "date": "2029-03-31", "basis": "Stated in the milestone" },
    "trajectory": "linear",
    "rationale": "Why this series is the fair test.",
    "alternatives": [{ "metric": "…", "whyNotChosen": "…" }],
    "collector": { "status": "existing", "ref": "scripts/nhs-rtt-parser.mjs" }
  },
  "related": [],
  "lock": { "state": "proposed" },
  "verification": { "quoteVerified": true, "against": "https://…", "on": "2026-12-13", "notes": "" }
}
```

The values in the example are illustrative only.
