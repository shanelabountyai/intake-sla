# intake-sla demo script

Local only. intake-sla is not deployed. Every person, company and request is invented, every target and size is an
illustrative value, and the assist is a fake model. `e2e/desk-demo.spec.ts` walks stops 1 to 6 below.

## Before you show it

Needs Node 22 and a local Postgres 17. From the repository root:

```bash
npm ci
npm run db:setup              # creates the databases and .env files if missing, applies migrations to both
grep -c '^DEMO_MODE=1' .env.local    # must print 1; if it prints 0, add DEMO_MODE=1 to .env.local
npm run seed:desk -- --reset  # just before the demo: clocks keep running after the seed
npm run dev                   # http://localhost:9100/demo
```

`seed:desk` prints the accounts. They sign in with one click at `/demo`: no password, no email, no code. After signing
in, click **Larkfield Instruments (invented)**, then **Desk**. To switch accounts, open `/demo` again.

| Account (`@larkfield.example.com`) | On the desk as |
|---|---|
| `requester.one`, `requester.two` | requester |
| `triager` | triager |
| `campaigns.staff`, `campaigns.lead` | staff and lead, campaign-ops |
| `creative`, `data`, `events`, `web` | staff of that team |
| `manager` | manager |

The seed writes 11 requests (it prints the count), at least one in every state.

## Click-through

**1. `requester.one`: submit.** *My requests* shows what they sent, each with its two clocks. *New request*: type
"We need an email newsletter to our customer list." and press *Suggest a form*. Say: the suggestion is a keyword table
standing in for a model, it is labelled as one, and it only drafts. Pick **Email campaign** and fill in: title
`Autumn customer email`, audience size `120000`, any future send date, region `amer`, a one-line brief. Submit.
Say: no state or clock is stored; both are computed from the event log each time the request is read.

**2. `triager`: accept.** *Triage*, open `Autumn customer email`. Queue and size are already filled in from a routing
rule (campaign-ops, L). Say: the rules are data, the rule that matched is named, and the triager decides. Press
**accept**.

**3. `campaigns.staff`: start, then ask.** *Team queue*, open it, press **start**, then under *ask requester* type
`Which customer segment?`. The resolution clock shows **paused**. Say: time waiting on the requester is not counted,
and only business minutes count at all.

**4. Close the loop.** `requester.one` opens it from *My requests* and presses **requester reply**.
`campaigns.staff` presses **deliver**. `requester.one` presses **accept delivery**. Point at the event log: every
event, who sent it, and its result code.

**5. `manager`: Manager views.**
- *Breaches*: `Pipeline report for the board`, an urgent request past its resolution target.
- *At risk*: `Product page rebuild`, close to its resolution target.
- *Aging*: open requests by age bucket.
- *Capacity*: the **web** row reads **over**: its committed effort is more than its available hours.
- *Intake*: includes `Partner newsletter refresh`, waiting on an answer to a triage question.

Say: these are the same engine calls as the request page, at one `now`. Nothing is a stored status.

**6. `manager`: Configuration and People.** *Configuration*, open **routing**: the document is editable, and saving
makes version 2. Say: requests already submitted keep the versions they were submitted under, so an edit cannot rewrite
a past result. *People* holds desk roles, allocation and time off, which is what capacity reads. Do not save during
the demo unless you reseed afterwards.

## Troubleshooting

| What you see | Cause and fix |
|---|---|
| `/demo` is a 404 | `DEMO_MODE=1` is not set; add it to `.env.local` and restart |
| No `larkfield` accounts at `/demo` | Not seeded: `npm run seed:desk` |
| `relation "public.DeskProfile" does not exist` | Migrations not applied: `npm run db:setup` |
| `larkfield already exists; nothing changed` | Expected on a second run; `npm run seed:desk -- --reset` |
| *At risk* is empty, or `Product page rebuild` is under *Breaches* | The seed is old; reseed with `--reset` |
| Clocks do not move | It is outside the illustrative business hours, closed date or half day in `config/desk/calendar.json` |
| An untracked `AGENTS.md` appears | `next dev` writes it; delete it or leave it uncommitted |

## What to concede before you are asked

- Nobody has used it. It is not deployed, and sends no email, SMS or chat message.
- The assist is a fake model. It shows where a model would sit, not how good one would be.
- SLA targets, sizes, bands and the calendar are invented examples, not benchmarks.
- The calendar uses a fixed UTC offset with no daylight saving.
- Tests show that the engines match 70 hand-derived cases (`npm run desk:eval`) and a Python oracle's generated cases.
  They do not show that a breach can never be missed.
- The accessibility check is a small structural one, not an audit: it does not cover contrast, focus order, keyboard
  use or screen readers.
- Pages replay every request on every read. Nothing here was load tested.
