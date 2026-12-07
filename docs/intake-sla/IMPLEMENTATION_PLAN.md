# intake-sla: implementation plan

Implements `PRD.md`. `DECISIONS.md` outranks both. One phase per session; each stops at its gate, writes the next
phase's plan, and waits for review. No phase starts while the previous phase's exit criteria fail.

Sizes are in sessions and are a guess, not a measurement.

| Phase | Scope | Branch | Guess |
|---|---|---|---|
| 0 | Clone setup | `kickoff` | done in the kickoff run |
| 1 | Pure engines and fixtures | `phase-1` | 1 |
| 2 | Schema and persistence | `phase-2` | 1 to 2 |
| 3 | UI | `phase-3` | 2 |
| 4 | Demo seed, e2e and closeout | `phase-4` | 1 |

## Phase 0: clone setup

**Scope.** Copy the saas-foundation v1.7.0 tree (no shared history, D-003). `npm run new-project -- intake-sla 9100`.
Remove `billing` by the template's recipe (D-006). Keep CI as the template ships it. Kickoff kit and scope-honesty
block in place.

**Exit criteria.**

1. CI on the pull request is green: job `ci (off)` (lint, typecheck, migrate, vitest, Playwright against a production
   build) and job `modules-removed` (`foundation:check-modules`, which includes drift against the scratch base).
2. `npm run foundation:drift` prints clean against v1.7.0 with `billing` removed.
3. `git ls-files | grep -iE "\.env|secret|credential|\.pem$|\.key$"` lists only `.env.example` and template source
   files whose names contain those words.
4. No template-owned path differs from the tag except by the removal recipe.

## Phase 1: pure engines and fixtures

**Scope.** Everything under `src/lib/desk/`: desk time and calendar arithmetic, form validation, routing, the
lifecycle replay, both SLA clocks, capacity, aging, the fake assist. Illustrative configuration under `config/desk/`.
Golden fixtures transcribed from the PRD's worked examples before any engine code. A Python stdlib oracle for the
calendar and clock arithmetic and a seeded generator. No database, no route, no schema, no UI.

Detail: `PHASE-1-PLAN.md`.

**Exit criteria.**

1. `npm run desk:eval` reproduces every golden case exactly and prints the count.
2. `npm run desk:lint` is clean: no forbidden import or token under `src/lib/desk/`.
3. `npm run fixtures:check` is clean: the golden file's SHA-256 matches the recorded one, and `fixtures/` has no
   uncommitted change.
4. The oracle agrees with the engines on every generated case; the count and the seed are printed.
5. The shuffle test passes: configuration documents with their keys reordered give byte-identical output.
6. The template's gate is unchanged and green in CI: lint, typecheck, test, build, drift, check-modules.
7. `docs/intake-sla/PHASE-2-PLAN.md` is written. Stop.

## Phase 2: schema and persistence

**Scope.** `prisma/schema/intake.prisma`: `Request`, `RequestEvent` (append-only, trigger), `DeskProfile`, `Team`,
`TeamMember`, `TimeOff`, `Queue`, and versioned configuration documents (`DeskConfigVersion`). Back-relations in
`core.prisma` on lines ending `// app`. RLS policies, export hooks, harness rows. A store that appends events with
"now" from `src/core/clock.ts`, converts instants to desk time at the edge with the calendar's fixed offset, and
reads state and clocks by replaying through the Phase 1 engines. Server actions built by `orgAction` for every event.
The desk-role checks of PRD section 12. No UI beyond what the tests need.

**Exit criteria.**

1. Structure tests: no model has a due-date, clock-status or elapsed column; state changes only through the one
   lifecycle function; every org-owned table has `orgId`, an RLS policy, an export entry and a harness row.
2. `RequestEvent` refuses UPDATE and DELETE (integration test expects the trigger's exception).
3. Every golden lifecycle case, cast through the store and read back, gives the same output as `desk:eval`.
4. A requester reading another person's request gets `notFound()`, identical to a missing id.
5. The template's invariants INV-01 to INV-42 pass with the new actions discovered by the harness.
6. CI green, including `prisma migrate deploy` on Postgres 17 and the migration-equals-schema check.
7. `PHASE-3-PLAN.md` written. Stop. The pull request touches migrations, so Shane merges it.

## Phase 3: UI

**Scope.** Under `src/app/o/[org]/desk/`: submit (form picker, typed form, optional assist on the fake), my requests,
request page (state, both clocks, due time, the event log, the actions the viewer may take), triage queue (routing
suggestion, accept with queue, size and priority), team queue, manager views (breaches, at risk, aging, capacity,
intake), configuration pages (read-only view of the current versions; editing by upload of a validated document).

**Exit criteria.**

1. e2e: a requester submits, a triager asks for information and accepts, a lead starts and delivers, the requester
   accepts; the clocks shown match the engines at each step under a fixed test clock.
2. e2e: the manager views show the engines' numbers for a fixed fixture org.
3. Every status is shown as a word, not colour alone; the pages fit 390 px wide with no sideways page scroll; an
   automated accessibility scan reports no violations on each desk page (the scan is not an audit and is described as
   what it is).
4. The app works with the assist off; with it on, the page labels the draft as coming from a fake model.
5. `PHASE-4-PLAN.md` written. Stop.

## Phase 4: demo seed, e2e and closeout

**Scope.** A synthetic demo org (an invented company, invented people on `example.com`) with requests in every state,
at least one breach, one at-risk request, one paused request and one over-committed team, generated deterministically
from a fixed "today". `docs/DEMO.md` click-through. README rewritten around the product, the scope-honesty block
unchanged. A closeout note of what was built, what was verified and how, and what was not.

**Exit criteria.**

1. `npm run seed:desk` is idempotent and refuses a cloud database, as the template's seed does.
2. The demo script works end to end on the seeded data in e2e.
3. Every number in the README and the demo script was printed by a command in the repository, named beside it.
4. Full gate green in CI.

## Risks

| Risk | Mitigation |
|---|---|
| A hand-derived expected value is wrong | Shown arithmetic in the PRD; a reviewing agent recomputed them; the Phase 1 oracle is a second implementation; a disagreement stops the run |
| The rules are internally consistent but not what a real desk wants | The numbered Decisions for Shane; every rule is data or a named decision |
| Calendar arithmetic by hand-rolled civil dates is subtly wrong | Known-answer tests for weekdays and month ends; the oracle uses Python's `datetime` instead, so the two share no date code |
| Recomputing clocks under changed configuration rewrites history | PRD Decision 11, to be settled before Phase 2 |
| The cloud session cannot generate the Prisma client | Record it; CI is the gate; Phase 1 engine tests need no client |
| The template moves on | `foundation:status` at the start of each phase; upgrades are hand ports with no shared history |
