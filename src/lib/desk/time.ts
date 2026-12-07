// Desk time: `YYYY-MM-DDTHH:MM` on the desk's own axis, as integer minutes since 1970-01-01T00:00 (PRD section 7).
// Civil-date arithmetic after Howard Hinnant's days_from_civil, restricted to years 1970 to 9999 so every
// intermediate value is non-negative and idiv applies.
import { DeskError, idiv } from './num';

export const MIN_PER_DAY = 1440;
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const HHMM_RE = /^(\d{2}):(\d{2})$/;

export function daysInMonth(y: number, m: number): number {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = idiv(yy, 400);
  const yoe = yy - era * 400;
  const doy = idiv(153 * (m > 2 ? m - 3 : m + 9) + 2, 5) + d - 1;
  const doe = yoe * 365 + idiv(yoe, 4) - idiv(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(days: number): { y: number; m: number; d: number } {
  const z = days + 719468;
  const era = idiv(z, 146097);
  const doe = z - era * 146097;
  const yoe = idiv(doe - idiv(doe, 1460) + idiv(doe, 36524) - idiv(doe, 146096), 365);
  const doy = doe - (365 * yoe + idiv(yoe, 4) - idiv(yoe, 100));
  const mp = idiv(5 * doy + 2, 153);
  const d = doy - idiv(153 * mp + 2, 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

function civil(y: number, m: number, d: number, src: string): number {
  if (y < 1970 || y > 9999 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new DeskError('BAD_DESK_TIME', src);
  return daysFromCivil(y, m, d);
}

/** `YYYY-MM-DD` → day number, or null when it is not a real calendar date. */
export function parseDateOrNull(s: string): number | null {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1970 || y > 9999 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return daysFromCivil(y, mo, d);
}

export function parseDate(s: string): number {
  const n = parseDateOrNull(s);
  if (n === null) throw new DeskError('BAD_DESK_TIME', s);
  return n;
}

/** `YYYY-MM-DDTHH:MM` → minutes since 1970-01-01T00:00. Hours 00 to 23. */
export function parseDeskTime(s: string): number {
  const m = typeof s === 'string' ? TIME_RE.exec(s) : null;
  if (!m) throw new DeskError('BAD_DESK_TIME', String(s));
  const [hh, mm] = [Number(m[4]), Number(m[5])];
  if (hh > 23 || mm > 59) throw new DeskError('BAD_DESK_TIME', s);
  return civil(Number(m[1]), Number(m[2]), Number(m[3]), s) * MIN_PER_DAY + hh * 60 + mm;
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');

export function formatDate(day: number): string {
  const { y, m, d } = civilFromDays(day);
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

export function formatDeskTime(t: number): string {
  const day = idiv(t, MIN_PER_DAY);
  const mod = t - day * MIN_PER_DAY;
  return `${formatDate(day)}T${pad(idiv(mod, 60), 2)}:${pad(mod % 60, 2)}`;
}

/** 0 = Monday. Day 0 (1970-01-01) was a Thursday. */
export function weekday(day: number): number {
  return (day + 3) % 7;
}

/** `HH:MM` within a day, 00:00 to 24:00 inclusive → minute of day. */
export function parseHHMM(s: string): number {
  const m = typeof s === 'string' ? HHMM_RE.exec(s) : null;
  if (!m) throw new DeskError('CALENDAR_INVALID', `bad time ${String(s)}`);
  const v = Number(m[1]) * 60 + Number(m[2]);
  if (Number(m[2]) > 59 || v > MIN_PER_DAY) throw new DeskError('CALENDAR_INVALID', `bad time ${s}`);
  return v;
}
