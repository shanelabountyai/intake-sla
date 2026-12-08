# intake-sla Phase 4 plan: demo seed, e2e and closeout

**Built** (note added 2026-12-08; results in `NEXT.md` and `CLOSEOUT.md`). The text below is the plan as written.

Written at the Phase 3 gate (2026-12-07). Phase 4 begins in its own session after the Phase 3 pull request
is merged. Branch `phase-4` from `main`; one draft pull request. No migration and no dependency is planned.

## Start conditions

1. The Phase 3 pull request is merged, with `ci (off)` and `modules-removed` green on its head.
2. `DECISIONS.md` has been read for rows added since this plan.

## What gets built

| Step | What | Files |
|---|---|---|
| 4.1 | `npm run seed:desk`: one invented company, invented people on `example.com`, a desk profile for each role, time off, and requests in every state with at least one breach, one at risk, one paused and one over-committed team. Requests are written through the store (`submit`, `append` with `opts.now`), so every code is the engine's. Idempotent: if the org exists, it changes nothing (events are append-only); `--reset` deletes that one org first. Refuses a cloud database by importing `@/core/db`, as `seed-demo` does | `scripts/desk/seed.ts`, `package.json` |
| 4.2 | A test of the seed: run twice, same rows; the states and the four named conditions hold at the seed's `today` | `tests/desk-db/` or beside the store tests |
| 4.3 | `e2e/desk-demo.spec.ts` walks `docs/DEMO.md` on the seeded org | `e2e/` |
| 4.4 | `docs/DEMO.md`: exact commands, accounts and where each credential is printed, screen by screen, troubleshooting, what to concede. Every command run once | `docs/DEMO.md` |
| 4.5 | README rewritten around the product, scope-honesty block byte for byte; closeout note (built, verified and how, not verified) | `README.md`, `docs/intake-sla/CLOSEOUT.md` |
| 4.6 | Closure deliverables from the global conventions: exec brief, LinkedIn drafts, cost review; URLs recorded in the repository | `docs/RELEASE_NOTES.md` |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 4. Earlier phases' checks stay green and unchanged.

## Risks

- **The app reads the real clock, so a seed goes stale.** "At risk" lasts under an hour of business time. See
  decision 1.
- **Owners and admins must use two-factor.** The desk manager needs `org.update`, so the manager is TOTP-enrolled with
  the template's public demo secret, as `seed-demo` does it.

## Decisions for Shane (Phase 4)

Defaults are in force; accepting them needs no reply.

1. **The seed's "today".** (a) `seed:desk` takes `--today <ISO instant>`, default the instant it runs; the same
   `today` gives the same events. The demo is seeded just before it is shown (`--reset`). (b) A fixed date in the code
   and a `DESK_NOW` variable that pins the server's clock: needs a foundation patch to `src/core/env.ts`.
   **Default: (a).**
