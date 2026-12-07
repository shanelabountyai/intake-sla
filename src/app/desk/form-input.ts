import type { Form } from '@/lib/desk/forms';

// Phase 3 decision 2 (a): one named input per field, `f.<key>`, read on the server by the form definition. Only the
// shape changes here (a numeral to an integer, "true"/"false" to a boolean, an empty input to absent); whether the
// value is valid is the engine's call, and a submit it rejects is still recorded (CLAUDE.md rule 5).
export function valuesFrom(form: Form, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of form.fields) {
    const raw = input[`f.${f.key}`];
    if (typeof raw !== 'string' || raw.trim() === '') continue;
    if (f.kind === 'integer') out[f.key] = /^-?\d+$/.test(raw.trim()) && Number.isSafeInteger(Number(raw.trim())) ? Number(raw.trim()) : raw;
    else if (f.kind === 'boolean') out[f.key] = raw === 'true' ? true : raw === 'false' ? false : raw;
    else out[f.key] = raw;
  }
  return out;
}
