# intake-sla Phase 1 plan: pure engines and fixtures

**Built** (note added 2026-12-08; results in `NEXT.md` and `CLOSEOUT.md`). The text below is the plan as written.

This plan was written at the Phase 0 gate; Phase 1 begins in its own session after Shane has reviewed
the PRD and this plan (or left the defaults standing).

Branch `phase-1` from `main` once the kickoff pull request is merged; one draft pull request. Nothing in this phase
touches Prisma, a route, the database or the UI. No dependency is added: the engines use `zod`, which the template
already has, and nothing else.

## Start conditions

1. The kickoff pull request is merged, or Shane has said to branch from `kickoff`.
2. `docs/intake-sla/DECISIONS.md` has been read for rows added since this plan; a decision there beats this plan.
3. If a default behind a worked example was changed (PRD section 17), the affected examples were re-derived by hand in
   the PRD **before** any fixture is written.

## Order of work

Fixtures first, then the failing test, then the code. One commit per step, naming its files.

| Step | What | Files |
|---|---|---|
| 1.1 | Scripts in `package.json`: `test:desk`, `desk:lint`, `desk:eval`, `fixtures:check`. `desk:eval` prints `0 cases` and exits 0 until 1.11 | `package.json`, `scripts/desk/lint.ts`, `scripts/desk/eval.ts`, `scripts/desk/fixtures-check.ts` |
| 1.2 | Illustrative configuration, exactly as the PRD states it | `config/desk/calendar.json`, `sla-policy.json`, `routing-rules.json`, `sizes.json`, `capacity.json`, `aging.json`, `assist-keywords.json`, `forms/*.json` (six types) |
| 1.3 | **Golden fixtures, committed before any engine code.** One JSON file per family, each case carrying its PRD id, inputs and expected output; a manifest with each file's SHA-256 | `fixtures/golden/{calendar,forms,routing,lifecycle,clocks,capacity,aging,assist}.json`, `fixtures/golden/MANIFEST.json`, `fixtures/README.md` |
| 1.4 | Canonical JSON (sorted keys, no whitespace) and SHA-256 helper for tests | `src/lib/desk/canonical.ts` |
| 1.5 | Desk time: parse and format `YYYY-MM-DDTHH:MM`, days-from-civil and back, weekday, all in integers | `src/lib/desk/time.ts` |
| 1.6 | Calendar: validate, hours for a date, `businessMinutesBetween`, `addBusinessMinutes` (WE-01 to WE-06) | `src/lib/desk/calendar.ts` |
| 1.7 | Forms: definition schema, `validateSubmission` (FV-01 to FV-03) | `src/lib/desk/forms.ts` |
| 1.8 | Routing: rules schema, load-time validation, `route` (RT-01 to RT-06) | `src/lib/desk/routing.ts` |
| 1.9 | Lifecycle: event schema, transition table as data inside the module, `replay` returning state, per-event codes and the facts the clocks need (WE-18 and the event lists of WE-07 to WE-17) | `src/lib/desk/lifecycle.ts` |
| 1.10 | Clocks: policy lookup, counting intervals from the replay, `clocks(events, config, now)` (WE-07 to WE-17) | `src/lib/desk/sla.ts` |
| 1.11 | Capacity and aging (CP-01 to CP-04, AG-01); `desk:eval` now runs every golden case | `src/lib/desk/capacity.ts`, `src/lib/desk/aging.ts`, `scripts/desk/eval.ts` |
| 1.12 | Assist: `ModelPort`, `FakeModel`, output check, template fallback (AI-01 to AI-03) | `src/lib/desk/assist.ts` |
| 1.13 | Oracle: a second implementation of calendar and clock arithmetic in Python stdlib, walking minute by minute with `datetime`; a seeded case generator; a vitest that runs the generated cases through the engines and compares with the oracle's committed answers | `tools/oracle.py`, `tools/gen_cases.py`, `tools/test_oracle.py`, `fixtures/generated/cases.json`, `fixtures/generated/expected.json`, `tests/desk/oracle.test.ts` |
| 1.14 | Shuffle and determinism tests; `desk:lint` complete | `tests/desk/determinism.test.ts`, `scripts/desk/lint.ts` |
| 1.15 | CI: add the Phase 1 commands to the existing workflow as extra steps (no step removed or reordered) and a Python step for the oracle's tests | `.github/workflows/ci.yml` |
| 1.16 | `PHASE-2-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## How the fixtures are made

- Each golden case is transcribed from the PRD by hand: the inputs as the PRD states them, the expected values as the
  PRD prints them in bold. Where the PRD gives several `now` values for one request, each is its own case with the
  same event list.
- The transcription is committed in step 1.3, before `src/lib/desk/` exists, so no expected value can be shaped by
  what the code happens to produce. The manifest's hashes make a later edit visible; `fixtures:check` fails on one.
- A golden case states only what the PRD states. A field the PRD is silent on is not asserted.
- If the engine and a golden case disagree: stop. Write both derivations in `NEXT.md`. The PRD's hand derivation is
  presumed right until Shane says otherwise; if it is the PRD that is wrong, the fix is a PRD edit plus a
  `DECISIONS.md` row plus regenerated manifest hashes, in one commit that says so.

## The oracle

- `tools/oracle.py` answers three questions for a calendar: minutes between two desk times, a desk time plus n
  business minutes, and a clock's elapsed minutes given counting intervals and `now`. It walks one minute at a time
  with Python's `datetime`, so it shares no date arithmetic and no interval logic with the TypeScript engines.
- `tools/gen_cases.py --seed 20261207` writes the generated cases: calendars (weekly patterns with gaps, closed dates,
  special hours), spans up to 60 days, and counting-interval lists. The seed and the count are fixed and printed.
- The oracle's answers are committed. The vitest compares; it does not need Python. CI also runs the oracle's own
  unit tests and regenerates the answers to prove the committed file is what the oracle prints.
- Agreement between two implementations by the same author, from the same PRD, is agreement between two readings of
  one text. It is reported as a count, never as proof.

## `desk:lint`

Fails on any of these under `src/lib/desk/`: an import that is not relative-within-the-directory or `zod`; `Date`,
`Date.now`, `new Date`, `Math.random`, `process.env`, `fetch`, `parseFloat`, `toFixed`, `Number.EPSILON`; a `/`
division that is not wrapped by the module's one `idiv` helper; the strings `prisma`, `@/core`, `@/modules`, `@/app`,
`anthropic`, `openai`.

## Tests

- Golden: one vitest per family reads its fixture file and asserts every stated field.
- Known answers for desk time: 1970-01-01 is a Thursday; 2027-01-01 is a Friday; 2028-02-29 exists and 2027-02-29
  does not; the day after 2027-12-31 is 2028-01-01.
- Calendar validation: overlapping intervals, an unsorted day, a date both closed and special, an empty week, each
  refused with `CALENDAR_INVALID`; a target unreachable in 366 days gives `CALENDAR_EXHAUSTED`.
- Lifecycle: every cell of the PRD's event table (each event from each state, each actor role) against the expected
  code, generated from the table, so a missing transition cannot hide.
- Clocks: for every golden request, `elapsed_min` is non-decreasing in `now`, and a clock that is `met`, `missed` or
  `cancelled` at some `now` has the same status at every later `now`.
- Properties (seeded, counts printed): `businessMinutesBetween(a, addBusinessMinutes(a, n)) = n`;
  `between(a, b) + between(b, c) = between(a, c)`; `addBusinessMinutes(a, n)` is the earliest such time.
- Determinism: canonical output is byte-identical across two runs and across reordered configuration keys.

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 1: `desk:eval` reproduces every golden case and prints the count; `desk:lint` and
`fixtures:check` clean; the oracle agrees on every generated case, count and seed printed; the shuffle test passes;
the template's gate is green in CI; `PHASE-2-PLAN.md` written. Then stop.

## What may not run in a cloud session

`npm ci` ends with exit 1 there because its `postinstall` (`prisma generate`) cannot download the engine. The Phase 1
engine tests import nothing from Prisma, so `npx vitest run tests/desk`, `desk:eval`, `desk:lint`, `fixtures:check`
and the Python oracle are expected to run locally. Typecheck of the whole tree, the template's tests and the build
need the generated client: record the error and let CI decide.

## Risks

- **A transcription slip between the PRD and a fixture.** Mitigation: each case carries its PRD id; a second pass
  reads every fixture against the PRD before step 1.4; the manifest freezes them.
- **The `due_at` rule for edge states** (paused at exactly the target, stopped clocks). Mitigation: PRD section 8.2
  states each; any state the PRD is silent on is listed in `NEXT.md`, not guessed into a fixture.
- **Integer division sign** for negative values (`free_min` can be negative; utilisation cannot). Mitigation: `idiv`
  is defined only for a non-negative dividend and a positive divisor and throws otherwise.
- **Whole-word matching in the fake assist** across punctuation and multi-word keywords. Mitigation: the tokenising
  rule is written as a D-row before the code, with AI-02's "Lisbon" as its test.

## Decisions for Shane (Phase 1)

Defaults are in force; accepting them needs no reply.

1. **Oracle language.** (a) Python stdlib in `tools/`, as knotwork and turnstile do; a different language and a
   different date library make the second reading more independent. (b) TypeScript only, as optbook did, which keeps
   the repository to one language. **Default: (a).**
2. **Fixture form.** (a) JSON files under `fixtures/golden/` with a hashed manifest. (b) A fenced block inside a
   Markdown document, extracted and hashed, as optbook did. **Default: (a)**: this phase is allowed to commit data.
3. **How many generated cases.** (a) A fixed 2,000, the same as optbook's seeded set, chosen so the vitest stays
   quick; the number is a choice, not a coverage claim. (b) Another number you prefer. **Default: (a).**
4. **Desk-time precision.** (a) Whole minutes. (b) Seconds. **Default: (a)**: every target is in minutes and nothing
   in the PRD needs finer.
5. **A day's interval may end at `24:00`, and may a shift cross midnight?** (a) `24:00` allowed as an end; a shift
   that crosses midnight is written as two intervals on two days. (b) Allow an interval whose end is before its
   start. **Default: (a).**
6. **CI for Phase 1.** (a) Add steps to the existing `ci` job. (b) A separate `desk` job so the engine checks report
   on their own line. **Default: (a)**, which keeps the check-run names the merge rule already knows.
