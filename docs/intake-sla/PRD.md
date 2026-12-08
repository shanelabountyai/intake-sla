# intake-sla: Campaign Intake & SLA Desk — PRD

Version 1.0, 2026-12-07. Written by Claude in an unattended run for Shane LaBounty (Lab Intelligence).
Repo `shanelabountyai/intake-sla` (public). Port **9100**. Base: saas-foundation **v1.7.0**, tree copy, no shared history.

`docs/intake-sla/DECISIONS.md` outranks this document where they differ.

> **Scope honesty.** intake-sla is a learning and portfolio project. It is not deployed and nobody has used it. Every
> person, company, request and address in it is invented (`example.com` addresses). Every SLA target, size, capacity
> band and calendar in this document is an **illustrative** value chosen for the examples; none is a benchmark or a
> recommendation. The optional AI assist runs against a fake model with a template fallback: this repository makes no
> model call and holds no API key.

## At a glance

- **Who it is for.** A marketing-operations team that takes campaign and asset requests from the rest of the business,
  and the manager who has to answer "what is late, what is about to be late, and do we have the hours?"
- **What it does.** Requesters submit typed intake forms. A triager accepts, routes, sizes and prioritises each request.
  Routing follows rules held as data. Every request carries two SLA clocks that count business minutes only and pause
  while the desk is waiting on the requester. A capacity view sets each team's committed effort against its available
  hours. Managers see breaches, at-risk work and aging.
- **What was left out of v1.** Real email or chat notifications, time tracking, approvals chains, budgets, calendars with
  named time zones, integrations with any work-management or CRM tool, and any live model call (section 14).
- **The complete journey.** Submit a form, get a first response inside the first-response target, answer the triager's
  question (the clock pauses while you do), watch the request move through the team's queue, receive the delivery,
  accept it or reopen it. The manager sees the same request on the breach, at-risk, aging and capacity views.
- **Why someone comes back in week three.** The requester comes back because the status and the due time are on the
  page and they do not have to ask. The manager comes back because the at-risk list says what will breach before it
  does, and the capacity view says which team cannot take the next request.
- **The thesis it serves.** Shane's working thesis: ops projects fail on people and process more often than on
  technology. The interesting parts here are the
  rules a team has to agree on (what pauses a clock, when a request counts as answered, what "late" means on the due
  minute), written down as data and worked examples before any code.

## 1. Personas

| Persona | What they need | What they do here |
|---|---|---|
| **Requester** (a field marketer, a product marketer, a sales lead) | To ask once, in the right shape, and know when it will be done | Submits a typed form; answers questions; accepts or reopens a delivery; cancels |
| **Ops triager** | To clear the intake queue quickly and send each request to the right team with a size and a priority | Accepts, declines, asks for information, routes, sizes, re-prioritises |
| **Team lead** (campaign ops, web, events, data, creative) | To see the team's queue and load, and to keep work moving | Assigns and starts work, returns work to the queue, resizes, asks the requester, delivers |
| **Marketing-ops manager** | To know what is breached, what is at risk, what is aging, and whether each team has the hours | Reads the manager views; owns the forms, routing rules, calendar and SLA policy |

A fifth actor exists in the lifecycle without being a persona of its own: **staff**, a member of a team who does the
work a lead assigns.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| Request | One submitted intake form and everything that happens to it |
| Form type | A kind of request (`email_campaign`, `landing_page`, ...). Data, section 5 |
| Queue | Where a routed request waits. Each queue belongs to one team, except `intake-triage` |
| Size | A T-shirt size that maps to effort minutes. Data, section 9 |
| Desk time | Wall-clock time at the desk, written `YYYY-MM-DDTHH:MM`, minute precision |
| Business minute | A minute during which the business calendar is open |
| Clock | A count of business minutes against a target. Each request has two: `first_response` and `resolution` |
| Event | One attempted change to a request. The ordered event list is the request's only stored truth |

## 3. Design rules (the non-negotiables)

1. **All SLA math is pure and takes `now` as an argument.** The engines under `src/lib/desk/` read no clock, no
   database, no environment and no network.
2. **Integers only for durations.** Durations are whole business minutes. Proportions are basis points. Division is
   integer division with the remainder dropped, at the one place each formula states it (for capacity, once per
   member, section 9.1). No float anywhere in an engine.
3. **Nothing derived is stored.** A request stores its events. Its state, its clocks, its due time, its breach status
   and its age are computed on read from the events, the configuration and `now`. No table gains a due-date, status
   or elapsed column. A date of fact (submitted at, delivered at) may be stored.
4. **Rules are data.** Form types, routing rules, the business calendar, SLA targets, sizes and capacity bands live in
   validated configuration, never in engine code.
5. **Every event gets exactly one result code from a closed set, with a stated precedence,** and a rejected event is
   still recorded.
6. **Code decides; the assist only drafts.** The AI assist never sets a priority, a queue, a size or a state.
7. **The same inputs give byte-identical outputs.** No randomness, defined iteration order, canonical JSON (object
   keys sorted by Unicode code point, no whitespace, integers in plain decimal).

## 4. Request lifecycle (state machine)

### 4.1 States

| State | Meaning | Terminal |
|---|---|---|
| `submitted` | Waiting for triage | no |
| `needs_info` | The triager asked the requester a question before accepting | no |
| `triaged` | Accepted, routed to a queue, sized, prioritised; waiting to be started | no |
| `in_progress` | Assigned and being worked | no |
| `waiting_on_requester` | The team asked the requester a question during the work | no |
| `delivered` | Work handed to the requester; waiting for acceptance | no |
| `closed` | The requester accepted the delivery | yes |
| `declined` | The desk refused the request, with a reason | yes |
| `cancelled` | Withdrawn, with a reason | yes |

### 4.2 Events, transitions and who may send them

Actor roles are a closed set: `requester`, `staff`, `triager`, `lead`, `manager`, `system`. `system` is reserved:
v1 has no automatic action, and every event from `system` is `NOT_PERMITTED`. "Own requester" means the person who
submitted this request. "Of the team" means a member of the team that owns the request's queue.

