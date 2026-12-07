import type { Calendar } from '@/lib/desk/calendar';
import { formatDeskTime, parseDeskTime } from '@/lib/desk/time';

// The one place a UTC instant meets desk time (PRD 7, D-018): desk minutes = UTC minutes + the calendar's fixed
// `utc_offset_minutes`. No daylight saving. Seconds are dropped, so an instant maps to the desk minute it falls in.
const MS_PER_MIN = 60_000;

export const toDeskMinute = (cal: Calendar, instant: Date) => Math.floor(instant.getTime() / MS_PER_MIN) + cal.utcOffsetMinutes;
export const toDeskTime = (cal: Calendar, instant: Date) => formatDeskTime(toDeskMinute(cal, instant));
export const fromDeskTime = (cal: Calendar, deskTime: string) => new Date((parseDeskTime(deskTime) - cal.utcOffsetMinutes) * MS_PER_MIN);
