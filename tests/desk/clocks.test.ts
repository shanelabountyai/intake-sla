// For every golden clock request: elapsed never decreases as `now` moves forward, and a clock that is met, missed or
// cancelled at some `now` keeps that status at every later `now`.
import { describe, expect, it } from 'vitest';
import { readGolden } from '../../scripts/desk/cases';
import { type DeskEvent } from '../../src/lib/desk/lifecycle';
import { clocks } from '../../src/lib/desk/sla';
import { formatDeskTime, parseDeskTime } from '../../src/lib/desk/time';
import { cfg } from './helpers';

const cases = readGolden().find((f) => f.family === 'clocks')!.cases;
const STEP = 7; // minutes; co-prime with the hour so the walk lands on varied minutes

describe('clock monotonicity over every golden request', () => {
  for (const c of cases) {
    it(c.id, () => {
      const events = c.input.events as DeskEvent[];
      const start = parseDeskTime(events[0]!.at);
      const end = parseDeskTime(c.input.now) + 3 * 1440;
      let prev: ReturnType<typeof clocks> | null = null;
      for (let now = start; now <= end; now += STEP) {
        // The log grows in seq order: at `now` it holds the longest seq prefix whose events are all at or before now.
        const cut = events.findIndex((e) => parseDeskTime(e.at) > now);
        const live = cut === -1 ? events : events.slice(0, cut);
        const k = clocks(cfg, live, now);
        if (prev) {
          for (const name of ['first_response', 'resolution'] as const) {
            const [a, b] = [prev[name]!, k[name]!];
            expect(b.elapsed_min, `${name} at ${formatDeskTime(now)}`).toBeGreaterThanOrEqual(a.elapsed_min);
            if (['met', 'missed', 'cancelled'].includes(a.status)) expect(b.status, `${name} at ${formatDeskTime(now)}`).toBe(a.status);
          }
        }
        prev = k;
      }
    });
  }
});

describe('clock rules', () => {
  it('no clocks before an OK submit', () => {
    expect(clocks(cfg, [], parseDeskTime('2027-01-04T09:00'))).toEqual({ state: null, priority: null, first_response: null, resolution: null });
  });
  it('a breach while paused outranks paused, and due_at is the past time the target was reached', () => {
    const c = cases.find((x) => x.id === 'WE-11/delivered')!;
    const k = clocks(cfg, c.input.events, parseDeskTime(c.input.now));
    expect(k.resolution).toMatchObject({ status: 'breached', due_at: '2027-01-15T13:00' });
  });
});