| Event | From → to | Allowed actors | Required payload |
|---|---|---|---|
| `submit` | (none) → `submitted` | any signed-in person, as requester | `type`, valid field values (section 5) |
| `request_info` | `submitted` → `needs_info` | triager, manager | `question` |
| `provide_info` | `needs_info` → `submitted` | own requester, manager | (none) |
| `accept` | `submitted` → `triaged` | triager, manager | `queue`, `size`, `priority` |
| `decline` | `submitted`, `needs_info` → `declined` | triager, manager | `reason` |
| `start` | `triaged` → `in_progress` | staff or lead of the team, manager | `assignee` |
| `return_to_queue` | `in_progress` → `triaged` | the assignee, lead of the team, manager | (none) |
| `ask_requester` | `in_progress` → `waiting_on_requester` | the assignee, lead of the team, manager | `question` |
| `requester_reply` | `waiting_on_requester` → `in_progress` | own requester, manager | (none) |
| `deliver` | `in_progress` → `delivered` | the assignee, lead of the team, manager | (none) |
| `accept_delivery` | `delivered` → `closed` | own requester, manager | (none) |
| `reopen` | `delivered` → `in_progress` | own requester, manager | `reason` |
| `cancel` | `submitted`, `needs_info`, `triaged`, `in_progress`, `waiting_on_requester` → `cancelled` | own requester, triager, manager | `reason` |
| `set_priority` | any non-terminal state → same state | triager, manager | `priority` |
| `reroute` | `triaged` → `triaged` | triager, manager | `queue` |
| `resize` | `triaged`, `in_progress`, `waiting_on_requester` → same state | triager, lead of the team, manager | `size` |

A `delivered` request cannot be cancelled: the requester accepts it or reopens it.

- **Queues and teams (illustrative data).** `campaign-ops`, `web`, `data` and `creative` each belong to the team of the
  same name; `events` and `events-emea` both belong to team `events`. `intake-triage` belongs to no team: it is where
  unrouted intake waits, and an `accept` or `reroute` that names it is `MISSING_FIELD`.
- **Assignee.** The `assignee` on `start` must be staff or lead of the team, else `MISSING_FIELD`. Staff may name only
  themselves; a lead or a manager may name anyone on the team. `return_to_queue` clears the assignee; `reopen` keeps it.
- **Submit.** A `submit` with an unknown `type` or with field values that fail validation is `MISSING_FIELD`, and the
  request still has no state, so a corrected `submit` can follow. Any other event on a request with no state, and a
  second `submit`, are `INVALID_TRANSITION`.

### 4.3 Result codes

Each event gets exactly one code. When more than one applies, the first in this order wins.

| Order | Code | Meaning |
|---|---|---|
| 1 | `UNKNOWN_EVENT` | The event name is not in the table above |
| 2 | `OUT_OF_ORDER` | The event's `at` is earlier than the latest `at` of any earlier event in the log, whatever that event's code |
| 3 | `TERMINAL_STATE` | The request is `closed`, `declined` or `cancelled` |
| 4 | `INVALID_TRANSITION` | The event is not allowed from the current state |
| 5 | `NOT_PERMITTED` | The actor may not send this event |
| 6 | `MISSING_FIELD` | A required payload field is absent or invalid |
| 7 | `OK` | Applied |

Only an `OK` event changes state or affects a clock. Every event, whatever its code, stays in the log with its code.
Events are replayed in `seq` order (the append order). The store never appends an event whose `at` is earlier than the
last one; the engine reports `OUT_OF_ORDER` anyway, so a damaged log cannot silently rewrite history.

## 5. Intake forms as data

A form type is a document: an id, a label, a default priority, and an ordered list of fields.

Field kinds (closed set): `text`, `long_text`, `enum`, `integer`, `date`, `boolean`, `url`.

```json
{
  "id": "email_campaign",
  "label": "Email campaign",
  "default_priority": "normal",
  "fields": [
    { "key": "title", "kind": "text", "required": true, "max_length": 120 },
    { "key": "audience_size", "kind": "integer", "required": true, "min": 1, "max": 50000000 },
    { "key": "send_date", "kind": "date", "required": true },
    { "key": "region", "kind": "enum", "required": true, "options": ["amer", "emea", "apac"] },
    { "key": "brief", "kind": "long_text", "required": true, "max_length": 4000 },
    { "key": "landing_url", "kind": "url", "required": false }
  ]
}
```

The six form types in the illustrative configuration: `email_campaign`, `landing_page`, `event_support`, `list_pull`,
`creative_asset`, `report_request`. Their full definitions are written in Phase 1 (`config/desk/forms/`); only
`email_campaign` is fixed here because the examples use it. `event_support` has a `region` enum with the same options,
and `creative_asset` has an optional `format` enum (`static`, `video`, `animation`). `list_pull` has default priority
`low`; the other five have `normal`.

### 5.1 Validation

`validateSubmission(form, values)` returns a list of `{ key, code }`, empty when the submission is valid.

- Fields are checked in the form's field order. Each field reports at most one code, the first that applies:
  `REQUIRED` (absent, or an empty string) > `WRONG_TYPE` > `TOO_LONG` / `OUT_OF_RANGE` / `NOT_IN_ENUM` / `BAD_FORMAT`.
- `null` and the empty string are treated as absent. `REQUIRED` applies only to required fields; an optional field
  that is absent reports nothing. Whitespace-only text is not empty.
- Values are typed JSON: a numeric string for an `integer` is `WRONG_TYPE`. `false` is a valid value for a required
  `boolean`.
- A `date` is `YYYY-MM-DD` and must be a real calendar date. A `url` must start with `https://`.
- A key that is not in the form reports `UNKNOWN_FIELD`. Unknown keys come after all form fields, sorted by key in
  ascending Unicode code point order (not locale order).
- `max_length` counts Unicode code points.

### 5.2 Worked examples (form validation)

| ID | Submission to `email_campaign` | Expected errors, in order |
|---|---|---|
| FV-01 | `title` "Spring launch email", `audience_size` 0, `region` "latam", `brief` "Announce the spring range.", `utm` "x"; no `send_date` | `audience_size: OUT_OF_RANGE`, `send_date: REQUIRED`, `region: NOT_IN_ENUM`, `utm: UNKNOWN_FIELD` |
| FV-02 | `title` "Spring launch email", `audience_size` 120000, `send_date` "2027-01-20", `region` "amer", `brief` "Announce the spring range." | (none) |
| FV-03 | As FV-02, but `title` is 121 letters "a" and `send_date` is "2027-02-30" | `title: TOO_LONG`, `send_date: BAD_FORMAT` |

Derivations. FV-01: 0 is below `min` 1; `send_date` is absent and required; "latam" is not an option; `utm` is not a
field. `title` and `brief` pass; `landing_url` is optional and absent. FV-03: 121 > 120; February has no 30th day.

