# Fixtures

`golden/` holds the PRD's worked examples (`docs/intake-sla/PRD.md` sections 5 to 13), one JSON file per family. Each
case carries its PRD id (a suffix names one `now` where an example states several), the function it exercises, its
inputs, and `expect`: **only the values the PRD states**, transcribed by hand. A field the PRD is silent on is not
asserted. Inputs the PRD leaves open ("any permitted actor with the required payload") are filled with a permitted
actor (`u-req`, `u-tri`, `u-mgr`, `u-staff`, `u-lead`) and a valid payload.

The cases run against the illustrative configuration in `config/desk/`. `golden/MANIFEST.json` holds the SHA-256 of
every golden file and every configuration file; `npm run fixtures:check` fails on a difference or on an uncommitted
change. Expected values are frozen (CLAUDE.md non-negotiable 9): if an engine disagrees, the disagreement goes to
`NEXT.md` with both derivations, and the fixture is not edited.

The transcription was committed before any engine code existed, and an independent reviewer, given only the PRD and
these files, checked every case and every PRD example: 0 findings (DECISIONS D-030). The files hold 70 cases.

`generated/` (step 1.13) holds seeded cases and the Python oracle's answers for them.
