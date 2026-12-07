/* eslint-disable @typescript-eslint/no-explicit-any -- untyped JSON fixtures and config documents */
// The engines against the Python oracle's committed answers (tools/oracle.py). Needs no Python: CI regenerates the
// answers separately and fails if they differ from the committed file.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addBusinessMinutes, businessMinutesBetween, compileCalendar } from '../../src/lib/desk/calendar';
import { DeskError } from '../../src/lib/desk/num';
import { elapsedMinutes } from '../../src/lib/desk/sla';
import { formatDeskTime, parseDeskTime } from '../../src/lib/desk/time';

const cases = JSON.parse(readFileSync('fixtures/generated/cases.json', 'utf8'));
const expected = JSON.parse(readFileSync('fixtures/generated/expected.json', 'utf8'));
const cals = cases.calendars.map(compileCalendar);
const T = parseDeskTime;

function engine(c: any): unknown {
  const cal = cals[c.calendar];
  const a = c.args;
  if (c.op === 'between') return { minutes: businessMinutesBetween(cal, T(a.a), T(a.b)) };
  if (c.op === 'add') {
    try {
      return { at: formatDeskTime(addBusinessMinutes(cal, T(a.a), a.n)) };
    } catch (e) {
      if (e instanceof DeskError && e.code === 'CALENDAR_EXHAUSTED') return { error: e.code };
      throw e;
    }
  }
  return { minutes: elapsedMinutes(cal, a.spans.map(([f, t]: [string, string]) => ({ from: T(f), to: T(t) })), T(a.now)) };
}

describe('engines against the oracle', () => {
  it(`agree on all ${cases.cases.length} generated cases (seed ${cases.seed})`, () => {
    expect(expected.seed).toBe(cases.seed);
    expect(expected.answers).toHaveLength(cases.cases.length);
    const disagreements = cases.cases
      .map((c: any, i: number) => ({ id: c.id, engine: engine(c), oracle: expected.answers[i] }))
      .filter((d: any) => JSON.stringify(d.engine) !== JSON.stringify(d.oracle));
    console.log(`oracle: seed ${cases.seed}, ${cases.cases.length} cases, ${cases.cases.length - disagreements.length} agree, ${disagreements.length} differ`);
    expect(disagreements.slice(0, 5)).toEqual([]);
  });
});
