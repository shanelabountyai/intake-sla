# intake-sla design brief

Written 2026-12-07, after Phase 3 steps 3.1 to 3.7 (every desk page exists, unstyled) and before step 3.8's 390 px and
accessibility checks, which must run against the finished look. It is PHASE-3-PLAN step **3.7a**; implementing it is
step **3.7b**. The pages' structure, actions and data stay as built: this brief changes how they look and read, not
what they do.

## 1. Who reads these pages, and what each needs at a glance

| Persona (PRD 1) | Their page | The one question it must answer in two seconds |
|---|---|---|
| Requester | My requests, request page | "Where is my request, and when will it be done?" |
| Ops triager | Triage | "What is waiting on me, oldest first, and where does each go?" |
| Team lead, staff | Team queue | "What is my team holding, and what is close to its due time?" |
| Marketing-ops manager | Manager views | "What is breached, what is at risk, and does each team have the hours?" |
| Manager (owner of rules) | Configuration, people | "Which version is live, and what changes if I save this?" |

Every page is a working screen, used many times a day by people who already know the desk. Optimise for scanning and
for state, not for first-visit delight.

## 2. Direction: an operations ledger

Calm, dense and tabular, like a well-kept ledger or a departures board: neutral surfaces, one accent, and colour spent
**only** on clock status. The number that matters (time left, over by, due) is the most legible thing in each row.

- **Not** a dashboard of cards and charts. The manager views are tables, because the PRD defines them as lists.
- **Not** decorative. No illustrations, gradients, hero areas, or icons that carry meaning on their own.
- **Honest by design.** The fake-model notice, the "computed at desk time" line and the illustrative-config note are
  visible and calm, never hidden in small grey text and never alarming.

## 3. Tokens

One stylesheet, `src/app/desk.css`, imported by the root layout (clone-owned). Colours are CSS custom properties on
`:root`, redefined under `@media (prefers-color-scheme: dark)`. No new dependency (CLAUDE.md working rules): no
Tailwind, no component library, no web font.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f7f7f5` | `#141413` | page |
| `--surface` | `#ffffff` | `#1d1d1b` | tables, forms, panels |
| `--ink` | `#1c1c1a` | `#ecebe6` | body text |
| `--muted` | `#5f5e59` | `#a3a29b` | secondary text (contrast ≥ 4.5:1 on `--surface`) |
| `--line` | `#e3e2dc` | `#33332f` | rules, borders |
| `--accent` | `#1f5f8b` | `#7db4dc` | links, primary button, focus ring |
| `--ok` | `#2f6b3a` | `#8fcf98` | on track, met |
| `--warn` | `#8a5a00` | `#e5b45c` | at risk, paused |
| `--bad` | `#a4262c` | `#f08a8f` | breached, missed |
| `--quiet` | `#5f5e59` | `#a3a29b` | cancelled, not running |

The hex values are starting points. Step 3.7b checks each text/background pair at WCAG AA (4.5:1 body, 3:1 large text
and UI boundaries) and adjusts the value, not the rule.

- **Type:** the system UI stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) at 15 px base, 1.45 line
  height. Numerals in tables and clocks use `font-variant-numeric: tabular-nums` so columns of durations align.
  Headings: h1 22 px/600, h2 17 px/600, h3 15 px/600. No uppercase blocks of text.
- **Space:** a 4 px scale (4, 8, 12, 16, 24, 32). Page gutter 16 px on a phone, 24 px from 768 px. Content max width
  1200 px, centred.
- **Radius** 6 px on panels, inputs and buttons. One 1 px `--line` border; no shadows except the focus ring.

## 4. Components

