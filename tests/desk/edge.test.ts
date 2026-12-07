import { describe, expect, it } from 'vitest';
import { fromDeskTime, toDeskMinute, toDeskTime } from '@/app/desk/edge';
import { loadConfig } from '@/lib/desk/config';
import { parseDeskTime } from '@/lib/desk/time';
import { readConfigDocs } from '../../scripts/desk/cases';

// PHASE-2-PLAN risk 2: the wrong sign of the offset shifts every clock by 12 hours. Known answers with the PRD
// calendar's utc_offset_minutes = -360 (desk time = UTC - 6 h).
const cal = loadConfig(readConfigDocs()).calendar;

describe('desk-time edge (D-018)', () => {
  it('uses the PRD calendar offset', () => expect(cal.utcOffsetMinutes).toBe(-360));

  it.each([
    ['2027-01-04T15:00:00.000Z', '2027-01-04T09:00'],
    ['2027-01-04T23:00:00.000Z', '2027-01-04T17:00'],
    ['2027-01-05T05:59:00.000Z', '2027-01-04T23:59'],
    ['2027-01-05T06:00:00.000Z', '2027-01-05T00:00'],
  ])('%s is desk %s, and back', (utc, desk) => {
    expect(toDeskTime(cal, new Date(utc))).toBe(desk);
    expect(fromDeskTime(cal, desk).toISOString()).toBe(utc);
  });

  it('drops seconds: an instant maps to the desk minute it falls in', () => {
    expect(toDeskTime(cal, new Date('2027-01-04T15:00:59.999Z'))).toBe('2027-01-04T09:00');
    expect(toDeskMinute(cal, new Date('2027-01-04T15:00:59.999Z'))).toBe(parseDeskTime('2027-01-04T09:00'));
  });
});