## 6. Routing rules as data

A routing document is an ordered list of rules and a default queue. Each rule has an id, a list of conditions that must
all hold, a queue, and an optional suggested size.

Condition operators (closed set): `eq`, `in`, `gte`, `lte`, `exists`. The left side is `type` or `field.<key>`.

- Rules are evaluated in order. **The first rule whose conditions all hold wins.**
- A condition on a field the submission does not have is false. `exists` takes no right side and is true only when
  the field is present.
- `gte` and `lte` are inclusive and apply to integers only; on any other value they are false, and a rule that uses
  them on a field that is not an `integer` is `RULES_INVALID` at load.
- No rule matches: the request goes to `default_queue` with `matched_rule` null.
- The result names the queue, the matched rule, the suggested size if any, and the ids of every rule evaluated, in
  order. The suggested size is a suggestion: the triager sets the size on `accept`.
- Configuration validation (at load, not at route time) rejects a rule that names an unknown queue, an unknown form
  type, or a field that none of the types it could match defines: `RULES_INVALID`.

Illustrative rules:

| Rule | Conditions | Queue | Suggested size |
|---|---|---|---|
| RR-01 | `type eq event_support` and `field.region eq emea` | `events-emea` | |
| RR-02 | `type eq event_support` | `events` | |
| RR-03 | `type eq email_campaign` and `field.audience_size gte 100000` | `campaign-ops` | L |
| RR-04 | `type eq email_campaign` | `campaign-ops` | |
| RR-05 | `type in [list_pull, report_request]` | `data` | |
| RR-06 | `type eq landing_page` | `web` | |
| RR-07 | `type eq creative_asset` and `field.format in [video, animation]` | `creative` | L |
| RR-08 | `type eq creative_asset` | `creative` | |

Default queue: `intake-triage`.

### 6.1 Worked examples (routing)

| ID | Submission | Queue | Matched | Suggested size | Rules evaluated |
|---|---|---|---|---|---|
| RT-01 | `event_support`, `region` emea | `events-emea` | RR-01 | (none) | RR-01 |
| RT-02 | `event_support`, `region` amer | `events` | RR-02 | (none) | RR-01, RR-02 |
| RT-03 | `email_campaign`, `audience_size` 100000 | `campaign-ops` | RR-03 | L | RR-01, RR-02, RR-03 |
| RT-04 | `email_campaign`, `audience_size` 99999 | `campaign-ops` | RR-04 | (none) | RR-01 to RR-04 |
| RT-05 | `creative_asset`, no `format` | `creative` | RR-08 | (none) | RR-01 to RR-08 |
| RT-06 | A seventh form type, `webinar_promo`, added to the forms with no rule written for it | `intake-triage` | null | (none) | RR-01 to RR-08 |

Derivations. RT-03: 100000 ≥ 100000 holds because `gte` is inclusive. RT-04: 99999 ≥ 100000 fails, so RR-03 is skipped
and RR-04 matches. RT-05: the absent `format` makes RR-07's second condition false; RR-08 has no field condition.
RT-06: no rule names `webinar_promo`, so all eight are evaluated and the default queue is used.

## 7. The business calendar

```json
{
  "id": "cal-desk",
  "utc_offset_minutes": -360,
  "week": {
    "mon": [["09:00", "17:00"]], "tue": [["09:00", "17:00"]], "wed": [["09:00", "17:00"]],
    "thu": [["09:00", "17:00"]], "fri": [["09:00", "17:00"]], "sat": [], "sun": []
  },
  "closed_dates": ["2027-01-18"],
  "special_hours": { "2027-01-22": [["09:00", "13:00"]] }
}
```

This is the calendar every example in this document uses: open Monday to Friday 09:00 to 17:00 (480 business minutes a
day), closed on Monday 2027-01-18, and open 09:00 to 13:00 only (240 minutes) on Friday 2027-01-22. All of it is
illustrative.

- An interval is half-open: `["09:00", "17:00"]` covers 09:00 up to but not including 17:00. `"24:00"` is allowed as an
  end. A day may have several intervals (a lunch gap); they must be sorted and must not overlap.
- For a given date, the hours are: none if the date is in `closed_dates`; else the `special_hours` entry if there is
  one; else the weekday's entry. A date in both lists is `CALENDAR_INVALID`. A week with no open interval is
  `CALENDAR_INVALID`.
- **Desk time has no time zone inside the engines.** A desk time is converted to an integer, minutes since
  1970-01-01T00:00 on the desk's own axis, with integer civil-date arithmetic (no `Date`). The weekday comes from the
  day number. `utc_offset_minutes` is used only at the edge (Phase 2) to turn a stored UTC instant into desk time; it
  is a fixed offset, so daylight saving is not modelled (Decision 5).

Two functions define everything else:

- `businessMinutesBetween(cal, a, b)` for `a ≤ b`: the number of open minutes in the half-open span from `a` to `b`.
  `a > b` is a programming error and throws `RANGE_INVALID`; the function never returns a negative number.
- `addBusinessMinutes(cal, a, n)` for `n ≥ 0`: **the earliest desk time `t ≥ a` with `businessMinutesBetween(a, t) = n`.**
  For `n = 0` it is `a` itself. Because it is the earliest such time, a target that ends exactly at closing time is
  due at closing time, not at the next opening. If the target cannot be reached within 366 days it fails with
  `CALENDAR_EXHAUSTED`.

Weekdays used below: 2027-01-04 is a Monday (2027-01-01 is a Friday).

### 7.1 Worked examples (calendar arithmetic)

