# intake-sla

**Campaign Intake & SLA Desk.** A marketing-operations request desk: typed intake forms, routing rules held as data, a request lifecycle replayed from an append-only event log, SLA clocks that count business minutes and pause while the desk waits on the requester, a capacity view of team load against available hours, and manager views of breaches, at-risk work and aging. An optional AI assist (suggest a form type, draft a brief) sits behind a fake model with a template fallback.

> **intake-sla is a learning and portfolio project. It is not deployed and nobody has used it.** Every person, company, request and address in it is invented. Every SLA target, size, capacity band and calendar in it is an illustrative value chosen for the examples, not a benchmark or a recommendation. The AI assist runs on a fake model: this repository makes no model call and holds no API key. Nothing is sent: no email, SMS or chat message leaves it. Built by Lab Intelligence as a build-log project.

## What it does

- **Requesters** pick a typed form, submit, answer questions and accept or reopen a delivery.
- **Triagers** accept or decline. A routing rule, named on screen, prefills queue and size; the triager decides.
- **Teams** start, ask, deliver and return work. Only the actions the lifecycle would accept are offered.
- **Managers** see breaches, at-risk work, aging, intake and capacity per team, and edit the configuration as versioned documents.

## How it is built

- State, clocks, due times, breaches and age are computed from the event log on every read; none is stored. Events are append-only (a database trigger), and a rejected event is kept with its result code.
- The engines in `src/lib/desk/` are pure: `now` is an argument, durations are whole business minutes, and `npm run desk:lint` refuses clock, database and network imports.
- Each request is read under the configuration versions it was submitted with, so an edit cannot rewrite a past result.
- `npm run desk:eval` runs the golden cases derived by hand from the PRD (it prints `70 cases, 70 match, 0 differ`). CI also compares a Python standard-library oracle over generated cases (`tools/gen_cases.py --seed 20261207 --count 2000`).

## Run it

Needs Node 22 and a local Postgres 17.

```bash
npm ci
npm run db:setup
npm run seed:desk      # add -- --reset to reseed
npm run dev            # http://localhost:9100/demo (needs DEMO_MODE=1 in .env.local)
```

The click-through is [docs/DEMO.md](docs/DEMO.md). What was built, how it was checked and what was not is in [docs/intake-sla/CLOSEOUT.md](docs/intake-sla/CLOSEOUT.md).

## Commands

| Command | What it does |
|---|---|
| `npm test` | vitest against the local test database: unit, integration and invariants |
| `npm run test:desk` | the engine tests; no database needed |
| `npm run test:e2e` | Playwright against a production build |
| `npm run desk:eval` / `desk:lint` / `fixtures:check` | golden cases, engine purity, fixture checksums |
| `npm run lint` / `typecheck` | ESLint and `tsc` |
| `npm run foundation:drift` | fails if a template-owned file was edited without an entry in `FOUNDATION_PATCHES.md` |

## Where things are

`src/lib/desk/` engines · `config/desk/` illustrative rule data · `src/app/desk/` store · `src/app/o/[org]/desk/` pages · `fixtures/`, `tests/`, `e2e/` checks · `docs/intake-sla/` PRD, decisions and plans.

Built on a tree copy of saas-foundation v1.7.0 (Next.js 16, Prisma 7, PostgreSQL 17), which supplies sign-in, orgs and roles, the audit log and the security invariants. The template's own documents are in [docs/template/](docs/template/); the files such as `vercel.json` and `UPGRADING.md` that came with it do not mean intake-sla is deployed.
