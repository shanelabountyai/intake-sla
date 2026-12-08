# CLAUDE.md — intake-sla

Campaign Intake & SLA Desk: typed intake forms, routing rules held as data, a request lifecycle replayed from an
append-only event log, SLA clocks that count business minutes and pause while the desk waits on the requester, a
capacity view, and manager views of breaches, at-risk work and aging. A learning and portfolio project by Lab
Intelligence, on a tree copy of saas-foundation v1.7.0. **Synthetic data only. Not deployed. The AI assist runs on a
fake model with a template fallback, permanently in this repository.** Keep the scope-honesty block in `README.md`
verbatim.

Read first, in order: `NEXT.md` (session state; the top section is the latest run), `docs/intake-sla/DECISIONS.md`
(authoritative; outranks the PRD), `docs/intake-sla/PRD.md` (what), `docs/intake-sla/IMPLEMENTATION_PLAN.md` (phases
and gates), `docs/intake-sla/CLOSEOUT.md` (all phases are built;
there is no current phase plan).

## Honesty rules

1. **No invented numbers.** No statistics, benchmarks, time-saved figures, percentages or adoption figures unless a
   command in this repository printed them, and then with the command. A value chosen for an example is labelled
   illustrative. The SLA targets, sizes, bands and calendar in `config/desk/` are illustrative and say so.
2. **No testimonials, logos, quotes, customers or users.** There are none.
3. **Synthetic data only.** Invented people and companies, addresses on `example.com`. Never a real name, company,
   address or export in the repository, a fixture or a test.
4. **Not deployed.** Never write "live", "launched", "in production", "customers" or "users" about intake-sla. Do not
   create hosting projects, accounts, domains, environment variables or secrets. `.env.example` holds names only.
5. **The fake stays a fake.** No provider SDK, no AI SDK, no API key, no live model call: not locally, not in CI, not
   in a test. Output from `FakeModel` is never presented as model output or as accuracy.
6. **Nothing is sent.** No live email, SMS, chat message or webhook. A notice is a row a person reads.
7. **Say what a test shows.** "40 golden cases pass" is a fact; "correct" and "never misses a breach" are not. The
   limits are in PRD section 15.
8. **Report what could not run.** If a command cannot run in this session, record the command and the error in
   `NEXT.md` and the pull request. Never write that something passed unless you saw it pass.
9. **No biography here.** Copy about Shane or Lab Intelligence beyond "built by Lab Intelligence" is his to write;
   do not draft career claims or figures into this repository.

## Non-negotiables

1. **All SLA math is pure and takes `now` as an argument.** `src/lib/desk/` imports only itself and `zod`. No clock,
   randomness, network, environment, database, Next.js, `@/core`, `@/modules` or `@/app`. `desk:lint` enforces it.
2. **Integers only for durations.** Whole business minutes; proportions in basis points; integer division with the
   remainder dropped, once per displayed value. No float, `parseFloat` or `toFixed` in an engine. `Date` is not used
   under `src/lib/desk/`: desk time is a `YYYY-MM-DDTHH:MM` string turned into integer minutes by civil-date arithmetic.
3. **Nothing derived is stored.** A request stores its events. State, clocks, due time, breach status and age are
   computed on read. No model gains a due-date, clock-status or elapsed column (a structure test scans the schema
   from Phase 2). A date of fact (submitted at, delivered at) may be stored.
4. **The event log is append-only.** No code path edits or deletes a request event; from Phase 2 a database trigger
   refuses it. State changes only through the one lifecycle function.
5. **Every event gets exactly one result code from a closed set, in the stated precedence,** and a rejected event is
   still recorded. A new code needs a `DECISIONS.md` row first.
6. **Rules are data.** No form field, routing rule, target, size, band, horizon or calendar hour is hard-coded in an
   engine; it comes from validated configuration.
7. **Code decides; the assist only drafts.** Assist output never sets a priority, queue, size, state or clock.
8. **Deterministic.** The same events, configuration and `now` give byte-identical canonical JSON. Iterate in a defined
   order.
9. **Golden values are frozen.** Expected values come from the PRD's worked examples, derived by hand. If an engine
   and a golden case disagree, stop and show Shane both derivations in `NEXT.md`. Never edit an expected value, and
   never delete, skip or weaken a test, invariant or gate, to get green.
10. **Template-owned paths are never edited** (`src/core/**`, `src/modules/**`, `prisma/schema/core.prisma` and the
    module schema files except back-relation lines ending `// app`, template migrations, `tests/invariants/**`,
    `scripts/foundation-*.ts`, the template's security routes: login, demo, onboarding, account, settings, share,
    health, cron, `src/proxy.ts`). `npm run foundation:drift` must pass. An unavoidable patch goes in
    `FOUNDATION_PATCHES.md` with a decisions row.

## Foundation rules (the template's, unchanged)

- intake-sla's own code lives in `src/lib/desk/` (pure engines), `config/desk/` (illustrative rule data),
  `fixtures/` (golden cases), `tests/desk/`, `tools/` (the Python stdlib oracle), `scripts/desk/`, and from Phase 2
  `prisma/schema/intake.prisma` and `src/app/o/[org]/desk/`.
