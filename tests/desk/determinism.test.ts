// Same events, configuration and now give byte-identical canonical JSON — across two runs, and when every object in
// every configuration document has its keys reordered (arrays keep their order: rule and keyword order is meaning).
import { describe, expect, it } from 'vitest';
import { readGolden, run } from '../../scripts/desk/cases';
import { canonical } from '../../src/lib/desk/canonical';
import type { ConfigDocs } from '../../src/lib/desk/config';
import { docs, rng } from './helpers';

function shuffleKeys(v: unknown, r: ReturnType<typeof rng>): unknown {
  if (Array.isArray(v)) return v.map((x) => shuffleKeys(x, r));
  if (v === null || typeof v !== 'object') return v;
  const keys = Object.keys(v);
  for (let i = keys.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [keys[i], keys[j]] = [keys[j]!, keys[i]!];
  }
  return Object.fromEntries(keys.map((k) => [k, shuffleKeys((v as Record<string, unknown>)[k], r)]));
}

const all = readGolden().flatMap((f) => f.cases);
const outputs = (d: ConfigDocs) => all.map((c) => canonical(run(d, c))).join('\n');

describe('determinism', () => {
  const reference = outputs(docs);
  it(`two runs over ${all.length} golden cases are byte-identical`, () => expect(outputs(docs)).toBe(reference));
  for (const seed of [1, 2, 3, 20261207]) {
    it(`configuration keys reordered (seed ${seed}) give byte-identical output`, () => {
      const shuffled = shuffleKeys(docs, rng(seed)) as ConfigDocs;
      expect(canonical(Object.keys(shuffled))).not.toBe(canonical(Object.keys(docs)));
      expect(outputs(shuffled)).toBe(reference);
    });
  }
  it('canonical JSON sorts keys by code point and refuses a float', () => {
    expect(canonical({ b: 1, a: [true, null, 'x'], 'ﬀ': 0, '𝔸': 0 })).toBe('{"a":[true,null,"x"],"b":1,"ﬀ":0,"𝔸":0}');
    expect(() => canonical({ a: 0.5 })).toThrow(/NOT_AN_INTEGER/);
  });
});
