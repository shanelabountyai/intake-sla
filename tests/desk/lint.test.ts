// desk:lint must fail on what CLAUDE.md non-negotiable 2 says it enforces (five-lens item 10, D-062).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'desk-lint-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function lint(src: string): { code: number; out: string } {
  rmSync(join(dir, 'case.ts'), { force: true });
  writeFileSync(join(dir, 'case.ts'), src);
  try {
    return { code: 0, out: execFileSync('npx', ['tsx', 'scripts/desk/lint.ts', dir], { encoding: 'utf8' }) };
  } catch (e) {
    const err = e as { status: number; stdout: string };
    return { code: err.status, out: err.stdout };
  }
}

describe('desk:lint', () => {
  it('passes integer code', () => {
    const r = lint('export const f = (a: number, b: number) => Math.max(a, b) + 10 + 1e3 + 0x1f;\n');
    expect(r.code, r.out).toBe(0);
  });
  it.each([
    ['a fractional literal', 'export const x = 1.5;\n'],
    ['a leading-dot literal', 'export const x = .5;\n'],
    ['a negative exponent', 'export const x = 2e-3;\n'],
    ['Math.round', 'export const f = (a: number) => Math.round(a);\n'],
    ['Math.sqrt', 'export const f = (a: number) => Math.sqrt(a);\n'],
    ['the ** operator', 'export const f = (a: number) => a ** -1;\n'],
    ['parseFloat', 'export const f = (a: string) => parseFloat(a);\n'],
  ])('fails on %s', (_name, src) => {
    const r = lint(src);
    expect(r.code, r.out).toBe(1);
  });
});