- Every page and route handler awaits `requireOrg` first. Every server action is built by `orgAction`, every row id in
  its schema is `ref('<model>')`, and a row from another org is `notFound()` before any other answer (INV-01 to 04).
- Every org-owned table has `orgId`, an RLS policy (`npm run rls:policies`), an entry in `src/app/export-hooks.ts` and
  a harness row in `tests/fixtures/app.ts`. A table with no `orgId` must be named in `GLOBAL_MODELS` (INV-42).
- Reads and writes go through `withOrg(ctx, tx => ...)`. In route and store code "now" comes from `src/core/clock.ts`
  and is passed into the engines; no bare `new Date()` for the current time.

## Working rules

- **Phase gate.** Do not start a phase until the previous phase's exit criteria pass. Phases: 0 clone setup, 1 pure
  engines and fixtures, 2 schema and persistence, 3 UI, 4 demo seed, e2e and closeout. Write the next phase's plan at
  the gate and stop for review.
- **Fixtures first, then the failing test, then the code.**
- **Branch and draft pull request. Never force-push. Never commit to `main`.** Merge if green (D-009): intake-sla is
  not deployed, so a pull request may be merged when every condition in D-009 holds, with a merge commit; otherwise
  leave it for Shane. A pull request that touches Prisma migrations is left for Shane.
- Small commits, one concern each, naming files explicitly (never `git add -A`, except the one template tree copy).
- **Ask before adding a dependency.** In an unattended run, do not add it: write the small thing yourself and record
  the choice. Specifically not without asking: a date or time-zone library, a state-machine library, a rules engine,
  a CSV parser, a validation library other than `zod`, any provider SDK, any AI SDK.
- **Judgment calls** go in `docs/intake-sla/DECISIONS.md` as the next `D-` row and in the pull request body. Never
  edit or renumber an existing row.
- **Decisions made in chat:** when Shane decides something outside this repo, the next session records it in
  `docs/intake-sla/DECISIONS.md` (who, when, the options) before building on it. A question already answered there is
  not asked again.
- **Cloud sessions** may not be able to download the Prisma engine or Playwright browsers, or start Postgres. Record
  exactly what could not run; CI decides. Do not work around it beyond what the template documents.
- End every session by updating `NEXT.md`: what was built, what was decided, what is open, the gate output as
  printed, and Shane's hand steps, each starting "You:".

## Cross-repo rules (Shane's, all build-log repos)

- Never call Notion, Stripe or Postman from unattended runs.
- Cloud builds of LLM phases use a fake model and a template fallback, no API key.
- No invented numbers, metrics or testimonials. Briefs carry an "At a glance" block: who it is for, what was decided
  and what was left out, the complete journey, why someone comes back in week three, and design.
- Build-log repos are public by default. Whether intake-sla is on the Nightly PR merge loop scan list is unverified.

## Stack

TypeScript on a tree copy of saas-foundation v1.7.0 (Next.js 16, Prisma 7, PostgreSQL 17, vitest, Playwright). Port
**9100**. Node 22. `billing` removed; `notifications`, `sso` and `apikeys` kept and unwired (D-007). No shared git
history with the template (D-003): upgrades are hand ports, and the template tag is fetched locally for
`foundation:drift`. Python only in `tools/` (stdlib only, run with `python3 -I`).

## Commands

From the template (work now): `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`,
`npm run foundation:drift`, `npm run foundation:check-modules`, `npm run test:e2e`. Local setup on a laptop:
`npm ci`, `npm run db:setup`, `npm run seed:desk`, `npm run dev`, then `http://localhost:9100/demo`.

Created in Phase 1:

- `npm run test:desk` — `vitest run tests/desk`: engine tests; need no database
- `npm run desk:lint` — fails on a forbidden import or token under `src/lib/desk/`
- `npm run desk:eval` — runs every golden case, prints one line per case plus totals, exits non-zero on any difference
- `npm run fixtures:check` — verifies the golden fixtures' checksum and that `fixtures/` has no uncommitted change
- `python3 -I -m unittest discover tools` — the oracle's own tests

## Definition of done (any task)

Tests green, or recorded as "could not run here" with the command and error. `desk:eval` matches every golden case.
`desk:lint` and `fixtures:check` clean. `DECISIONS.md` updated if a rule changed. `NEXT.md` updated. Numbers, not
adjectives, in commit messages and the pull request.

## Morning pickup (after an overnight cloud run)

1. Read the run's PR and the top section of `NEXT.md`: what was built, decided and left open, and the gate output.
2. **Clean, green, no open questions:** nothing to do; merge-if-green handles it (D-009). No need to pull it down.
3. **Needs judgment, checks failed, or it touches deploy or secrets:** pick it up locally. `git fetch`, check out the
   PR branch in VS Code, start Claude Code. It reads this file and `NEXT.md`, so it continues on the same branch and PR.
4. Make the decisions in that local session, not in chat, and record each one in `docs/intake-sla/DECISIONS.md` so
   tonight's run builds on it.
