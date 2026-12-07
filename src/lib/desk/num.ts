// Integer helpers. The engines divide only through idiv (PRD design rule 2; desk:lint enforces it).

export class DeskError extends Error {
  constructor(
    readonly code: string,
    detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'DeskError';
  }
}

export function assertInt(n: unknown, what: string): asserts n is number {
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) throw new DeskError('NOT_AN_INTEGER', what);
}

/** Integer division with the remainder dropped. Defined only for a non-negative dividend and a positive divisor. */
export function idiv(a: number, b: number): number {
  assertInt(a, 'idiv dividend');
  assertInt(b, 'idiv divisor');
  if (a < 0 || b <= 0) throw new DeskError('IDIV_DOMAIN', `${a} // ${b}`);
  return (a - (a % b)) / b; // exact: the numerator is a multiple of b
}

/** Unicode code point order (not UTF-16 unit order, not locale order). */
export function cmpCodePoints(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < x.length && i < y.length; i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}
