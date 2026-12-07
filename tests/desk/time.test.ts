import { describe, expect, it } from 'vitest';
import { civilFromDays, daysFromCivil, formatDeskTime, parseDate, parseDateOrNull, parseDeskTime, weekday } from '../../src/lib/desk/time';

describe('desk time', () => {
  it('known weekdays', () => {
    expect(weekday(0)).toBe(3); // 1970-01-01 Thursday
    expect(weekday(parseDate('2027-01-01'))).toBe(4); // Friday
    expect(weekday(parseDate('2027-01-04'))).toBe(0); // Monday
  });
  it('leap days', () => {
    expect(parseDateOrNull('2028-02-29')).not.toBeNull();
    expect(parseDateOrNull('2027-02-29')).toBeNull();
    expect(parseDateOrNull('2100-02-29')).toBeNull();
    expect(parseDateOrNull('2000-02-29')).not.toBeNull();
  });
  it('the day after 2027-12-31 is 2028-01-01', () => {
    expect(parseDate('2028-01-01') - parseDate('2027-12-31')).toBe(1);
  });
  it('round-trips every day from 1970 to 2100', () => {
    for (let d = 0; d <= daysFromCivil(2100, 12, 31); d++) {
      const { y, m, d: dd } = civilFromDays(d);
      expect(daysFromCivil(y, m, dd)).toBe(d);
    }
  });
  it('parses and formats desk times; refuses bad ones', () => {
    expect(formatDeskTime(parseDeskTime('2027-01-04T10:05'))).toBe('2027-01-04T10:05');
    expect(parseDeskTime('1970-01-01T00:01')).toBe(1);
    for (const bad of ['2027-01-04T24:00', '2027-01-04 10:00', '2027-02-30T10:00', '1969-12-31T23:59', '2027-01-04T10:60', '2027-1-4T10:00']) {
      expect(() => parseDeskTime(bad), bad).toThrow(/BAD_DESK_TIME/);
    }
  });
});
