// Capacity (PRD section 9): available business minutes against committed effort, for one team, at `now`.
import { businessMinutesBetween } from './calendar';
import { type DeskConfig, bandFor } from './config';
import type { State } from './lifecycle';
import { DeskError, assertInt, idiv } from './num';
import { MIN_PER_DAY, parseDeskTime } from './time';

export interface Member { id: string; allocation_bps: number; time_off: readonly (readonly [string, string])[] }
/** A request as the capacity view needs it. For an unsized request, `queue` is where routing would send it. */
export interface CapacityRequest { id: string; queue: string; state: State; size: string | null; /** Effort under the request's own pinned sizes (D-048); without it, `cfg.sizes` is read. */ effort_min?: number }
export interface CapacityInput { team: string; now: number; horizon_days?: number; members: readonly Member[]; requests: readonly CapacityRequest[] }
export interface CapacityView {
  team: string;
  window_from: number;
  window_to: number;
  base_min: number;
  available_min: number;
  committed_min: number;
  free_min: number;
  utilisation_bps: number | null;
  band: string;
  unsized_intake: number;
}

const COMMITTED: ReadonlySet<State> = new Set(['triaged', 'in_progress', 'waiting_on_requester']);
const UNSIZED: ReadonlySet<State> = new Set(['submitted', 'needs_info']);

export function capacity(cfg: DeskConfig, input: CapacityInput): CapacityView {
  const cal = cfg.calendar;
  const days = input.horizon_days ?? cfg.capacity.horizon_days;
  assertInt(days, 'horizon_days');
  const from = input.now;
  const to = from + days * MIN_PER_DAY;
  const base = businessMinutesBetween(cal, from, to);

  let available = 0;
  for (const m of input.members) {
    assertInt(m.allocation_bps, 'allocation_bps');
    if (m.allocation_bps < 0 || m.allocation_bps > 10000) throw new DeskError('CAPACITY_INVALID', `${m.id}: allocation_bps`);
    // Clip each span to the window, then merge overlaps, so no minute off is counted twice.
    const spans = m.time_off
      .map(([a, b]) => [Math.max(parseDeskTime(a), from), Math.min(parseDeskTime(b), to)] as const)
      .filter(([a, b]) => b > a)
      .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const merged: [number, number][] = [];
    for (const [a, b] of spans) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b);
      else merged.push([a, b]);
    }
    const off = merged.reduce((n, [a, b]) => n + businessMinutesBetween(cal, a, b), 0);
    available += idiv((base - off) * m.allocation_bps, 10000);
  }

  let committed = 0;
  let unsized = 0;
  for (const r of input.requests) {
    if (cfg.queueTeam.get(r.queue) !== input.team) continue;
    if (UNSIZED.has(r.state)) unsized++;
    if (!COMMITTED.has(r.state)) continue;
    const effort = r.size === null ? undefined : (r.effort_min ?? cfg.sizes.get(r.size));
    if (effort !== undefined) assertInt(effort, 'effort_min');
    if (effort === undefined) throw new DeskError('CAPACITY_INVALID', `${r.id}: size ${String(r.size)}`);
    committed += effort;
  }

  const bands = cfg.capacity.bands;
  const utilisation = available === 0 ? null : idiv(committed * 10000, available);
  const band = utilisation !== null ? bandFor(bands, utilisation) : committed > 0 ? bands[bands.length - 1]!.label : bands[0]!.label;
  return {
    team: input.team,
    window_from: from,
    window_to: to,
    base_min: base,
    available_min: available,
    committed_min: committed,
    free_min: available - committed,
    utilisation_bps: utilisation,
    band,
    unsized_intake: unsized,
  };
}
