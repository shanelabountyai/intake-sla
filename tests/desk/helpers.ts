import { readConfigDocs } from '../../scripts/desk/cases';
import { loadConfig } from '../../src/lib/desk/config';

export const docs = readConfigDocs();
export const cfg = loadConfig(docs);
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** mulberry32: a small seeded generator, so property tests print a seed and replay exactly. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)) };
}