| ID | Question | Expected | Derivation |
|---|---|---|---|
| WE-01 | Minutes between Mon 01-04 10:00 and Mon 01-04 15:30 | **330** | Same day, inside hours: 5 h 30 min |
| WE-02 | Minutes between Mon 01-04 16:00 and Tue 01-05 10:00 | **120** | Mon 16:00–17:00 = 60; Tue 09:00–10:00 = 60 |
| WE-03 | Minutes between Fri 01-08 16:30 and Mon 01-11 09:45 | **75** | Fri 30; Sat 0; Sun 0; Mon 45 |
| WE-04a | Minutes between Sat 01-09 12:00 and Mon 01-11 09:00 | **0** | Weekend only; Monday has not opened |
| WE-04b | Minutes between Sun 01-10 23:00 and Mon 01-11 10:15 | **75** | Mon 09:00–10:15 |
| WE-05a | Minutes between Fri 01-15 15:00 and Tue 01-19 11:00 | **240** | Fri 120; Sat, Sun 0; Mon 01-18 closed 0; Tue 120 |
| WE-05b | Minutes between Thu 01-21 16:00 and Mon 01-25 09:30 | **330** | Thu 60; Fri 01-22 short day 240; Mon 30 |
| WE-06a | Mon 01-04 09:00 plus 480 | **Mon 01-04 17:00** | The whole day; earliest time is closing time |
| WE-06b | Mon 01-04 09:00 plus 481 | **Tue 01-05 09:01** | 480 on Monday, 1 on Tuesday |
| WE-06c | Fri 01-08 16:30 plus 60 | **Mon 01-11 09:30** | Fri 30, then Mon 30 |
| WE-06d | Sat 01-09 12:00 plus 1 | **Mon 01-11 09:01** | Nothing open until Monday 09:00 |
| WE-06e | Fri 01-15 16:00 plus 120 | **Tue 01-19 10:00** | Fri 60; Mon closed; Tue 60 |

## 8. SLA clocks

### 8.1 Policy as data

A policy row has a form type (or `*`), a priority, and two targets in business minutes. The most specific row wins as a
whole: a row for the request's own type beats the `*` row for the same priority. Priorities: `urgent`, `high`,
`normal`, `low`.

| Type | Priority | First response (min) | Resolution (min) |
|---|---|---|---|
| `*` | urgent | 60 | 480 |
| `*` | high | 120 | 1440 |
| `*` | normal | 240 | 2400 |
| `*` | low | 480 | 4800 |
| `event_support` | normal | 240 | 3360 |

`at_risk_bps`: **2000**. All values illustrative.

A request's priority is its form type's `default_priority` from `submit` until an `OK` `accept` or `set_priority`
changes it. Configuration validation requires a `*` row for each of the four priorities, so a lookup always finds a
row.

### 8.2 The two clocks

| | `first_response` | `resolution` |
|---|---|---|
| Starts | at `submit` | at `submit` |
| Counts while the state is | `submitted` | `submitted`, `triaged`, `in_progress` |
| Paused while the state is | (never pauses) | `needs_info`, `waiting_on_requester`, `delivered` |
| Stops, and is judged, at | the first `OK` `request_info`, `accept` or `decline` | `accept_delivery` (state `closed`) |
| Ends without a verdict at | `cancel` before any response | `decline` or `cancel` |

A clock counts a minute only when that minute is a business minute **and** the request is in a counting state.

**`now` and the log.** The engine evaluates the log it is given: every `OK` event with `at ≤ now` is applied, so a
result at an event's own minute is the result just after that event. An example that says "before" an event uses a
log without that event. An event with `at > now` is an error, `NOW_BEFORE_EVENT`.

For each clock at a given `now`:

- `elapsed_min`: the business minutes counted so far.
- `target_min`: from the policy row for the request's type and its **current** priority. A stopped clock keeps the
  target in force **just before** the event that stopped it: a priority carried by that event itself (an `accept` that
  sets urgent) does not re-judge the wait that came before it. The same holds for a clock that ended without a
  verdict.
- `remaining_min = target_min − elapsed_min` (may be negative).
- `over_by_min = max(0, elapsed_min − target_min)`.
- `due_at`: the earliest desk time at which `elapsed_min` reaches `target_min`, assuming the clock goes on counting
  from `now`. It can lie in the past. It is `null` while the clock is paused and has not reached its target, and
  `null` for a clock that ended without a verdict. A stopped clock keeps the `due_at` it had just before the event
  that stopped it. The resolution clock always stops from `delivered`, a paused state, so a `met` resolution clock has
  `due_at` null and a `missed` one has the past time at which its target was reached.
- `at_risk_threshold_min = target_min × at_risk_bps // 10000`.

### 8.3 Status (closed set, first match wins)

| Order | Status | When |
|---|---|---|
| 1 | `cancelled` | The clock ended without a verdict. It carries `breached_before_stop` = (`elapsed_min > target_min`) |
| 2 | `met` | Stopped with `elapsed_min ≤ target_min` |
| 3 | `missed` | Stopped with `elapsed_min > target_min` |
| 4 | `breached` | Not stopped, `elapsed_min > target_min` (counting or paused) |
| 5 | `paused` | Not stopped, not breached, in a paused state |
| 6 | `at_risk` | Counting, `remaining_min ≤ at_risk_threshold_min` |
| 7 | `on_track` | Counting, otherwise |

**The due minute is on time.** A clock whose elapsed time equals its target is not breached; one minute later it is
(Decision 4).

**Re-prioritising re-targets and never resets.** `set_priority` changes `target_min` for clocks that have not stopped;
`elapsed_min` is untouched. A request can therefore become breached the moment its priority is raised (Decision 6).

### 8.4 Worked examples (clocks)

All times are desk time in January 2027 on the calendar of section 7. "Mon 01-04" is 2027-01-04. Types are
`email_campaign` unless stated. Thresholds: urgent 12 / 96, high 24 / 288, normal 48 / 480 (first response /
resolution), each `target × 2000 // 10000`. Where an example names no actor or payload, any permitted actor sent the
event with its required payload present. A golden fixture asserts only the values an example states.

**WE-07. First response met.** Priority normal (first response 240). `submit` Mon 01-04 10:00; `accept` Mon 01-04 13:30.

- Elapsed at the stop: 10:00–13:30 = **210**. 210 ≤ 240: **met**. Remaining 30.
- `due_at` = Mon 10:00 plus 240 = **Mon 01-04 14:00**.

**WE-08. The due minute is on time.** `submit` Mon 01-04 16:30; `set_priority` urgent by a manager at Mon 01-04 16:40
(first response 60). No response. `set_priority` is not a response and does not stop the clock.

- `due_at`: Mon 16:30–17:00 = 30, Tue 09:00–09:30 = 30. **Tue 01-05 09:30**.
- At `now` = Tue 09:30: elapsed **60**, remaining 0, 0 ≤ 12: **at_risk**, not breached.
- At `now` = Tue 09:31: elapsed **61**, over by 1: **breached**.
- If `accept` arrives at Tue 09:30 the clock is **met**; at Tue 09:31 it is **missed**.

**WE-09. Submitted outside hours, and the at-risk edge.** `submit` Sat 01-09 14:00; `set_priority` high by a manager at
Sat 01-09 14:05 (first response 120, threshold 24). No response.

