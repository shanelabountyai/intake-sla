/* eslint-disable @typescript-eslint/no-explicit-any -- untyped JSON fixtures and config documents */
import { describe, expect, it } from 'vitest';
import { addBusinessMinutes, businessMinutesBetween, compileCalendar } from '../../src/lib/desk/calendar';
import { parseDeskTime } from '../../src/lib/desk/time';
import { cfg, clone, docs, rng } from './helpers';

const cal = cfg.calendar;
const base = docs.calendar as any;
const invalid = (mutate: (c: any) => void) => {
  const c = clone(base);
  mutate(c);
  return () => compileCalendar(c);
};

describe('calendar validation', () => {
  it('refuses overlapping, unsorted, empty and reversed intervals', () => {
    expect(invalid((c) => (c.week.mon = [['09:00', '12:00'], ['11:00', '17:00']]))).toThrow(/CALENDAR_INVALID/);
    expect(invalid((c) => (c.week.mon = [['13:00', '17:00'], ['09:00', '12:00']]))).toThrow(/CALENDAR_INVALID/);
    expect(invalid((c) => (c.week.mon = [['09:00', '09:00']]))).toThrow(/CALENDAR_INVALID/);
    expect(invalid((c) => (c.week.mon = [['17:00', '09:00']]))).toThrow(/CALENDAR_INVALID/);
    expect(invalid((c) => (c.week.mon = [['09:00', '24:01']]))).toThrow(/CALENDAR_INVALID/);
  });
  it('refuses a date both closed and special, and a week with no open interval', () => {
    expect(invalid((c) => (c.special_hours['2027-01-18'] = [['09:00', '12:00']]))).toThrow(/CALENDAR_INVALID/);
    expect(invalid((c) => { for (const d of Object.keys(c.week)) c.week[d] = []; })).toThrow(/CALENDAR_INVALID/);
  });
  it('allows touching intervals, 24:00 as an end, and an empty special day (D-031)', () => {
    const c = clone(base);
    c.week.sat = [['20:00', '24:00']];
    c.week.mon = [['09:00', '12:00'], ['12:00', '17:00']];
    c.special_hours['2027-01-05'] = [];
    const k = compileCalendar(c);
    expect(businessMinutesBetween(k, parseDeskTime('2027-01-04T09:00'), parseDeskTime('2027-01-04T17:00'))).toBe(480);
    expect(businessMinutesBetween(k, parseDeskTime('2027-01-05T00:00'), parseDeskTime('2027-01-06T00:00'))).toBe(0);
    expect(businessMinutesBetween(k, parseDeskTime('2027-01-09T23:00'), parseDeskTime('2027-01-10T00:00'))).toBe(60);
  });
});

describe('calendar arithmetic', () => {
  it('a > b is RANGE_INVALID; n < 0 is RANGE_INVALID', () => {
    expect(() => businessMinutesBetween(cal, 10, 9)).toThrow(/RANGE_INVALID/);
    expect(() => addBusinessMinutes(cal, 10, -1)).toThrow(/RANGE_INVALID/);
  });
  it('a target unreachable in 366 days is CALENDAR_EXHAUSTED', () => {
    const t = parseDeskTime('2027-01-04T09:00');
    const yearOfMinutes = businessMinutesBetween(cal, t, t + 366 * 1440);
    expect(() => addBusinessMinutes(cal, t, yearOfMinutes + 480 * 2)).toThrow(/CALENDAR_EXHAUSTED/);
  });

  const SEED = 20261207;
  const N = 2000;
  it(`properties hold on ${N} seeded cases (seed ${SEED})`, () => {
    const r = rng(SEED);
    const t0 = parseDeskTime('2026-12-01T00:00');
    for (let i = 0; i < N; i++) {
      const a = t0 + r.int(0, 90 * 1440);
      const b = a + r.int(0, 30 * 1440);
      const c = b + r.int(0, 30 * 1440);
      const n = r.int(0, 6000);
      const t = addBusinessMinutes(cal, a, n);
      expect(businessMinutesBetween(cal, a, t)).toBe(n); // round trip
      if (n > 0) expect(businessMinutesBetween(cal, a, t - 1)).toBe(n - 1); // earliest
      expect(businessMinutesBetween(cal, a, b) + businessMinutesBetween(cal, b, c)).toBe(businessMinutesBetween(cal, a, c)); // additive
    }
  });
});
