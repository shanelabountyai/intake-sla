# NEXT

## ▶ 2026-12-07, chat with Shane: decisions answered

Shane answered all 18 Decisions for Shane (PRD 12, Phase 1 plan 6) in chat. Recorded as D-029 to D-031. **One change from the defaults:** D-030 replaces D-023, so from Phase 2 a stopped clock's verdict is stored once as a fact. Phase 1 is unchanged and may start.

You: nothing more to answer before Phase 1.

## ▶ 2026-12-07 (scheduled run, nobody watching): PRD, kickoff kit, Phase 0 clone and Phase 1 plan on branch `kickoff`. Draft PR #1, not merged. **Not deployed. Nothing of the desk is built.**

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
