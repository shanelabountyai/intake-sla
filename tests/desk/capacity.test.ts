import { describe, expect, it } from 'vitest';
import { capacity } from '../../src/lib/desk/capacity';
import { parseDeskTime } from '../../src/lib/desk/time';
import { cfg } from './helpers';

const now = parseDeskTime('2027-01-04T09:00');
const one = (time_off: [string, string][]) => [{ id: 'm1', allocation_bps: 10000, time_off }];

describe('capacity', () => {
  it('overlapping time off is merged, not counted twice', () => {
    const a = capacity(cfg, { team: 'creative', now, horizon_days: 7, members: one([['2027-01-05T00:00', '2027-01-06T00:00'], ['2027-01-05T12:00', '2027-01-06T12:00']]), requests: [] });
    expect(a.available_min).toBe(2400 - 480 - 180);
  });
  it('time off outside the window is clipped', () => {
    const a = capacity(cfg, { team: 'creative', now, horizon_days: 7, members: one([['2026-12-01T00:00', '2027-01-04T12:00']]), requests: [] });
    expect(a.available_min).toBe(2400 - 180);
  });
  it('nothing available and nothing committed is the first band', () => {
    const a = capacity(cfg, { team: 'creative', now, horizon_days: 7, members: one([['2027-01-01T00:00', '2027-02-01T00:00']]), requests: [] });
    expect(a).toMatchObject({ available_min: 0, utilisation_bps: null, band: 'ok' });
  });
  it('a size the current configuration no longer has is counted at the effort the request pinned (D-048)', () => {
    const a = capacity(cfg, { team: 'events', now, horizon_days: 7, members: one([]), requests: [{ id: 'a', queue: 'events', state: 'triaged', size: 'GONE', effort_min: 90 }] });
    expect(a.committed_min).toBe(90);
  });
  it('only sized open work in the team\'s queues commits; unsized intake is counted', () => {
    const a = capacity(cfg, {
      team: 'events', now, horizon_days: 7, members: one([]),
      requests: [
        { id: 'a', queue: 'events', state: 'in_progress', size: 'S' },
        { id: 'b', queue: 'events-emea', state: 'waiting_on_requester', size: 'S' },
        { id: 'c', queue: 'events', state: 'delivered', size: 'XL' },
        { id: 'd', queue: 'web', state: 'triaged', size: 'XL' },
        { id: 'e', queue: 'events', state: 'submitted', size: null },
      ],
    });
    expect(a).toMatchObject({ committed_min: 480, unsized_intake: 1 });
  });
});
