# intake-sla Phase 2 plan: schema and persistence

**Built 2026-12-07** on branch `phase-2` (gate output in `NEXT.md`; judgment calls D-039 to D-042). Written at the Phase 1 gate (2026-12-07). Phase 2 begins in its own session after Shane has reviewed this
plan, and in particular has answered decision 1 below, which `IMPLEMENTATION_PLAN.md` and D-023 say must be settled
before Phase 2.

Branch `phase-2` from `main` once Phase 1's pull request is merged; one draft pull request. **The pull request adds
Prisma migrations, so Shane merges it (D-009).** No dependency is added.

## Start conditions

1. Phase 1's pull request is merged, with `ci (off)` and `modules-removed` green on its head.
2. Decision 1 (a stopped clock's verdict) is answered or the default accepted, and recorded as a `D-` row.
3. `DECISIONS.md` has been read for rows added since this plan.
4. A local Postgres 17 with `.env.test` per `~/.claude/docs/conventions.md` (*Local test database setup*), the
   `DATABASE_URL` capped with `?connection_limit=10&pool_timeout=20`. Phase 1 needed no database; Phase 2 does.

## What gets built

| Step | What | Files |
|---|---|---|
| 2.1 | Models in a clone-owned schema file: `Team`, `TeamMember` (`allocationBps`), `TimeOff` (desk-time span), `DeskProfile` (desk role and team per membership), `Queue` (id, team), `DeskConfigVersion` (kind, version, the validated JSON document, created by, created at; never updated), `Request` (type, requester, `submittedAt` as a date of fact, the config versions it was submitted and accepted under), `RequestEvent` (`seq`, name, desk-time `at`, actor identity, payload JSON, `code`). Every table has `orgId`. **No due-date, clock-status, elapsed, state or priority column** (design rule 3). Back-relations in `core.prisma` only on lines ending `// app` | `prisma/schema/intake.prisma`, `prisma/schema/core.prisma` (back-relations only) |
| 2.2 | Migration: the tables, a trigger that refuses UPDATE and DELETE on `RequestEvent` (and on `DeskConfigVersion`), a unique `(requestId, seq)`, RLS policies via `npm run rls:policies` | `prisma/migrations/<ts>_intake_init/`, `<ts>_rls_policies_intake/` |
| 2.3 | Structure tests: scan the schema for any column whose name says due, deadline, status, state, elapsed, breach or priority on `Request`; every org-owned table has `orgId`, an RLS policy, an export entry and a harness row; nothing but the lifecycle store inserts into `RequestEvent` | `tests/desk/structure.test.ts` |
| 2.4 | The edge: UTC instant ↔ desk time with the calendar's fixed `utc_offset_minutes` (D-018), outside `src/lib/desk/`; "now" from `src/core/clock.ts` | `src/app/desk/edge.ts` |
| 2.5 | Configuration store: load the current version of each document, compile it with `loadConfig`, seed version 1 from `config/desk/`; a change writes a new version and an `audit()` row naming old and new | `src/app/desk/config-store.ts` |
| 2.5a | **Pinned replay (D-038).** Reading a request's clocks, due times and verdicts compiles the calendar and SLA policy from the `DeskConfigVersion` rows the request recorded, never the current version: the version recorded by its `OK` `submit`, for the whole life of the request (default; see D-038). Integration test: submit and stop a clock `met` under calendar v1, write calendar v2 that would make it `missed`, read again: the verdict, elapsed and due time are byte-identical; a request submitted after v2 reads v2 | `src/app/desk/config-store.ts`, `tests/desk/pinned-replay.test.ts` |
| 2.6 | The lifecycle store: one function `append(ctx, requestId, event)` that, in one `withOrg` transaction, locks the request row, reads its events, refuses an `at` earlier than the last (the engine still reports `OUT_OF_ORDER` on a damaged log), fills actor and assignee identity from desk profiles, replays to get the new event's code, inserts the event with that code, and writes `audit()` for an `OK` one. Read side: `requestView(ctx, id)` = replay + clocks + age at `now` | `src/app/desk/store.ts` |
| 2.7 | Server actions, each built by `orgAction` with `ref('request')` ids, one per event name, every one calling `append`; the desk-role checks of PRD 12 (template role floor **and** desk role); a requester reading another's request gets `notFound()` | `src/app/o/[org]/desk/actions.ts` |
| 2.8 | Export hooks and harness rows for every new table; `GLOBAL_MODELS` stays empty unless a table is deliberately global (none planned) | `src/app/export-hooks.ts`, `tests/fixtures/app.ts` |
| 2.9 | Integration tests: the trigger's exception on UPDATE and DELETE; every golden lifecycle and clock case cast through `append` and read back equals `desk:eval`'s output byte for byte; cross-org and cross-requester reads are `notFound()`; INV-01 to INV-42 pass with the new actions | `tests/integration/desk-*.test.ts` |
| 2.10 | `PHASE-3-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 2: structure tests; the append-only trigger; golden cases through the store equal
`desk:eval`; `notFound()` for another person's request; INV-01 to INV-42 green; CI green including
`prisma migrate deploy` on Postgres 17 and the migration-equals-schema check; `PHASE-3-PLAN.md` written. Phase 1's
checks stay green and unchanged. Then stop; Shane merges.

## Risks

- **Concurrent appends to one request.** Two actions read the same log and both append `seq` n+1. Mitigation: lock
  the request row (`SELECT … FOR UPDATE`) inside the transaction, plus the unique `(requestId, seq)` as the backstop.
- **The desk-time edge.** A stored UTC instant converted with the wrong sign of the offset shifts every clock by 12
  hours. Mitigation: a known-answer test at the edge using the PRD calendar's −360 offset.
- **Configuration drift under open requests** (PRD 11): a calendar change re-computes every open clock. This is the
  specified behaviour; decision 1 decides whether a stopped clock's verdict is frozen.

## Decisions for Shane (Phase 2)

Defaults are in force; accepting them needs no reply, except that decision 1 must be settled before the phase starts.

1. **A stopped clock's verdict (D-023, PRD decision 11).** (a) Derive it on read, like everything else; a later
   calendar or policy change can turn a `met` into a `missed`. (b) When a clock stops, record the verdict, elapsed and
   target as a fact row (allowed: a date of fact may be stored), and read stopped clocks from it. **Default: (a)**,
   which keeps design rule 3 whole; (b) is the honest choice if reports of past SLA performance must not move.
2. **Where configuration lives.** (a) Versioned documents in `DeskConfigVersion`, seeded from `config/desk/`.
   (b) Files only, read at boot. **Default: (a)**: PRD 11 requires versioning and an audit row per change.
3. **Desk profile shape.** (a) One `DeskProfile` row per membership (role, optional team). (b) Several rows, so one
   person can be staff on two teams. **Default: (a)**: PRD 12 has one desk role per person.
4. **Event payload storage.** (a) JSON column validated by the engine on replay. (b) Typed columns per event.
   **Default: (a)**: the engine is the one validator, and typed columns would duplicate PRD 4.2.
