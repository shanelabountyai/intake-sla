/* eslint-disable @typescript-eslint/no-explicit-any -- untyped JSON fixtures and config documents */
// Shared by desk:eval and tests/desk/golden.test.ts: load config/desk/, run one golden case, compare.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { aging } from '../../src/lib/desk/aging';
import { FakeModel, suggestType } from '../../src/lib/desk/assist';
import { businessMinutesBetween, addBusinessMinutes } from '../../src/lib/desk/calendar';
import { canonical } from '../../src/lib/desk/canonical';
import { type ConfigDocs, type DeskConfig, loadConfig } from '../../src/lib/desk/config';
import { capacity } from '../../src/lib/desk/capacity';
import { validateSubmission } from '../../src/lib/desk/forms';
import { replay } from '../../src/lib/desk/lifecycle';
import { route } from '../../src/lib/desk/routing';
import { clocks } from '../../src/lib/desk/sla';
import { formatDeskTime, parseDeskTime } from '../../src/lib/desk/time';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

export function readConfigDocs(dir = 'config/desk'): ConfigDocs {
  const formsDir = join(dir, 'forms');
  return {
    calendar: json(join(dir, 'calendar.json')),
    forms: readdirSync(formsDir).filter((f) => f.endsWith('.json')).sort().map((f) => json(join(formsDir, f))),
    routing: json(join(dir, 'routing-rules.json')),
    sla_policy: json(join(dir, 'sla-policy.json')),
    sizes: json(join(dir, 'sizes.json')),
    capacity: json(join(dir, 'capacity.json')),
    aging: json(join(dir, 'aging.json')),
    queues: json(join(dir, 'queues.json')),
    assist_keywords: json(join(dir, 'assist-keywords.json')),
    assist: json(join(dir, 'assist.json')),
  };
}

export interface GoldenCase { id: string; fn: string; note?: string; input: Record<string, any>; expect: Record<string, unknown> }
export const FAMILIES = ['calendar', 'forms', 'routing', 'lifecycle', 'clocks', 'capacity', 'aging', 'assist'] as const;

export function readGolden(): { family: string; cases: GoldenCase[] }[] {
  return FAMILIES.map((family) => ({ family, cases: json(`fixtures/golden/${family}.json`).cases }));
}

export function run(docs: ConfigDocs, c: GoldenCase): unknown {
  const i = c.input;
  const cfg: DeskConfig = loadConfig(i.extra_forms ? { ...docs, forms: [...docs.forms, ...i.extra_forms] } : docs);
  switch (c.fn) {
    case 'between':
      return { minutes: businessMinutesBetween(cfg.calendar, parseDeskTime(i.a), parseDeskTime(i.b)) };
    case 'add':
      return { at: formatDeskTime(addBusinessMinutes(cfg.calendar, parseDeskTime(i.a), i.n)) };
    case 'validate':
      return { errors: validateSubmission(cfg.forms.get(i.form)!, i.values) };
    case 'route':
      return route(cfg.routing, i.type, i.values);
    case 'replay':
      return replay(cfg, i.events, parseDeskTime(i.now));
    case 'clocks':
      return clocks(cfg, i.events, parseDeskTime(i.now));
    case 'capacity':
      return capacity(cfg, { ...i, now: parseDeskTime(i.now) } as any);
    case 'aging':
      return aging(cfg, i.events, parseDeskTime(i.now));
    case 'classify':
      return suggestType(cfg, new FakeModel(cfg), i.text);
    default:
      throw new Error(`unknown fn ${c.fn}`);
  }
}

/** Every field the case states, compared canonically; fields it does not state are not asserted. */
export function diff(expect: Record<string, unknown>, actual: unknown, path = ''): string[] {
  const out: string[] = [];
  for (const [k, want] of Object.entries(expect)) {
    const got = actual !== null && typeof actual === 'object' ? (actual as Record<string, unknown>)[k] : undefined;
    const p = path ? `${path}.${k}` : k;
    if (want !== null && typeof want === 'object' && !Array.isArray(want)) out.push(...diff(want as Record<string, unknown>, got, p));
    else if (got === undefined || canonical(got) !== canonical(want)) out.push(`${p}: expected ${canonical(want)}, got ${got === undefined ? 'nothing' : canonical(got)}`);
  }
  return out;
}