- Nothing counts until Mon 01-11 09:00. `due_at` = **Mon 01-11 11:00**.
- `now` = Mon 10:35: elapsed 95, remaining 25, 25 > 24: **on_track**.
- `now` = Mon 10:36: elapsed 96, remaining 24, 24 ≤ 24: **at_risk**.
- `now` = Mon 10:40: elapsed 100, remaining 20: **at_risk**.

**WE-10. A `needs_info` pause.** Priority normal (resolution 2400, threshold 480). Events: `submit` Mon 01-04 10:00;
`request_info` Mon 01-04 11:00; `provide_info` Tue 01-05 14:00; `accept` Tue 01-05 15:00 (priority stays normal);
`start` Wed 01-06 09:00; `deliver` Thu 01-07 12:00; `accept_delivery` Fri 01-08 10:00.

- First response stops at `request_info`: elapsed 60 ≤ 240, **met**.
- Resolution counts Mon 10:00–11:00 (60), pauses until Tue 14:00, then counts Tue 14:00 to Thu 12:00:
  Tue 180 + Wed 480 + Thu 180 = 840. It pauses at `deliver` and stops at `accept_delivery`.
- `now` = Tue 01-05 12:00 (in `needs_info`): elapsed **60**, remaining 2340, status **paused**, `due_at` null.
- `now` = Wed 01-06 12:00 (in `in_progress`): elapsed 60 + 180 + 180 = **420**, remaining **1980**, **on_track**.
  `due_at`: Wed 12:00–17:00 uses 300 (1680 left); Thu 480 (1200); Fri 480 (720); Mon 01-11 480 (240);
  Tue 01-12 09:00 plus 240 = **Tue 01-12 13:00**.
- After `accept_delivery`: elapsed 60 + 840 = **900** ≤ 2400: **met**.

**WE-11. A breach while the work is running.** Priority urgent, set at `accept` (resolution 480, threshold 96). The form's default priority is normal. Events: `submit` Thu 01-14 13:00; `accept` Thu 01-14 13:20 with
priority urgent; `start` Thu 01-14 14:00; `deliver` Fri 01-15 15:00; `accept_delivery` Tue 01-19 09:30.

- First response: elapsed **20**. The target is the one in force just before the `accept`, normal 240, not the urgent 60
  the `accept` sets: 20 ≤ 240, **met**.
- Resolution `due_at`: Thu 13:00–17:00 = 240; Fri 09:00 plus 240 = **Fri 01-15 13:00**.
- `now` = Fri 11:23: elapsed 240 + 143 = 383, remaining 97: **on_track**. `now` = Fri 11:24: remaining 96: **at_risk**.
- `now` = Fri 13:00: elapsed **480**, remaining 0: **at_risk**. `now` = Fri 13:01: elapsed 481: **breached**, over by 1.
- At `deliver` (Fri 15:00): elapsed 240 + 360 = **600**, over by **120**.
- `now` = Tue 01-19 09:10 (in `delivered`): elapsed 600 > 480: **breached** (breached outranks paused).
- After `accept_delivery`: **missed**, elapsed 600, over by 120.

**WE-12. A pause that begins in hours and ends outside them, across a closed day.** Priority high, set at `accept`
(resolution 1440). Events: `submit` Wed 01-13 09:00; `accept` Wed 01-13 09:30 with priority high; `start` Wed 01-13
10:00; `ask_requester` Fri 01-15 16:00; `requester_reply` Sat 01-16 11:00; `deliver` Wed 01-20 12:00.

- First response: elapsed 30 against normal 240, **met**.
- Counted before the pause: Wed 480 + Thu 480 + Fri 09:00–16:00 420 = **1380**.
- `now` = Fri 01-15 16:30 (waiting): elapsed 1380, remaining 60, status **paused**, `due_at` null.
- Counting resumes Sat 11:00, but nothing is open until Tue 01-19 09:00 (Monday 01-18 is closed). 60 more minutes are
  needed: `due_at` = **Tue 01-19 10:00**.
- `now` = Tue 10:00: elapsed 1440, **at_risk**. `now` = Tue 10:01: elapsed 1441, **breached**.
- At `deliver`: 1380 + Tue 480 + Wed 09:00–12:00 180 = **2040**, over by **600**.

**WE-13. Re-prioritising mid-flight.** Events: `submit` Mon 01-04 09:00 (default priority normal); `accept` Mon 01-04
10:30, priority normal; `start` Mon 01-04 11:00; `set_priority` urgent at Tue 01-05 09:00.

- First response stopped at Mon 10:30: elapsed 90 against the normal target 240, **met**. It stays met after the
  change, although 90 would have missed the urgent target of 60: a stopped clock keeps its target.
- Resolution at `now` = Tue 01-05 09:00, just after the change: elapsed Mon 09:00–17:00 = **480**; the target is now
  480; remaining 0: **at_risk**. `due_at` = **Mon 01-04 17:00**, which is in the past: it is when 480 was reached.
- `now` = Tue 09:01: elapsed 481: **breached**, over by 1.

**WE-14. Reopen.** Priority normal (resolution 2400, threshold 480). Events: `submit` Mon 01-04 09:00; `accept` Mon
09:30; `start` Mon 10:00; `deliver` Wed 01-06 17:00; `reopen` Thu 01-07 11:00; `deliver` Fri 01-08 11:00;
`accept_delivery` Mon 01-11 09:15.

- At the first `deliver`: Mon 480 + Tue 480 + Wed 480 = **1440**.
- `now` = Thu 01-07 10:00 (delivered): elapsed 1440, remaining 960, **paused**.
- `now` = Fri 01-08 10:00 (in progress again): 1440 + Thu 11:00–17:00 360 + Fri 60 = **1860**, remaining 540: **on_track**.
- `now` = Fri 01-08 11:00, before the second `deliver`: elapsed **1920**, remaining 480, 480 ≤ 480: **at_risk**.
- After `accept_delivery`: elapsed **1920** ≤ 2400: **met**. Time spent in `delivered` never counts.

**WE-15. Cancel and decline.**

- (a) Type `list_pull` with default priority low (first response 480). `submit` Mon 01-04 15:00; `cancel` by the
  requester Tue 01-05 10:00, before any response. Elapsed on both clocks: Mon 120 + Tue 60 = **180**. First response:
  **cancelled**. Resolution: **cancelled**, `breached_before_stop` false.
