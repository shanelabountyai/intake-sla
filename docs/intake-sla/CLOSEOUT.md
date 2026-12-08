# intake-sla closeout (2026-12-07)

A learning and portfolio project. Not deployed; synthetic data only; the assist is a fake model.

## Built

| Phase | What |
|---|---|
| 1 | Pure engines under `src/lib/desk/`: calendar, forms, routing, lifecycle, SLA clocks, capacity, aging, fake assist; golden fixtures and a Python oracle |
| 2 | Schema, append-only event log, versioned configuration, the store |
| 3 | Desk pages: requests, triage, team queue, manager views, configuration, people; design per `DESIGN-BRIEF.md` |
| 4 | `seed:desk`, `docs/DEMO.md` and its e2e walk, README |

## Verified, and how

Run locally on 2026-12-07, as printed:

| Command | Printed |
|---|---|
| `npm run desk:eval` | `70 cases, 70 match, 0 differ` |
| `npm run desk:lint` | `12 files under src/lib/desk, 0 problems` |
| `npm run fixtures:check` | `23 files, 0 problems` |
| `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |
| `python3 -I -m unittest discover tools` | `Ran 4 tests`, `OK` |
| `npm run test:desk` | `Tests 335 passed (335)` |
| `npm test` | `Tests 774 passed \| 25 skipped (799)` |
| `npm run typecheck`, `npm run lint` | exit 0; one warning, an unused argument in `src/app/org-hooks.ts` |
| `npm run test:e2e` | `20 passed` |

## Not verified

- `foundation:check-modules` was not run locally; CI runs it.
- The `RLS_MODE=enforce` leg was not run for `seed:desk`; CI runs that leg only when `RLS_ENFORCE=1` is set.
- The Node on this machine is 26.3.1; the project states Node 22, which CI uses.
- No accessibility audit: a small structural check only (D-047). No contrast, keyboard or screen reader testing in CI.
- No load testing. List pages replay every request on each read.
- The e2e specs compare status, due time, request lists and capacity numbers, not each row's used or remaining minutes.
- Whether the illustrative targets, sizes, bands and calendar resemble any real team's. The calendar has a fixed UTC offset.
- PRD section 15 lists the limits of the rules themselves.

## Known limits recorded after the five-lens review (2026-12-08, D-061)

Review items 6 to 22 (draft PR #7, `docs/reviews/FIVE-LENS-2026-12-07.md`) are not planned, except item 10 (D-062).
These are recorded as limits rather than fixed:

- **No way to make the first desk manager in a fresh org (item 8).** People and Configuration need a desk manager
  profile, and only `npm run seed:desk` creates one. In an org made through `/onboarding`, the owner gets a 404 on
  both pages. The demo org is unaffected.
- **The RLS enforce leg is opt-in and was off through the build (item 6).** CI runs a second leg with the app role and
  `RLS_MODE=enforce` only while the repository variable `RLS_ENFORCE` is `1`. The 25 skipped tests in `npm test` are
  the invariant suites that need that leg (`tests/invariants/inv-29-33-rls.test.ts`). Shane is turning it on
  (D-061); the first result will be recorded in `NEXT.md`.
- **Answers carry no text (item 9).** `provide_info`, `requester_reply` and `deliver` have no payload (PRD 4.2), so the
  requester's answer and the delivery itself travel outside the desk.
- Items 11 to 22 are listed with evidence in the review file.
