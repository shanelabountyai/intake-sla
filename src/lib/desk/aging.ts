// Age (PRD section 10): business minutes since submission for an open request. Pauses do not reduce it.
import { businessMinutesBetween } from './calendar';
import { type DeskConfig, bandFor } from './config';
import { type DeskEvent, TERMINAL, replay } from './lifecycle';

export interface Age { age_min: number; bucket: string }

export function aging(cfg: DeskConfig, events: readonly DeskEvent[], now: number): Age | null {
  const r = replay(cfg, events, now);
  if (!r.request || r.state === null || TERMINAL.has(r.state)) return null;
  const age = businessMinutesBetween(cfg.calendar, r.request.submitted_at, now);
  return { age_min: age, bucket: bandFor(cfg.aging, age) };
}
