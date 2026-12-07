// Canonical JSON (PRD design rule 7): object keys sorted by Unicode code point, no whitespace, integers in plain
// decimal. A non-integer number is refused, so a float cannot reach an output unnoticed.
import { DeskError, cmpCodePoints } from './num';

export function canonical(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new DeskError('NOT_AN_INTEGER', String(value));
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value as object)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort(cmpCodePoints);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  throw new DeskError('NOT_CANONICAL', typeof value);
}
