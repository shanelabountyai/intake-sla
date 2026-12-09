# NEXT

## ▶ 2026-12-08 (local, Sonnet): PR #12 merged on Shane's choice (D-064). **No next item.** **Not deployed.**

CI on `4724094`: `npm test` 782 passed / 25 skipped, e2e 20 passed. One green e2e run does not show D-063 fixed the
cause; the replaced brief was seen once. Nothing was run on the laptop. `gh variable list` printed nothing, so
`RLS_ENFORCE` is not set. The "You:" steps below still stand.

---

## ▶ 2026-12-08 (cloud, Opus, Shane in chat): "go with your recos" (D-061). Branch `reco-2026-12-08`, one draft PR. PR #7 merged as the review record. **Not deployed.**

Replaces the three "You:" steps of the two 2026-12-08 sections below: the thesis is reworded, and the history and
audit question is now one "You:" step here.

- **Built:** `desk:lint` now fails on float literals, on `Math.*` other than `max`/`min`/`abs`, and on `**` (D-062,
  five-lens item 10), with `tests/desk/lint.test.ts` (8 cases). The new-request form stays disabled until it has
  hydrated (D-063): the likely cause of the one run in which the typed brief was not what got submitted. **Not
  reproduced**; CI's e2e run on the PR is the first test of the change.
- **Recorded:** known limits for review items 6, 8 and 9 in `CLOSEOUT.md`; the thesis at `PRD.md:30` reads as Shane's
  working thesis.
- **Gate here, as printed:** `desk:lint` `12 files under src/lib/desk, 0 problems`; `desk:eval` `70 cases, 70 match,
  0 differ`; `fixtures:check` `23 files, 0 problems`; `vitest run tests/desk` `Tests 343 passed (343)`;
  `foundation:drift` `clean against v1.7.0 (modules removed: billing)` (local tag, D-012); `eslint` on the three
  changed code files exit 0. **Not run here:** `npm test`, typecheck, build, e2e (no Prisma engine in this session).
  CI is the gate.

### You:

- **You:** set the repository variable `RLS_ENFORCE` to `1` (Settings → Secrets and variables → Actions → Variables).
  The next CI run then has an `enforce` leg; if it fails, that is new information about Phase 2 to 4 code, not a
  regression from this branch.
- **You:** check whether the weaknesses the removed `audit/` notes describe in your other projects are still open
  (history at `6982b0d` keeps them readable). Rewriting history was not chosen.
- **You:** from earlier, if not done: port 9100 in the port table in `~/.claude/CLAUDE.md`; the intake-sla row in
  saas-foundation's `CLONES.md`; recreate your local test database (its demo org is named `acme`); read LinkedIn posts
  197 and 198 before posting.

---

## ▶ 2026-12-08 (local, Sonnet): PRs #9 and #11 reviewed (no must-fix) and merged on Shane's choice (D-060). **No next item.** **Not deployed.**

Replaces the "merge PR #9, then PR #11" step below. The other two steps and the open items there still stand.

---

## ▶ 2026-12-08 (local, Sonnet): reopened for five-lens items 1 to 5 (D-057 to D-059). PR #9 (`spikes/` removed; PR #10 had removed the rest) and PR #11 for items 2 to 5. **Not deployed.**