- (b) Priority normal. `submit` Mon 01-04 15:00; `decline` Tue 01-05 16:00. First response: elapsed Mon 120 + Tue 420
  = **540** > 240: **missed** (a decline is a response, and this one was late), over by 300. Resolution: **cancelled**,
  elapsed 540, `breached_before_stop` false (540 ≤ 2400).

**WE-16. The more specific policy row wins.** `submit` Mon 01-04 09:00, never touched, priority normal.

- Type `event_support`: resolution target 3360 = 7 full days: Mon 4, Tue 5, Wed 6, Thu 7, Fri 8, Mon 11, Tue 12.
  `due_at` = **Tue 01-12 17:00**.
- Type `email_campaign`: the `*` row, 2400 = 5 full days. `due_at` = **Fri 01-08 17:00**.

**WE-17. A due time across the short day and the weekend.** `submit` Thu 01-21 15:00; `accept` Thu 01-21 15:10 with
priority urgent (resolution 480); `start` Thu 01-21 15:30. Counting never pauses.

- Thu 15:00–17:00 = 120; Fri 01-22 09:00–13:00 = 240 (360 so far); Mon 01-25 09:00 plus 120. `due_at` =
  **Mon 01-25 11:00**.

**WE-18. Rejected events are recorded and change nothing.** Priority normal throughout. The log, in `seq` order:

| seq | Event | At | Actor | Code | State after |
|---|---|---|---|---|---|
| 1 | `submit` | Mon 01-04 10:00 | own requester | `OK` | `submitted` |
| 2 | `deliver` | Mon 01-04 11:00 | triager | `INVALID_TRANSITION` | `submitted` |
| 3 | `accept` (queue, size, priority given) | Mon 01-04 10:30 | triager | `OUT_OF_ORDER` | `submitted` |
| 4 | `accept` (queue, size, priority given) | Mon 01-04 10:45 | triager | `OUT_OF_ORDER` | `submitted` |
| 5 | `accept` (queue, size, priority given) | Mon 01-04 11:30 | own requester | `NOT_PERMITTED` | `submitted` |
| 6 | `accept` with no `queue` | Mon 01-04 11:45 | triager | `MISSING_FIELD` | `submitted` |
| 7 | `accept` (`campaign-ops`, M, normal) | Mon 01-04 12:00 | triager | `OK` | `triaged` |
| 8 | `cancel` with a reason | Mon 01-04 12:30 | own requester | `OK` | `cancelled` |
| 9 | `start` | Mon 01-04 13:00 | lead (of team `campaign-ops`) | `TERMINAL_STATE` | `cancelled` |

- seq 3 is earlier than seq 2's time (10:30 < 11:00), and `OUT_OF_ORDER` outranks everything but `UNKNOWN_EVENT`.
- seq 4 is later than seq 3 but still earlier than the latest time in the log (10:45 < 11:00): a rejected
  out-of-order event does not move the line back.
- First response stops at seq 7, the first `OK` response: elapsed 10:00–12:00 = **120** ≤ 240, **met**. The rejected
  events at 11:00, 11:30 and 11:45 did not stop it.
- Resolution: **cancelled** at seq 8, elapsed 10:00–12:30 = **150**, `breached_before_stop` false.

## 9. Capacity

### 9.1 Model

Sizes map to effort minutes (illustrative): XS 60, S 240, M 480, L 1440, XL 2400.

A team has members; each member has an `allocation_bps` (the share of their time that belongs to this team) and a list
of time-off spans in desk time. The capacity view is computed for a team at `now` over a horizon of `horizon_days`
calendar days (data; illustrative default 14): the window runs from `now` to the same time `horizon_days` later.
Time-off spans are half-open, clipped to the window, and merged where they overlap before they are counted.

- `base_min` = business minutes in the window.
- For each member: `off_min` = business minutes of their time off inside the window;
  `available_min = (base_min − off_min) × allocation_bps // 10000`.
- `available_min` for the team = the sum over members.
- `committed_min` = the sum of effort minutes of the requests in the team's queues whose state is `triaged`,
  `in_progress` or `waiting_on_requester`. A request counts at its full size until it is delivered: v1 has no time
  tracking (Decision 7).
- `free_min = available_min − committed_min` (may be negative).
- `utilisation_bps = committed_min × 10000 // available_min`; `null` when `available_min` is 0.
- Band (data, illustrative): `ok` when `utilisation_bps ≤ 8000`; `tight` when `≤ 10000`; `over` above that. When
  `available_min` is 0 the band is `over` if anything is committed and `ok` if nothing is.
- Requests still in `submitted` or `needs_info` have no size yet. They are reported as a count, `unsized_intake`, for
  the queue a routing run would send them to, and add nothing to `committed_min`.

### 9.2 Worked examples (capacity)

Team `creative`: member m1 at 10000 bps, m2 at 5000 bps, m3 at 10000 bps.

| ID | `now`, horizon | Time off | Committed sizes | Expected |
|---|---|---|---|---|
| CP-01 | Mon 01-04 09:00, 7 days | m3: Tue 01-05 00:00 to Wed 01-06 00:00 | M, M, M, L, L, S | available **5520**, committed **4560**, free **960**, utilisation **8260**, band **tight** |
| CP-02 | as CP-01 | as CP-01 | as CP-01 plus XL | committed **6960**, free **−1440**, utilisation **12608**, band **over** |
| CP-03 | Mon 01-11 09:00, 14 days | m3: Tue 01-12 00:00 to Wed 01-13 00:00 | as CP-02 | available **9720**, committed **6960**, free **2760**, utilisation **7160**, band **ok** |
| CP-04 | Mon 01-04 09:00, 7 days | m1, m2 and m3: Mon 01-04 00:00 to Mon 01-11 00:00 | M | available **0**, committed **480**, free **−480**, utilisation **null**, band **over** |

Derivations.

- CP-01. Window Mon 01-04 09:00 to Mon 01-11 09:00: five full days, `base_min` = 2400. m1: 2400. m2: 2400 × 5000 //
  10000 = 1200. m3: one full day off = 480, so (2400 − 480) × 10000 // 10000 = 1920. Sum 5520. Committed: 3 × 480 +
  2 × 1440 + 240 = 4560. Utilisation: 45,600,000 // 5520 = 8260 (5520 × 8260 = 45,595,200; remainder 4,800).
  8000 < 8260 ≤ 10000: tight.
