import { describe, expect, it } from 'vitest';
import { diff, readGolden, run } from '../../scripts/desk/cases';
import { docs } from './helpers';

for (const { family, cases } of readGolden()) {
  describe(`golden: ${family}`, () => {
    for (const c of cases) it(c.id, () => expect(diff(c.expect, run(docs, c))).toEqual([]));
  });
}

describe('the comparison itself', () => {
  it('reports a wrong value, a missing field and a nested difference', () => {
    expect(diff({ a: 1 }, { a: 2 })).toEqual(['a: expected 1, got 2']);
    expect(diff({ a: null }, {})).toEqual(['a: expected null, got nothing']);
    expect(diff({ c: { d: 'x' } }, { c: { d: 'y', e: 1 } })).toEqual(['c.d: expected "x", got "y"']);
  });
});