The contrast figures further down (Phase 3 entry) came from a script that was not committed; no command in this
repository prints them. Items 6 to 22 of the review (draft PR #7) are not planned.

Local gate: typecheck clean, lint 0 errors / 1 warning, `foundation:drift` clean. `npm run test:e2e`, five full runs:
`demo.spec.ts` and `security-pages.spec.ts` fail every time because the local test database has the demo owner's org
named `acme`, not `Acme Studio` (CI starts clean). **Open:** in the first run only, the brief typed into the new-request
form was not what got submitted (the assist's prefill was). Not seen in the four full runs or one single run after;
cause unknown, `new/form.tsx` unchanged. The demo spec now checks the box's value before submit and the panel after.

### You:

- **You:** merge PR #9, then PR #11.
- **You:** the thesis sentence at `docs/intake-sla/PRD.md:30` is stated as fact; reword it as your position if you want.
- **You:** git history still holds `audit/`, `CLONES.md` and `docs/audits/`. Check whether any weakness it names is still open, and check other public clones.

---


## ▶ 2026-12-08 (cloud, scheduled, unattended): closure check on `closure/2026-12-07`. Nothing missing; nothing built. **Not deployed.**

A portfolio piece on synthetic data, not live. Start check passed: Phase 4 (PR #5) and closeout 4.6 (PR #6) are merged
to `main` (`de7a742`); no branch had a commit in the 90 minutes before 14:25 UTC. The five closeout items were all
present, so this run only recorded the check: `docs/RELEASE_NOTES.md` (new top section) and **D-055**. Live
verification does not apply (not deployed): `gh api .../deployments` printed `0`. CI on `main` `de7a742`:
`ci (off)` success, `modules-removed` success. No `npm` gate was run: the change is three Markdown files.

**Open before showing this** (five-lens review, draft PR #7, not edited by this run): (1) remove `audit/` and
`CLONES.md` from the public tree; (2) show the requester's submitted fields on the request page. The review's
eight decisions are in the PR #7 body.

### You:

- **You:** decide on the five-lens review's decision 1 (`audit/` and `CLONES.md`, and whether history matters) before pointing anyone at the repository.
- **You:** decide whether to reopen the project for must-fix item 2, or record it as a known limit.
- Merged on Shane's word (D-056).

---


## ▶ 2026-12-07 (local, Sonnet): step 4.6 on `closeout-4.6`. Brief published, cost review recorded (D-053). LinkedIn drafts 197 and 198 queued. **Closeout done; PR #6 merged (D-054). No next item.** **Not deployed.**

URLs are in `docs/RELEASE_NOTES.md`. Gate re-run today on `main`: `desk:eval` 70 match, `desk:lint` and `fixtures:check`
0 problems, `test:desk` exit 0, `npm test` 774 passed / 25 skipped. Not re-run: e2e (20 passed in CLOSEOUT.md).

### You:

- **You:** read posts 197 and 198 in the Ledger before posting.
- **You:** share the brief from its Share menu when you want others to open it.

---

## ▶ 2026-12-07 (local, Sonnet): Phase 4 steps 4.1 to 4.5 built on `phase-4`, reviewed and merged (PR #5, D-052). Next: **step 4.6**. **Not deployed.**

Built: `npm run seed:desk` (org `larkfield`, `--today`, `--reset`), `tests/integration/desk-seed.test.ts`,
`e2e/desk-demo.spec.ts`, `docs/DEMO.md`, README rewrite, `docs/intake-sla/CLOSEOUT.md`. Decided: **D-050**, one
foundation patch (`FOUNDATION_PATCHES.md`). The local dev database had no desk tables until this session applied the
migrations. Gate output is in CLOSEOUT.md (`npm test` 774 passed / 25 skipped; e2e 20 passed).

**Open (4.6):** exec brief, LinkedIn drafts, cost review; URLs go in `docs/RELEASE_NOTES.md`.

### You:

- **You:** nothing blocking. Optional: `CLAUDE.md`'s laptop setup line names `seed:demo` but not `seed:desk`.

---

## ▶ 2026-12-07 (local, Sonnet): Phase 3 reviewed and merged (PR #4, D-049). Next: **Phase 4**, `docs/intake-sla/PHASE-4-PLAN.md`, in a fresh session from `main`. **Not deployed.**

Review fixes (D-048): the manager page no longer fails when a size an open request holds is removed from the current
configuration; request tables gained a Team column. After them: `test:desk` 335 passed, `npm test` 771 passed /
25 skipped, full e2e 19 passed. Still narrow: the e2e specs compare status, due time, request lists and capacity
numbers, not each row's used or remaining minutes.

### You:

- **You:** nothing blocking. Optional: an axe dev dependency; PHASE-4-PLAN decision 1 (default (a)).

---

## ▶ 2026-12-07 (local, Sonnet): Phase 3.8 and 3.9, before the review.

`e2e/desk-manage.spec.ts`: manager views compared with the engines on a fixture org (exit criterion 2); every desk
page at 390 px and a small structural check, not axe (criterion 3, **D-047**); submit works and the assist's presence
matches `AI_ENABLED` (criterion 4). The check found one table with no name on the request page; it is named now.
`docs/intake-sla/PHASE-4-PLAN.md` written (criterion 5). Its decision 1 (the seed's "today") is at default (a).

| Command | Exit | Printed |
|---|---|---|
| `npm run desk:eval` | 0 | `desk:eval: 70 cases, 70 match, 0 differ` |
| `npm run desk:lint` / `fixtures:check` / `foundation:drift` | 0 | `0 problems` / `0 problems` / `clean against v1.7.0` |
| `npm run test:desk` | 0 | `Tests 334 passed (334)` |
| `npm test` | 0 | `Tests 770 passed \| 25 skipped (795)` |
| `npm run typecheck` / `lint` / `build:test` | 0 | lint: the template's 1 warning |
| `npm run test:e2e` (full) | 0 | `19 passed (36.9s)` |
| `AI_ENABLED=0 npm run test:e2e -- e2e/desk-manage.spec.ts` | 0 | `4 passed` |

**Not run:** `foundation:check-modules` (CI runs it).

---

## ▶ 2026-12-07 (local, Sonnet): step 3.7b built on `phase-3` (design brief implemented). Next: finish 3.8, then 3.9.

`src/app/desk.css` (tokens, light and dark, element styles app-wide, `desk-` components), status pills and state
chips, desk tabs with `aria-current`, request page in two columns, manager index with counts, no inline `style=` left in
desk pages. No new dependency. Skipped: the optional capacity bar.

| Command | Exit | Printed |
|---|---|---|
| `npm run desk:eval` | 0 | `desk:eval: 70 cases, 70 match, 0 differ` |
| `npm run desk:lint` / `fixtures:check` / `foundation:drift` | 0 | `0 problems` / `0 problems` / `clean against v1.7.0` |
| `npm run test:desk` | 0 | `Tests 334 passed (334)` |
| `npm test` | 0 | `Tests 770 passed \| 25 skipped (795)` |
| `npm run typecheck` / `lint` / `build:test` | 0 | lint: the template's 1 warning |
| `e2e/desk-lifecycle.spec.ts` | 0 | `2 passed` |

A throwaway spec (not committed) took 40 screenshots (10 desk screens, 390 and 1280 px, light and dark) and found no
page wider than its viewport. Exit criterion 3 still needs that check committed, plus the accessibility scan. A
contrast script over the token pairs printed a minimum of 5.36 (light) and 6.59 (dark). A manager session in e2e needs
`User.totpEnrolledAt` and `Session.mfaAt` set (the template forces two-factor for owners).

---

## ▶ 2026-12-07 (local, Opus): Phase 3 in progress on branch `phase-3`, draft PR. Steps 3.1 to 3.7 built, 3.8 half done. **Not deployed.**

Shane merged Phase 2 through this session (PR #3, merge `7e8acd0`, D-044) and chose Opus for Phase 3. PHASE-3-PLAN
decisions 1 to 3 are at their defaults (a, a, a). A side agent flagged that a bad form entry became a dead request.
Shane chose to check before writing (**D-045**): a UI submit with field errors writes nothing and keeps the typed values.

### What was built

- **3.1 store:** `listRequests` (requesters see their own, the desk sees all, one `now`, a request that cannot be
  replayed listed with its engine code), `deskIdentity`, `people`. `RequestView` gains `now`, `may` (the engine's
  `TABLE` asked with an empty payload: OK or MISSING_FIELD means the viewer may send it), the stored `code` and `cfg`.
- **Actions:** typed submit (decision 2a, `src/app/desk/form-input.ts`), revalidation, a rejected code reported in the
  form, `uploadConfig` (3a), `setDeskProfile`, `addTimeOff`, `removeTimeOff` (org.update, notFound across orgs; the
  harness fixture gains a fixed `timeOff` id).
- **Pages** under `src/app/o/[org]/desk/`: my requests, new (form picker, FakeModel suggestion and draft labelled as a
  fake, client `SubmitForm`), request `r/[id]`, triage, team, manage (PRD 10), config, people. A Desk link in the org nav.
  Every page prints `data-desk-now` (decision 1a).
- **e2e:** `e2e/desk-lifecycle.spec.ts`: exit criterion 1 (submit, request info, provide info, accept with routing
  prefill, start, deliver, accept delivery; clocks checked against `clocks()` at the printed desk time after each step)
  and D-045 (nothing written, value kept).

### Gate output (local, this Mac, as printed)

| Command | Exit | Printed |
|---|---|---|
| `npm run desk:eval` | 0 | `desk:eval: 70 cases, 70 match, 0 differ` |
| `npm run desk:lint` | 0 | `desk:lint: 12 files under src/lib/desk, 0 problems` |
| `npm run fixtures:check` | 0 | `fixtures:check: 23 files, 0 problems` |
| `npm run foundation:drift` | 0 | `foundation:drift: clean against v1.7.0 (modules removed: billing)` |
| `npm run test:desk` | 0 | `Test Files 14 passed (14)`, `Tests 334 passed (334)` (+3 form-input) |
| `npm run typecheck` | 0 | (no output) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)`: the template's unused `orgId`, as before |
| `npm test` | 0 | `Test Files 58 passed (58)`, `Tests 770 passed \| 25 skipped (795)` |
| `npm run build:test` | 0 | `✓ Compiled successfully` |
| `playwright test e2e/desk-lifecycle.spec.ts` | 0 | `2 passed (10.5s)` |

**Not run:** the full e2e sweep (CI runs it), `foundation:check-modules`.

### Next: 3.7b (implement the design brief), then finish 3.8, then 3.9 (fresh session)

0. **3.7b first:** implement `docs/intake-sla/DESIGN-BRIEF.md` section 6 (Shane asked for the brief and its
   implementation at the right point: after the pages exist, before the 390 px and accessibility checks, D-046).
   Model: Sonnet fits CSS and markup; the brief's decisions 1 to 3 are at their defaults. Keep `e2e/desk-lifecycle.spec.ts`
   green; send Shane screenshots at 390 px and 1280 px, light and dark.
1. `e2e/desk-manage.spec.ts`: exit criterion 2. Seed a fixed fixture org with past-dated events (as
   `tests/fixtures/app.ts` does) and compare the manager views with the engines at the printed `now`.
2. Exit criterion 3: every desk page at 390 px with no horizontal page scroll; an accessibility scan. **No axe
   dependency is installed.** Write a small check (labels, alt, headings, landmark, contrast not covered) and describe
   it as what it is, or ask Shane before adding `@axe-core/playwright`.
3. Exit criterion 4: run the app with `AI_ENABLED=0` (the new-request page says the assist is off).
4. 3.9: `PHASE-4-PLAN.md`, DECISIONS, NEXT; mark the PR ready; merge if green (D-009: no migration in this PR).

### You:

- **You:** nothing blocking. Optional: say whether an axe dev dependency is acceptable for the accessibility scan.
- **You (optional):** DESIGN-BRIEF decisions 1 to 3 (ledger look, dark mode, app-wide base styles); defaults are in force.

---

## ▶ 2026-12-07 (local, Opus): Phase 2 built on branch `phase-2`, draft PR. **Not deployed.** Stopped at the Phase 2 gate.

**The PR adds Prisma migrations, so Shane merges it (D-009).** Phase 3 starts after that, from `docs/intake-sla/PHASE-3-PLAN.md`.

### What was built

- **Local test database** (start condition 4): `npm run db:setup` created `intake_sla` and `intake_sla_test`, wrote
  `.env.local` and `.env.test` (gitignored; pool capped `connection_limit=10`, app role `intake_sla_app_rw`).
- **Schema** (`prisma/schema/intake.prisma`): `DeskProfile`, `TimeOff`, `DeskConfigVersion`, `Request`, `RequestEvent`;
  each has `orgId`. No derived column. 3 back-relation lines in `core.prisma` ending `// app`.
- **Migrations:** `20261207000000_intake_init` (tables, `CHECK` on the closed set of result codes, triggers refusing
  UPDATE/DELETE on `RequestEvent` and `DeskConfigVersion` while the org exists) and `20261207000001_rls_policies_intake`
  (`npm run rls:policies`, 23 tables).
- **Store** (`src/app/desk/`): `edge.ts` (UTC ↔ desk time), `config-store.ts` (versioned documents, v1 seeded from
  `config/desk/`, `writeConfig` with an audit row, pinned `configAt`), `store.ts` (`submit`, `append` with the request
  row locked, `requestView`).
- **Actions:** 17 in `src/app/o/[org]/desk/actions.ts` (submit + 16 events), each built by `orgAction` with
  `ref('request')`, `start` with `ref('member')`.
- **Export hooks and harness rows** for the 5 tables.
- **Tests:** `tests/desk/edge.test.ts`, `tests/desk/structure.test.ts`, `tests/integration/desk-store.test.ts`.
- **Decisions:** D-039 (pin the whole config set per request), D-040 (schema shape, refusals, trigger rule), D-041
  (WE-18), D-042 (local tag, billing statements removed from the generated migration, no schema-diff check in CI).
- `PHASE-3-PLAN.md` with 3 decisions for Shane (defaults in force).

### Gate output (local, this Mac, as printed)

| Command | Exit | Printed |
|---|---|---|
| `npm run desk:eval` | 0 | `desk:eval: 70 cases, 70 match, 0 differ` |
| `npm run desk:lint` | 0 | `desk:lint: 12 files under src/lib/desk, 0 problems` |
| `npm run fixtures:check` | 0 | `fixtures:check: 23 files, 0 problems` |
| `npm run test:desk` | 0 | `Test Files 13 passed (13)`, `Tests 331 passed (331)` (Phase 1: 319; +12 edge and structure) |
| `python3 -I -m unittest discover tools` | 0 | `Ran 4 tests` … `OK` |
| `npm run typecheck` | 0 | (no output) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)`: the template's unused `orgId` in `src/app/org-hooks.ts`, as before |
| `npm run foundation:drift` | 0 | `foundation:drift: clean against v1.7.0 (modules removed: billing)` |
| `npm test` (local Postgres 17) | 0 | `Test Files 57 passed (57)`, `Tests 765 passed \| 25 skipped (790)`. Baseline before Phase 2 on the same DB: 704 passed, 20 skipped |
| invariants + store test, RLS enforce (app role) | 0 | `Test Files 26 passed (26)`, `Tests 266 passed \| 1 skipped (267)` |
| `npm run build:test` | 0 | `✓ Compiled successfully` |

In `tests/integration/desk-store.test.ts` (49 tests): 40 golden replay/clocks/aging cases cast through
`submit()`/`append()` and read back through `requestView()` equal `desk:eval`'s output byte for byte once user ids
are mapped back to fixture names, and each stored code equals the replayed code; WE-18 is refused by `append()` and,
written directly, reads back equal (D-041). These are counts of agreement, not proof of correctness.

**Not run locally:** `npm run test:e2e`, `foundation:check-modules`. CI runs them.

### Next

1. Shane reviews and merges the Phase 2 PR (it has migrations).
2. **Phase 3** in a fresh session from `PHASE-3-PLAN.md`. Model: Sonnet is defensible for UI wiring; Opus if the
   request page's "actions the viewer may send" logic is in scope (permissions).

### You:

- **You:** review the Phase 2 PR, mark it ready and merge it (migrations, so D-009 leaves it to you).
- **You (optional):** answer PHASE-3-PLAN decisions 1 to 3; the defaults are in force.
- Settled in session: D-039 (pin every config kind at submit) confirmed by you, recorded as D-043.

---

## 2026-12-07 (local, later): PR #2 merged; Phase 2 decision 1 settled (D-037). Branch `phase-2` from `main`. **Phase 2 not started.**

- Shane chose: stopped-clock verdict **derives on read** (D-037); merge PR #2 now. Merged at `d736bf1` (merge commit `2192503`). Phase 2 decisions 2 to 4 stay at their defaults.
- **Added after a side-agent review (D-038):** D-037 assumed that replay reads each request's saved config versions, but the plan did not say so. New PHASE-2-PLAN step 2.5a makes it a requirement: clocks use the calendar and policy version recorded at `submit`, with a test that a newer calendar leaves an old verdict unchanged.
- **Next:** Phase 2 from `docs/intake-sla/PHASE-2-PLAN.md`, on branch `phase-2`, in a fresh session, on Opus. Start condition 4 is still open:
- **You (optional):** step 2.5a uses the `submit` version by default; say so if you want the `accept` version instead (D-038).
- **You:** nothing else. The next session sets up the local Postgres 17 + `.env.test` (conventions → *Local test database setup*, `?connection_limit=10&pool_timeout=20`) as Phase 2's first step.

---

## 2026-12-07 (local session with Shane): Phase 1 built on branch `phase-1`, draft PR #2. **Not deployed.** Stopped at the Phase 1 gate.

Shane merged kickoff PR #1, accepted every default in force, and chose Opus for Phase 1 (D-029). Judgment calls made
while building: D-030 to D-036.

### What was built

- **Configuration** (`config/desk/`, illustrative): calendar, SLA policy, sizes, capacity bands, aging buckets, queues
  (new, D-033), routing rules, the keyword table, assist templates (new, D-033), six form definitions.
- **Golden fixtures** (`fixtures/golden/`): **70 cases** in 8 families, transcribed from the PRD and committed before
  any engine code; `MANIFEST.json` hashes them and the configuration (23 files). An independent reviewer found
  0 defects (D-030).
- **Engines** (`src/lib/desk/`, 12 files, imports only themselves and `zod`): desk time, calendar, forms, routing,
  config loader, lifecycle replay, SLA clocks, capacity, aging, assist (`ModelPort`, `FakeModel`, fallback),
  canonical JSON, integer helpers.
- **Oracle** (`tools/`, Python stdlib): minute-flag calendar walk with `datetime`; 2,000 generated cases from seed
  20261207 over 20 generated calendars (694 between, 676 add, 630 elapsed); answers committed.
- **Scripts**: `test:desk`, `desk:lint` (TypeScript syntax-tree scan), `desk:eval`, `fixtures:check`.
- **CI**: the Phase 1 commands and the oracle (own tests, plus regenerate-and-`cmp` of cases and answers) added as
  steps to the existing `ci` job; nothing removed or reordered.
- **`docs/intake-sla/PHASE-2-PLAN.md`**, with 4 decisions for Shane; **decision 1 must be settled before Phase 2.**

### Gate output (local, this Mac, as printed)

| Command | Exit | Printed |
|---|---|---|
| `npm run desk:eval` | 0 | `desk:eval: 70 cases, 70 match, 0 differ` |
| `npm run desk:lint` | 0 | `desk:lint: 12 files under src/lib/desk, 0 problems` |
| `npm run fixtures:check` | 0 | `fixtures:check: 23 files, 0 problems` |
| `npx vitest run tests/desk` | 0 | `Test Files 11 passed (11)`, `Tests 319 passed (319)` |
| `python3 -I -m unittest discover tools` | 0 | `Ran 4 tests` … `OK` (Python 3.14.6) |
| oracle comparison (in `tests/desk/oracle.test.ts`) | 0 | 2,000 generated cases, seed 20261207: 0 disagreements |
| `npm run typecheck` | 0 | (no output) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)`: the template's unused `orgId` in `src/app/org-hooks.ts`, as at kickoff |
| determinism | 0 | byte-identical over 70 golden outputs across two runs and 4 key-shuffled configurations (seeds 1, 2, 3, 20261207) |

Counts in the tests: 1,600 lifecycle table cells (16 events × 10 states × 10 actor kinds) against a second
transcription of PRD 4.2; 2,000 seeded calendar property cases (round trip, earliest, additivity); clock monotonicity
walked every 7 minutes over all 40 golden clock requests. These are counts of agreement, not proof of correctness.

**Not run locally:** `npm test` (the template suite needs `.env.test` and a local Postgres; neither exists on this
Mac for intake-sla yet, and Phase 1 needs neither), `npm run build`, `npm run test:e2e`, `foundation:check-modules`.
CI runs them.

**CI on PR #2:** head `8f8326f` (all Phase 1 code, before the docs commits): `ci (off)` **pass** (3m11s), `modules-removed` **pass** (42s).
In `ci (off)`, as printed: `desk:lint: 12 files under src/lib/desk, 0 problems`; `fixtures:check: 23 files, 0 problems`;
`desk:eval: 70 cases, 70 match, 0 differ`; `test:desk` 11 files passed; the oracle step on `Python 3.14.4`, its 4 tests OK,
and both regenerated files byte-identical to the committed ones (`cmp`); the full `vitest run` 54 files passed;
Playwright `13 passed`. The result for the final head (docs only after `8f8326f`) is in the PR body.

### Decisions for Shane (defaults in force)

From `PHASE-2-PLAN.md`: (1) **a stopped clock's verdict: derive on read (default) or record it as a fact. Settle before
Phase 2.** (2) Versioned configuration documents in the database. (3) One desk profile per membership. (4) Event
payloads as JSON validated by the engine.

### Next, in order

1. Shane reviews PR #2 and answers Phase 2 decision 1. PR #2 touches no migration, so under D-009 it may be merged
   when green.
2. **Phase 2** in its own session from `docs/intake-sla/PHASE-2-PLAN.md`. Recommend Opus (permissions, append-only
   log, the desk-time edge). It needs local Postgres set up first.

### You:

- **You:** answer Phase 2 decision 1 (a stopped clock's verdict), in `PHASE-2-PLAN.md`; the default is derive on read.
- **You:** mark PR #2 ready when content; it may then be merged when green (D-009).
- **You:** before Phase 2, set up the local test database for intake-sla (conventions → *Local test database setup*).
- Done for you this session: port 9100 is now in the port table in `~/.claude/CLAUDE.md`.

---

## Earlier: 2026-12-07 scheduled run (kickoff)

### 2026-12-07 (scheduled run, nobody watching): PRD, kickoff kit, Phase 0 clone and Phase 1 plan on branch `kickoff`. Draft PR #1, not merged. **Not deployed. Nothing of the desk is built.**

Reading taken: the stored run prompt, as written. Judgment calls: D-001 to D-028 in `docs/intake-sla/DECISIONS.md`.

### What was built

- **PRD** (`docs/intake-sla/PRD.md`): personas, the lifecycle as a state machine (9 states, 16 events, 7 result codes
  in a fixed precedence), intake forms as data, routing rules as data, the business calendar, two SLA clocks with
  pauses, breach and at-risk rules, capacity, manager views, audit trail, roles, the assist behind a fake, acceptance
  criteria, non-goals, a "Not verified" list and 12 Decisions for Shane.
- **35 worked examples with hand-derived expected values:** WE-01 to WE-18 (calendar arithmetic, clocks, lifecycle),
  FV-01 to FV-03 (form validation), RT-01 to RT-06 (routing), CP-01 to CP-04 (capacity), AG-01 (aging), AI-01 to AI-03
  (the fake assist). They become Phase 1's golden fixtures.
- **Kickoff kit:** `CLAUDE.md`, this file, `docs/intake-sla/DECISIONS.md`, `IMPLEMENTATION_PLAN.md` (phases 0 to 4 with
  exit criteria), `README.md` with a scope-honesty block and a "specified, not built" status line.
- **Phase 0:** the saas-foundation v1.7.0 tree (313 files), `npm run new-project -- intake-sla 9100`, `billing`
  removed by the template's recipe (17 files changed); `notifications`, `sso` and `apikeys` kept, unwired. CI is the
  template's workflow, renamed by `new-project` and otherwise unchanged.
- **Phase 1 plan** (`docs/intake-sla/PHASE-1-PLAN.md`): 16 ordered steps, fixtures before engines, a Python stdlib
  oracle, exit criteria and 6 Decisions for Shane of its own. **Phase 1 is not started.**

### What was checked, and how

- The template tree: all 313 blob hashes equal those of commit `4938406` (D-004).
- The worked examples: derived by hand; then cross-checked with a throwaway minute-by-minute script (not committed);
  then recomputed by a fresh agent that saw only the PRD: 154 expected values, 154 matched, 0 mismatched; 1 must-fix
  and 19 should-fix findings about wording, of which the must-fix and 16 should-fix were applied (D-025, D-026).
  CP-04 and WE-18 seq 4 were added after that review and have been checked by hand only.

### Gate output

**Local (cloud session, branch at the Phase 0 commits), as printed:**

| Step | Exit | What it printed |
|---|---|---|
| `npm ci` | 1 | `Error: Failed to fetch sha256 checksum at https://binaries.prisma.sh/.../schema-engine.gz.sha256 - 403 Forbidden`; `npm error command sh -c prisma generate`. `node_modules/` installed. Not worked around (D-011) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)`: the template's unused `orgId` in `src/app/org-hooks.ts` |
| `npm run typecheck` | 2 | 177 `error TS` lines; the first cause is `Cannot find module '@/generated/prisma/client'` / `enums` (the client `npm ci` could not generate) |
| `npm test` | 1 | `Test Files 39 failed \| 4 passed (43)`, `Tests 95 passed (95)`; the failures are `Cannot find package '@/generated/prisma/client'` and `Invalid environment: DATABASE_URL, AUTH_SECRET, APP_URL` (no `.env.test`, no database) |
| `npm run build` | 1 | `Module not found: Can't resolve '@/generated/prisma/client'` |
| `npm run foundation:drift` | 0 | `foundation:drift: clean against v1.7.0 (modules removed: billing)` (against a local unpushed tag, D-012) |
| `npm run foundation:check-modules` | 1 | `Error: spawnSync rsync ENOENT`: the session has no `rsync`; it would also need the Prisma engine |

**CI (GitHub Actions on PR #1):**

| Head | `ci (off)` | `modules-removed` |
|---|---|---|
| `9ce6a82` (Phase 0 only) | success | success |
| `f9b5bfd` (Phase 0 + PRD + kit + Phase 1 plan) | success | success |

`ci (off)` runs `npm ci`, lint, typecheck, `prisma migrate deploy` on Postgres 17, vitest and Playwright against a
production build. `modules-removed` runs `foundation:check-modules`, which includes drift. The result for the final
head, which differs from the row above only by this file, is in the PR body.

### What could not run or be reached

- saas-foundation itself: not attached to this run, and the run had no tool to attach it (D-004). **The scheduled
  task needs `shanelabountyai/saas-foundation` (read) alongside `intake-sla`** if a future run is to fetch the
  template directly.
- Locally: Prisma client generation, and so typecheck, most tests, the build and `check-modules` (table above).
- Not run anywhere: `npm run db:setup`, `seed:demo`, `dev`. Nothing was installed beyond `npm ci`.
- Port 9100 against your port table.

### Decisions for Shane (defaults in force; no reply needed to accept)

From the PRD, section 17:

1. Roles: template role as the floor plus a clone-owned desk profile (D-014).
2. The resolution clock starts at submission (D-015).
3. `needs_info`, `waiting_on_requester` and `delivered` pause the resolution clock (D-016).
4. The due minute is on time (D-017).
5. One desk-time axis, fixed UTC offset, no daylight saving (D-018).
6. Re-prioritising re-targets and keeps elapsed (D-019).
7. Capacity: a horizon from now, full size until delivered (D-020).
8. Only `billing` removed; `notifications`, `sso`, `apikeys` kept unwired (D-007).
9. The assist suggests a form type and drafts a brief, nothing else (D-021).
10. Staff start and deliver their own work; leads act for the team (D-022).
11. A stopped clock's verdict is not stored; **settle before Phase 2** (D-023).
12. The illustrative numbers stand as written (D-024).

From the Phase 1 plan (D-027): Python stdlib oracle; JSON fixtures with a hashed manifest; 2,000 generated cases;
whole minutes; `24:00` allowed and no interval across midnight; Phase 1 checks as steps in the existing `ci` job.

### Next, in order

1. Shane reviews the PRD and the Phase 1 plan (or lets the defaults stand).
2. **Phase 1** in its own session, from `docs/intake-sla/PHASE-1-PLAN.md`: fixtures first, then the pure engines
   under `src/lib/desk/`. Stop at its gate with `PHASE-2-PLAN.md`.

### You:

- **You:** read `docs/intake-sla/PRD.md` sections 4, 8 and 17 first. Decisions 2, 3 and 4 shape every clock example;
  if you would change one, say so before Phase 1 freezes the fixtures.
- **You:** read `docs/intake-sla/PHASE-1-PLAN.md` and answer or accept its six defaults.
- **You:** add port 9100 (intake-sla) to the port table in `~/.claude/CLAUDE.md` on your Mac.
- **You:** PR #1 is a draft. Mark it ready when you are content; under D-009 it may then be merged when green.
- **You:** add this row to saas-foundation's `CLONES.md` once the PR is merged (adjust to what landed):
  `| intake-sla | [shanelabountyai/intake-sla](https://github.com/shanelabountyai/intake-sla) (public) | v1.7.0 | 2026-12-07 (Phase 0: tree copy of v1.7.0, no shared history, `billing` removed); marketing-ops request desk: typed intake, routing rules as data, business-hours SLA clocks with pauses, capacity; port 9100; not deployed, synthetic only; PRD and Phase 1 plan only, no product code yet |`
- **You:** if future scheduled runs should read the template directly, add `shanelabountyai/saas-foundation` to the
  task's repositories (a new chat on claude.ai can replace the task with one that has it).
