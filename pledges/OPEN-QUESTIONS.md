# Decisions needed before locking

Every test in the register is `proposed`. These choices decide verdicts, so an
editor settles them, records the reason in the pledge file and then locks it.

## Definitions that change the verdict

1. **"Will not increase National Insurance"** (`lab24-no-rise-income-tax-ni-vat`).
   The text has no qualifier, so the proposed test counts employer NI (raised
   from April 2025). The narrower reading, NI paid by working people, is
   listed as an alternative. Choose one.
2. **Clean power: 100% or 95%.** `lab24-clean-power-2030` takes the manifesto
   literally ("zero-carbon electricity by 2030", UK series). `pfc-clean-power`
   uses the milestone and the Clean Power 2030 Action Plan (95%, Great Britain,
   typical weather year). Keep both, each judged on its own document's terms,
   or treat the later definition as superseding.
3. **1.5 million homes.** `lab24-1-5m-homes` counts financial years 2024-25 to
   2028-29; `pfc-homes` counts from 9 July 2024 using MHCLG's milestone
   method. Same number, two windows. Align them or explain the difference.
4. **6,500 teachers.** Gross recruitment or a net increase? Schools only, or
   including further education (the government later counted FE)?
5. **40,000 appointments a week.** The NHS series counts normal growth in
   activity as "extra", and "every year" means each year should be tested,
   not only the first.
6. **Neighbourhood police.** The Home Office measure excludes special
   constables, whom the pledge names, and its baseline (31 March 2025)
   postdates the milestone paper. The manifesto record uses 31 March 2023.
7. **Infrastructure decisions.** The milestone paper gives two different
   comparisons (p. 12 against p. 24) and does not say whether refusals or
   Welsh projects count.
8. **Savings and property income tax.** These rates rise from 6 April 2027
   (Budget 2026). Do they count as "basic, higher or additional rates of
   Income Tax" for `lab24-no-rise-income-tax-ni-vat`? Dividend rates, which
   rose in April 2026, sit outside the seven rates the test names.
9. **Debt rule moved.** From November 2025 the rule targets 2029-30, no longer
   the fifth forecast year. The observations give both readings; choose one.
10. **Living standards.** The paper names no comparison point; the proposed
   test is 2024 Q2 to 2029 Q2 within one vintage, which ONS revises heavily.

## Series problems

- **Neighbourhood police, manifesto version.** The 2023 baseline is not
  comparable after the Home Office revalidated function data from 2024; the
  pledge shows as unavailable (`seriesBreak`) until a comparable baseline is
  chosen.
- **40,000 appointments.** NHS England's "additional elective activity" series
  appears to have stopped after the year to June 2025. A replacement series is
  needed for later years.
- **Potholes.** DfT publishes no national count; only council-level
  transparency reports.

## Values still to confirm by hand

- Dental and mental health workforce baselines: NHS England Digital blocks
  scripted downloads.

## Coverage gaps

- Not yet registered: other parties' pledges, and the Scottish, Welsh and
  Northern Ireland governments.
- Dropped for want of a pre-election baseline: quadrupling offshore wind.