- CP-02. Committed 4560 + 2400 = 6960. 69,600,000 // 5520 = 12608 (5520 × 12608 = 69,596,160; remainder 3,840).
- CP-03. Window Mon 01-11 09:00 to Mon 01-25 09:00. Week of 01-11: 2400. Week of 01-18: Monday closed, Tue to Thu
  3 × 480 = 1440, Friday short 240, total 1680. `base_min` = 4080. m1: 4080. m2: 2040. m3: 4080 − 480 = 3600. Sum
  9720. 69,600,000 // 9720 = 7160 (9720 × 7160 = 69,595,200; remainder 4,800). 7160 ≤ 8000: ok.
- CP-04. The time off, clipped to the window, covers every open minute in it: `off_min` = 2400 for each member, so
  each has (2400 − 2400) = 0. Nothing is available and 480 is committed: utilisation is null and the band is over.

## 10. Manager views (all derived on read)

| View | Contents |
|---|---|
| Breaches | Open requests with either clock `breached` or `missed`, with `over_by_min`, queue, team and state. A request in a terminal state is not listed: v1 shows the present, not history |
| At risk | Requests with either clock `at_risk`, ordered by the smaller `remaining_min` of their at-risk clocks ascending, then by request id |
| Aging | Open requests bucketed by age |
| Capacity | One row per team: section 9 |
| Intake | `submitted` and `needs_info` requests with their first-response clock |

**Age** is `businessMinutesBetween(submitted_at, now)` for a request that is not in a terminal state. Pauses do not
reduce it: age answers "how long has this been open", not "how much of the target is used". Buckets (data,
illustrative): `≤ 480` "up to 1 day", `≤ 1440` "1 to 3 days", `≤ 2400` "3 to 5 days", above that "over 5 days".

**AG-01.** The WE-12 request at `now` = Wed 01-20 12:00, before its `deliver`: Wed 01-13 480 + Thu 480 + Fri 480 +
Mon 01-18 closed 0 + Tue 480 + Wed 180 = **2100**. Bucket: **"3 to 5 days"** (1440 < 2100 ≤ 2400). Its resolution
clock at the same moment shows 2040 elapsed: the 60 minutes of difference are the Friday 16:00–17:00 hour that fell
inside the pause.

## 11. Audit trail

- The event log is the audit trail for a request: who, what, when, the payload, and the result code, including
  rejected attempts. It is append-only; a database trigger refuses UPDATE and DELETE (Phase 2).
- Every `OK` event also writes a row through the template's `audit()` in the same transaction, so the org's audit page
  shows desk activity alongside membership changes.
- Configuration (forms, routing rules, calendar, SLA policy, sizes, bands) is versioned. A change writes a new version
  and an audit row naming the old and new version; no version is edited in place. An `OK` `submit` and an `OK` `accept`
  record the configuration version they were evaluated under.
- **Clocks are recomputed under the current calendar and policy.** A change to either changes what open requests show.
  A stopped clock is not frozen in storage (design rule 3); section 15 lists this as a limit, and Decision 11 asks
  whether a stopped clock's verdict should be recorded as a fact.

## 12. Roles

The template's roles are `owner`, `admin`, `member` and `scorekeeper` (which holds only `results.write`). The role
enum and the permission table are template-owned and are not edited here. The desk needs five actors, so the template
role is the security floor and a clone-owned desk profile says what a person does on the desk.

| Persona | Template role (floor) | Desk role (clone-owned `DeskProfile`) |
|---|---|---|
| Requester | `member` | `requester` |
| Staff on a team | `scorekeeper` | `staff`, with a team |
| Ops triager | `scorekeeper` | `triager` |
| Team lead | `scorekeeper` | `lead`, with a team |
| Marketing-ops manager | `admin` (TOTP required by the template) | `manager` |
| Org owner | `owner` | `manager` |

- A signed-in member with no desk profile is a requester.
- `staff`, `triager` and `lead` actions require `results.write` **and** the desk role. `manager` actions and every
  configuration write require `org.update`. A desk profile that asks for more than the template role allows grants
  nothing.
- A requester can read only their own requests; another person's request is `notFound()`, the same answer as a request
  that does not exist.
- The pure lifecycle engine takes the actor's desk role, team and identity as arguments; it does not read memberships.

This is Decision 1.

## 13. AI assist, behind a fake