| Component | Today | After |
|---|---|---|
| **Org nav and desk nav** | inline links with `·` | two bars. Org nav: a quiet top bar. Desk nav: the page's tabs, `aria-current="page"` on the active one, wrapping on a phone. The "you are on the desk as" note moves to the right end as a small role chip |
| **Clock status** | bold word | a **status pill**: a shape glyph + the word + colour. `●` on track, `◐` at risk, `❚❚` paused, `▲` breached, `✓` met, `✕` missed, `–` cancelled or not running. The word is always present, so colour and glyph are never the only signal (exit criterion 3). Glyphs are `aria-hidden` |
| **State** | plain word | a neutral outlined chip with the state word. Terminal states (closed, declined, cancelled) are muted |
| **Request table** | bare `<table>` | full-width on `--surface`, a sticky header, 10 px row padding, zebra-free with `--line` rules. Title column first and widest; clock columns right-aligned with tabular numerals. Below 640 px each row becomes a stacked block: title, then a two-column grid of labelled values (`data-label` + CSS, same markup, no second list) |
| **Request page** | `dl`, tables, forms stacked | a header with the title, state chip and the two clock pills. Then two columns from 960 px: the left holds "What you can do" and the event log, the right holds a facts panel (form, requester, priority, queue, size, assignee, age) and the clocks table. One column below 960 px, with actions first |
| **Action forms** | one per event, stacked | each event is a compact panel: a heading with the event's word, its fields, and one button. The primary event for the state (accept in triage, start, deliver, accept delivery) uses the accent button; the others, the secondary style. Destructive events (decline, cancel) use a `--bad` outlined button and keep their required reason |
| **Event log** | table | the same table, with a rejected row marked by a `--bad` left rule and its code as a word chip. "Every event is kept…" stays as the caption |
| **Notices** | `role=alert` / `role=status` paragraphs | a bordered inline banner: `--bad` for errors, `--accent` for notices. Field errors sit under their field with `aria-describedby` (already wired) |
| **Fake-model note** | a sentence | a labelled panel, "Draft from a fake model", in `--warn`-tinted surface with the plain explanation. Never styled like real AI output: no sparkle icon, no "AI" badge |
| **Computed at** | small paragraph | a quiet line under the page heading: "Computed at desk time 2027-01-04 11:00 · business minutes only" |
| **Manager views** | five headed sections | an in-page index (Breaches · At risk · Aging · Capacity · Intake) with each count, then the sections. Capacity shows the band as a word chip and utilisation as a number; a bar may sit beside the number, never instead of it |
| **Config and people** | stacked forms | a list of kinds with the version as a chip; the JSON editor monospace, full width; history as `details`. People as one row per person with the profile form inline, wrapping on a phone |
| **Buttons, inputs** | browser defaults | 40 px minimum target height (44 px on touch), visible 2 px `--accent` focus ring with 2 px offset on every interactive element, disabled at 50% opacity with `cursor: not-allowed` |

## 5. Rules that make the exit criteria pass

1. **Status as a word, always.** Clock status, state, band and result code are words in the DOM. Colour and glyph add
   to the word; neither replaces it.
2. **390 px, no sideways page scroll.** Every page at 390 px wide has `document.scrollingElement.scrollWidth ≤ 390`.
   Wide content (JSON, a long URL) scrolls inside its own box (`overflow-x: auto`), never the page.
3. **Keyboard and focus.** Every action reachable by Tab in reading order; the focus ring is never removed.
4. **Landmarks and headings.** One `main` and one `h1` per page; the navs carry `aria-label` ("Org", "Desk").
5. **Motion.** None needed. If any transition is added, it is disabled under `prefers-reduced-motion`.
6. **No inline `style=` attributes** left in desk pages; every style lives in `desk.css` under a `desk-` class prefix,
   so the template's own pages keep their look unless the root styles touch them deliberately.

## 6. Implementation plan (step 3.7b)

1. `src/app/desk.css` with the tokens, base element styles (body, headings, links, tables, forms, buttons) and the
   components above. Import it in `src/app/layout.tsx`; set the root title to "Campaign Intake & SLA Desk".
2. `ui.tsx`: `StatusPill`, `StateChip`, `Chip`; `RequestTable` gains `data-label` on cells for the stacked phone layout;
   `DeskNav` marks the current page.
3. Request page: the header and two-column layout; action panels with primary, secondary and destructive buttons.
4. Manager views: the in-page index with counts.
5. Remove the inline `style={}` attributes from desk pages and `SubmitForm`.
6. Check: `npm run build:test`, the desk e2e spec still green (its selectors are `data-*` attributes and roles, which
   stay), and a screenshot of each desk page at 390 px and 1280 px in light and dark for Shane.
7. Then step 3.8 continues: the 390 px check and the accessibility scan run against this design.

## 7. Decisions for Shane

Defaults are in force; accepting them needs no reply.

1. **Direction.** (a) The operations ledger above. (b) A softer, card-based look (more white space, fewer rows per
   screen). **Default: (a)**: the users are repeat operators, and the PRD's manager views are lists.
2. **Dark mode.** (a) Follow the system setting. (b) Light only. **Default: (a)**: tokens make it nearly free.
3. **Template pages.** (a) The root styles (type, links, forms, buttons) apply app-wide, so login, settings and the
   desk look like one product; component classes stay desk-only. (b) Desk pages only. **Default: (a)**, with no file
   under a template-owned path edited (`foundation:drift` stays clean).

## 8. Not in scope

A logo or brand mark, illustrations, charts beyond an optional capacity bar, animation, a component library, a CSS
framework, a web font, and any change to what a page shows or allows.
