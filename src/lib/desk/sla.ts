// SLA clocks (PRD section 8), derived on read from the replay, the configuration and `now`. Nothing here is stored.
import { addBusinessMinutes, businessMinutesBetween, type Calendar } from './calendar';
import { type DeskConfig, targetsFor } from './config';
import type { Priority } from './forms';
import { type Applied, type DeskEvent, type Replay, type State, replay } from './lifecycle';
import { idiv } from './num';
import { formatDeskTime } from './time';

export const CLOCK_STATUSES = ['cancelled', 'met', 'missed', 'breached', 'paused', 'at_risk', 'on_track'] as const;
export type ClockStatus = (typeof CLOCK_STATUSES)[number];

export interface Clock {
  status: ClockStatus;
  elapsed_min: number;
  target_min: number;
  remaining_min: number;
  over_by_min: number;
  due_at: string | null;
  at_risk_threshold_min: number;
  breached_before_stop?: boolean; // only on a `cancelled` clock
}

/** How a clock ended, if it did: judged (`stopped`) or without a verdict (`ended`). */
type End = { kind: 'stopped' | 'ended'; at: number; priority: Priority } | null;

export interface Span { from: number; to: number } // half-open, desk minutes

const FR_COUNTS: ReadonlySet<State> = new Set(['submitted']);
const RES_COUNTS: ReadonlySet<State> = new Set(['submitted', 'triaged', 'in_progress']);

/** The intervals during which the request was in a counting state, from submit up to `until`. */
function countingSpans(applied: readonly Applied[], counts: ReadonlySet<State>, until: number): Span[] {
  const spans: Span[] = [];
  applied.forEach((a, i) => {
    if (a.at >= until || !counts.has(a.state_after)) return;
    const to = Math.min(i + 1 < applied.length ? applied[i + 1]!.at : until, until);
    if (to > a.at) spans.push({ from: a.at, to });
  });
  return spans;
}

/** The earliest time the counted minutes reach `target`, or null if they have not by the end of the spans. */
function reachedAt(cal: Calendar, spans: readonly Span[], target: number): number | null {
  let counted = 0;
  for (const s of spans) {
    const here = businessMinutesBetween(cal, s.from, s.to);
    if (counted + here >= target) return addBusinessMinutes(cal, s.from, target - counted);
    counted += here;
  }
  return null;
}

/** Business minutes inside the counting spans, each cut at `until`. The Python oracle answers the same question. */
export function elapsedMinutes(cal: Calendar, spans: readonly Span[], until: number): number {
  return spans.reduce((n, s) => (s.from < until ? n + businessMinutesBetween(cal, s.from, Math.min(s.to, until)) : n), 0);
}

function judge(cfg: DeskConfig, spans: Span[], target: number, end: End, counting: boolean, evalAt: number): Clock {
  const cal = cfg.calendar;
  const elapsed = elapsedMinutes(cal, spans, evalAt);
  const threshold = idiv(target * cfg.policy.at_risk_bps, 10000);
  const remaining = target - elapsed;
  const over = Math.max(0, elapsed - target);
  let due: number | null = null;
  if (end?.kind !== 'ended') {
    due = reachedAt(cal, spans, target);
    // Not reached yet: where it would land if the clock goes on counting from now (or from just before the stop).
    if (due === null && counting) due = addBusinessMinutes(cal, evalAt, target - elapsed);
  }
  let status: ClockStatus;
  if (end?.kind === 'ended') status = 'cancelled';
  else if (end) status = elapsed <= target ? 'met' : 'missed';
  else if (elapsed > target) status = 'breached';
  else if (!counting) status = 'paused';
  else status = remaining <= threshold ? 'at_risk' : 'on_track';
  const clock: Clock = {
    status,
    elapsed_min: elapsed,
    target_min: target,
    remaining_min: remaining,
    over_by_min: over,
    due_at: due === null ? null : formatDeskTime(due),
    at_risk_threshold_min: threshold,
  };
  if (status === 'cancelled') clock.breached_before_stop = elapsed > target;
  return clock;
}

export interface Clocks { state: State | null; priority: Priority | null; first_response: Clock | null; resolution: Clock | null }

export function clocksFromReplay(cfg: DeskConfig, r: Replay, now: number): Clocks {
  if (!r.request || r.state === null) return { state: r.state, priority: null, first_response: null, resolution: null };
  const { type, priority } = r.request;
  const after = r.applied.slice(1);

  // First response: counts while `submitted`; the first move out of `submitted` ends it.
  const leave = after.find((a) => a.state_before === 'submitted' && a.state_after !== 'submitted');
  const frEnd: End = leave ? { kind: leave.name === 'cancel' ? 'ended' : 'stopped', at: leave.at, priority: leave.priority_before! } : null;
  const frAt = frEnd?.at ?? now;
  const fr = judge(cfg, countingSpans(r.applied, FR_COUNTS, frAt), targetsFor(cfg, type, frEnd?.priority ?? priority).first_response_min, frEnd, true, frAt);

  // Resolution: counts in submitted, triaged, in_progress; judged at `closed`, no verdict at `declined` or `cancelled`.
  const last = after.find((a) => a.state_after === 'closed' || a.state_after === 'declined' || a.state_after === 'cancelled');
  const resEnd: End = last ? { kind: last.state_after === 'closed' ? 'stopped' : 'ended', at: last.at, priority: last.priority_before! } : null;
  const resAt = resEnd?.at ?? now;
  const stateAtEval = last ? last.state_before! : r.state;
  const res = judge(cfg, countingSpans(r.applied, RES_COUNTS, resAt), targetsFor(cfg, type, resEnd?.priority ?? priority).resolution_min, resEnd, RES_COUNTS.has(stateAtEval), resAt);

  return { state: r.state, priority, first_response: fr, resolution: res };
}

export function clocks(cfg: DeskConfig, events: readonly DeskEvent[], now: number): Clocks {
  return clocksFromReplay(cfg, replay(cfg, events, now), now);
}