The assist offers two things on the submit page, both optional: **classify** (suggest a form type from free text) and
**draft a brief** (fill the form's `brief` field from the same text). The requester reviews and edits the result and
then submits the form themselves.

- The assist is behind one interface, `ModelPort`. This repository ships exactly one implementation, `FakeModel`,
  which is deterministic and reads a keyword table held as data. A real adapter is a non-goal of this build.
- **Fake classification rule.** For each form type, count the keywords from its list that appear in the text as whole
  words or phrases, case-insensitively. The type with the highest count wins; a tie goes to the type listed first; no
  hit at all returns `null`. The result carries the matched keywords in keyword-list order, never a confidence score.
  A keyword matches when it is not directly preceded or followed by a letter or a digit; the words of a multi-word
  keyword are separated in the text by one or more whitespace characters; a keyword counts once however often it
  appears.
- **Template fallback.** When the assist is off, the port fails, or its output fails validation, the page shows the
  plain form, and "draft a brief" produces a fixed template with the requester's text in it.
- **Code checks the output.** A suggested type must be a known form type; a drafted brief must fit the field's
  `max_length`; anything else is discarded in favour of the fallback.
- **Code decides.** The assist never sets a priority, a queue, a size, a state or a clock, and its output never
  reaches the routing or SLA engines except as form values the requester has submitted.
- Anything the assist produced is labelled on the page as a draft from an assist running on a fake model.
- If a real model were ever added, the call would go through the template's `withBudget` spend guard. That is outside
  this build.

Illustrative keyword table, in order: `email_campaign`: email, newsletter, nurture. `landing_page`: landing page,
microsite, web page. `event_support`: event, booth, webinar, conference. `list_pull`: list, segment, audience pull.
`creative_asset`: graphics, banner, video, design. `report_request`: report, dashboard, metrics.

| ID | Text | Expected |
|---|---|---|
| AI-01 | "Need an email blast to 120k customers about the spring sale" | `email_campaign`; matched: email |
| AI-02 | "Booth graphics and a landing page for the Lisbon event" | `event_support`; matched: event, booth (2 hits, against 1 for `landing_page` and 1 for `creative_asset`) |
| AI-03 | "Help" | `null`; the fallback form |

In AI-02, "Lisbon" does not match the keyword "list": matching is on whole words.

## 14. Non-goals for v1

- Sending anything: no email, SMS, chat or webhook leaves the app. A notice of a breach is a row a person reads.
- A live model call, an API key, or any provider SDK.
- Time tracking, partial completion, or effort burned down before delivery.
- Approval chains, budgets, purchase orders, or cost.
- Named time zones, daylight saving, more than one calendar per org, or per-team calendars.
- Integrations (work management, CRM, chat, calendar, single sign-on set-up beyond what the template ships).
- Automatic closing of delivered requests, automatic escalation, or automatic reassignment.
- Sub-tasks, dependencies between requests, or recurring requests.
- File uploads on a request.
- Reporting over time (trends, averages, percent-on-time). v1 shows the present state only.
- Deployment. No hosting project, domain, environment variable or secret is created.

## 15. Not verified

*Note, 2026-12-08: this section was written before any code. The engines and the UI have since been built;
[CLOSEOUT.md](CLOSEOUT.md) says what was and was not checked. Configuration is now pinned at submit (D-043), so a later
configuration change does not alter a request's history, and port 9100 is in the owner's port table. The original text
follows.*

- **Nothing in this document has been run as product code.** The engines do not exist yet.
- The worked examples were derived by hand, as shown. Their arithmetic was then cross-checked with a throwaway
  minute-by-minute script that was not committed, and recomputed by a reviewing agent that saw only this document
  (the result is D-025 in `DECISIONS.md`). CP-04 and seq 4 of WE-18 were added after that review, from its findings,
  and have been checked only by hand. Both checks share this document's reading of the rules; neither proves the rules
  are the right ones.
- Whether the illustrative targets, sizes, bands and calendar resemble any real team's. They were chosen to make the
  arithmetic easy to follow.
- Whether a fixed UTC offset is acceptable. A desk in a place that changes its clocks would be an hour out for part of
  the year at the edge where instants become desk time.
- Recomputing clocks under the current calendar and policy means a configuration change can alter the displayed
  history of open requests, and of closed ones if nothing records the verdict.
- The capacity model counts a request at full size until delivery and spreads nothing over time, so it overstates load
  for long-running work and says nothing about which week the work lands in.
- Port 9100 has not been checked against the owner's port table, which is on his machine.
- Accessibility, keyboard use and small-screen layout: no UI exists yet.

## 16. Acceptance criteria

Phase 1 (pure engines) is accepted when:

1. Every worked example in this document (WE-01 to WE-18, FV-01 to FV-03, RT-01 to RT-06, CP-01 to CP-04, AG-01,
   AI-01 to AI-03) is a committed golden fixture, and the engines reproduce every expected value exactly.
2. The engines import nothing outside `src/lib/desk/` and `zod`, and contain no `Date`, `Math.random`, float
   arithmetic, environment read or network call; a lint script enforces it.
3. Replaying the same events under the same configuration and `now` gives byte-identical canonical JSON.
4. A second, independent implementation of the calendar and clock arithmetic agrees with the engines on a seeded set
   of generated cases, and the count is printed.
5. No expected value was edited to make a test pass.

The product as a whole (after Phase 4) is accepted when:

6. A requester can submit each form type, sees their own requests only, and sees state, both clocks and the due time.
7. A triager can request information, accept with queue, size and priority, decline, re-prioritise and reroute; the
   routing suggestion shown is the routing engine's.
8. A lead can start, return, resize, ask the requester and deliver for their own team only.
9. The manager views of section 10 show the same numbers the engines compute for the seeded demo data.
10. No table stores a due time, a clock status or an elapsed value; the event log refuses UPDATE and DELETE; every
    state change goes through one function.
11. The assist is off unless enabled, runs on the fake, and the app works fully with it off.
12. The template's invariants and gates pass unweakened, and `foundation:drift` is clean.

## 17. Decisions for Shane

Each has a default in force, recorded in `DECISIONS.md`. Accepting the defaults needs no reply.

1. **How do four personas map onto the template's roles?**
   (a) Template role as the floor, plus a clone-owned desk profile (section 12). (b) Template roles only: member =
   requester, scorekeeper = all desk staff including triage and leads, admin = manager; coarser, no new table.
   (c) Ask for new roles upstream in saas-foundation. **Default: (a).**
2. **When does the resolution clock start?** (a) At submission. (b) At acceptance, so triage time is measured only by
   the first-response clock. **Default: (a)**: the requester's wait starts when they ask.
3. **What pauses the resolution clock?** (a) `needs_info`, `waiting_on_requester` and `delivered`. (b) The first two
   only: time awaiting acceptance counts. (c) Nothing pauses. **Default: (a).**
4. **Is the due minute on time?** (a) Yes: breach means elapsed is greater than the target. (b) No: breach at equal.
   **Default: (a).**
5. **Time model.** (a) One desk-time axis, a fixed UTC offset at the edge, no daylight saving. (b) Named zones through
   the runtime's zone data, which makes results depend on that data. **Default: (a).**
6. **Re-prioritising.** (a) Re-target, keep elapsed; a stopped clock keeps its old target. (b) Restart the clock at the
   change. (c) Re-judge stopped clocks too. **Default: (a).**
7. **Capacity model.** (a) A horizon from now, each open request at full size until delivered. (b) Weekly buckets by
   due date. (c) Add time tracking and burn effort down. **Default: (a)**; (c) is out of scope for v1 either way.
8. **Which template modules stay?** (a) Remove `billing` only; keep `notifications`, `sso` and `apikeys`, unwired.
   (b) Also remove `notifications`, which would make "nothing is sent" structural. (c) Also remove `sso` and `apikeys`.
   **Default: (a).**
9. **How much may the assist suggest?** (a) A form type and a draft brief, nothing else. (b) Also a suggested priority
   for the triager to see. **Default: (a).**
10. **Who may work a request?** (a) Staff start and deliver their own work; a lead can act for anyone on the team.
    (b) Only leads move requests; staff are names on an assignment. **Default: (a).**
11. **Should a stopped clock's verdict be recorded as a fact** (met or missed, elapsed, target, at stop time), so a
    later calendar or policy change cannot alter it? (a) No: everything derives on read. (b) Yes: one row written when
    a clock stops, treated as a date of fact. **Default: (a) for Phase 1, which has no storage; to be settled before
    Phase 2.**
12. **The illustrative numbers** (targets, at-risk share, sizes, bands, horizon, calendar, keyword table). They are
    data and yours to change. Changing one that a worked example uses means re-deriving that example by hand first.
    **Default: as written.**
