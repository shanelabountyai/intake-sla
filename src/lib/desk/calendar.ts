// The business calendar (PRD section 7): validation, hours for a date, and the two functions everything else uses.
import { z } from 'zod';
import { DeskError, assertInt, idiv } from './num';
import { MIN_PER_DAY, WEEKDAYS, parseDateOrNull, parseHHMM, weekday } from './time';

const Interval = z.tuple([z.string(), z.string()]);
const Day = z.array(Interval);
export const CalendarSchema = z.object({
  illustrative: z.string().optional(),
  id: z.string().min(1),
  utc_offset_minutes: z.number().int().min(-1440).max(1440),
  week: z.object(Object.fromEntries(WEEKDAYS.map((d) => [d, Day])) as Record<(typeof WEEKDAYS)[number], typeof Day>).strict(),
  closed_dates: z.array(z.string()),
  special_hours: z.record(z.string(), Day),
}).strict();
export type CalendarDoc = z.infer<typeof CalendarSchema>;

type Span = readonly [number, number]; // minute of day, half-open
export interface Calendar {
  readonly id: string;
  readonly utcOffsetMinutes: number;
  readonly week: readonly (readonly Span[])[]; // index 0 = Monday
  readonly closed: ReadonlySet<number>; // day numbers
  readonly special: ReadonlyMap<number, readonly Span[]>;
}

/** Hard limit for addBusinessMinutes: the dates from a's date through 366 days later are searched. */
export const SEARCH_DAYS = 366;

function day(where: string, raw: [string, string][]): Span[] {
  const spans = raw.map(([a, b]) => [parseHHMM(a), parseHHMM(b)] as const);
  spans.forEach(([s, e], i) => {
    if (s >= e) throw new DeskError('CALENDAR_INVALID', `${where}: empty or reversed interval`);
    // Sorted and not overlapping; touching (one ends where the next starts) is allowed (D-031).
    if (i > 0 && s < spans[i - 1]![1]) throw new DeskError('CALENDAR_INVALID', `${where}: unsorted or overlapping`);
  });
  return spans;
}

export function compileCalendar(doc: unknown): Calendar {
  const p = CalendarSchema.safeParse(doc);
  if (!p.success) throw new DeskError('CALENDAR_INVALID', p.error.issues[0]?.message);
  const c = p.data;
  const week = WEEKDAYS.map((d) => day(d, c.week[d]));
  if (week.every((d) => d.length === 0)) throw new DeskError('CALENDAR_INVALID', 'a week with no open interval');
  const date = (s: string) => {
    const n = parseDateOrNull(s);
    if (n === null) throw new DeskError('CALENDAR_INVALID', `bad date ${s}`);
    return n;
  };
  const closed = new Set(c.closed_dates.map(date));
  const special = new Map<number, Span[]>();
  for (const [k, v] of Object.entries(c.special_hours)) {
    const n = date(k);
    if (closed.has(n)) throw new DeskError('CALENDAR_INVALID', `${k} is both closed and special`);
    special.set(n, day(k, v));
  }
  return { id: c.id, utcOffsetMinutes: c.utc_offset_minutes, week, closed, special };
}

export function hoursFor(cal: Calendar, dayNumber: number): readonly Span[] {
  if (cal.closed.has(dayNumber)) return [];
  return cal.special.get(dayNumber) ?? cal.week[weekday(dayNumber)]!;
}

/** Open minutes in the half-open span [a, b). a > b throws RANGE_INVALID. */
export function businessMinutesBetween(cal: Calendar, a: number, b: number): number {
  assertInt(a, 'a');
  assertInt(b, 'b');
  if (a > b) throw new DeskError('RANGE_INVALID', `${a} > ${b}`);
  let total = 0;
  for (let d = idiv(a, MIN_PER_DAY); d * MIN_PER_DAY < b; d++) {
    const base = d * MIN_PER_DAY;
    for (const [s, e] of hoursFor(cal, d)) {
      const lo = Math.max(a, base + s);
      const hi = Math.min(b, base + e);
      if (hi > lo) total += hi - lo;
    }
  }
  return total;
}

/** The earliest t ≥ a with businessMinutesBetween(a, t) = n. */
export function addBusinessMinutes(cal: Calendar, a: number, n: number): number {
  assertInt(a, 'a');
  assertInt(n, 'n');
  if (n < 0) throw new DeskError('RANGE_INVALID', `n = ${n}`);
  if (n === 0) return a;
  let left = n;
  const first = idiv(a, MIN_PER_DAY);
  for (let d = first; d <= first + SEARCH_DAYS; d++) {
    const base = d * MIN_PER_DAY;
    for (const [s, e] of hoursFor(cal, d)) {
      const lo = Math.max(a, base + s);
      const hi = base + e;
      if (hi <= lo) continue;
      if (left <= hi - lo) return lo + left;
      left -= hi - lo;
    }
  }
  throw new DeskError('CALENDAR_EXHAUSTED', `${n} minutes not reachable within ${SEARCH_DAYS} days`);
}
