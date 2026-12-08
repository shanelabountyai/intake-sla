# intake-sla Phase 3 plan: UI

**Built** (note added 2026-12-08; results in `NEXT.md` and `CLOSEOUT.md`). The text below is the plan as written.

Written at the Phase 2 gate (2026-12-07). Phase 3 begins in its own session after Shane has merged the
Phase 2 pull request, which adds migrations and so is his to merge (D-009).

Branch `phase-3` from `main`; one draft pull request. No migration is planned, so under D-009 it may be merged when
green. No dependency is added (the accessibility scan uses what the template already has, or is written small; ask
first otherwise).

## Start conditions

1. The Phase 2 pull request is merged, with `ci (off)` and `modules-removed` green on its head.
2. `DECISIONS.md` has been read for rows added since this plan (Phase 2 left D-039 to D-042).
3. Local `.env.test` and `intake_sla_test` exist (Phase 2 set them up with `npm run db:setup`); run
   `npm run db:migrate:test` after pulling.

## What the store already gives the UI

`submit(ctx, { type, values })`, `append(ctx, requestId, { name, payload, assignee? })`, `requestView(ctx, id)` (replay,
both clocks, age, the log), `currentVersions`, `configAt`, `writeConfig(ctx, kind, doc)`, and 17 server actions in
`src/app/o/[org]/desk/actions.ts`. Every page awaits `requireOrg` first. Nothing on a page computes a clock: it calls the
store, which calls the engines.

## What gets built

| Step | What | Files |
|---|---|---|
| 3.1 | A list read in the store: `listRequests(ctx, filter)` returns the requests the viewer may see, each replayed at one `now` (requesters: their own; desk roles: all). It is the one input to every list page | `src/app/desk/store.ts` |
| 3.2 | Submit: form picker from the current `forms` version, a typed form generated from the form definition (field types, `max_length`, enums, required), the assist's type suggestion and draft brief behind `AI_ENABLED`, labelled as a fake model's draft. `submitRequest` takes named fields and builds `values` from the definition (see decision 2) | `src/app/o/[org]/desk/new/` |
| 3.3 | My requests; the request page: state as a word, both clocks (status word, elapsed, remaining, due time in desk time), age, the event log with every result code including rejected ones, and only the actions the viewer's desk identity could send now | `src/app/o/[org]/desk/`, `.../desk/r/[id]/` |
| 3.4 | Triage queue (`submitted`, `needs_info`) with the routing suggestion; accept with queue, size and priority prefilled from it, editable | `.../desk/triage/` |
| 3.5 | Team queue for staff and leads: their team's `triaged`, `in_progress`, `waiting_on_requester`; start (assignee picker of the team), deliver, return | `.../desk/team/` |
| 3.6 | Manager views (PRD 10): breaches, at risk, aging, capacity (from `DeskProfile` and `TimeOff`), intake | `.../desk/manage/` |
| 3.7 | Configuration: read-only view of each kind's current version and history; upload a JSON document for one kind (`writeConfig`, `org.update`); desk profiles and time off for managers | `.../desk/config/`, `.../desk/people/` |
| 3.7a | Design brief (added 2026-12-07, D-046): direction, tokens, components, the rules that make exit criterion 3 pass | `docs/intake-sla/DESIGN-BRIEF.md` |
| 3.7b | Implement the brief: one stylesheet, status pills, the request page layout, the phone layout of the tables; no dependency | `src/app/desk.css`, `src/app/layout.tsx`, desk pages |
| 3.8 | e2e (production build): the lifecycle walk of exit criterion 1; the manager views against a fixed fixture org; each page at 390 px; the accessibility scan | `e2e/desk-*.spec.ts` |
| 3.9 | `PHASE-4-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 3. Phase 1 and Phase 2 checks stay green and unchanged.

## Risks

- **Every list replays every request.** Fine at demo scale. Design rule 3 forbids a cache column; if a page is slow,
  measure first, then cache in memory per request (a request's versions and log only grow), never in a table.
- **e2e and "now".** The e2e server is a separate process, so `advanceClock` cannot reach it. See decision 1.
- **A clock read before the last event's desk time** (clock skew between server and database) makes the engine throw
  `NOW_BEFORE_EVENT`. The request page must show this as a stated error, not a crash.

## Decisions for Shane (Phase 3)

Defaults are in force; accepting them needs no reply.

1. **The e2e clock.** (a) Each desk page prints the desk time it was computed at; the spec reads it and computes the
   engines' answer for that same `now`, then compares. (b) A test-only `DESK_NOW` environment variable that pins the
   server's clock; it needs a new variable in the template-owned `src/core/env.ts` (a foundation patch).
   **Default: (a)**, no template change.
2. **How the typed form posts values.** (a) One named input per field (`f.<key>`), parsed on the server by the form
   definition's types. (b) A client component that posts the values as one JSON field. **Default: (a)**: works
   without JavaScript, and the server is the one place types are read.
3. **Configuration editing.** (a) Upload or paste a whole JSON document per kind, validated by `loadConfig` against the
   rest of the set. (b) Field-by-field editors. **Default: (a)**, as `IMPLEMENTATION_PLAN.md` says.
