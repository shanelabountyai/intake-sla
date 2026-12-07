// Intake forms as data, and submission validation (PRD section 5).
import { z } from 'zod';
import { DeskError, cmpCodePoints } from './num';
import { parseDateOrNull } from './time';

export const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

const Field = z.object({
  key: z.string().min(1),
  kind: z.enum(['text', 'long_text', 'enum', 'integer', 'date', 'boolean', 'url']),
  required: z.boolean(),
  max_length: z.number().int().positive().optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
  options: z.array(z.string().min(1)).min(1).optional(),
}).strict();
export const FormSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  default_priority: z.enum(PRIORITIES),
  fields: z.array(Field).min(1),
}).strict();
export type Form = z.infer<typeof FormSchema>;
export type FieldDef = z.infer<typeof Field>;

export function compileForm(doc: unknown): Form {
  const p = FormSchema.safeParse(doc);
  if (!p.success) throw new DeskError('FORMS_INVALID', p.error.issues[0]?.message);
  const f = p.data;
  const keys = new Set<string>();
  for (const fd of f.fields) {
    if (keys.has(fd.key)) throw new DeskError('FORMS_INVALID', `${f.id}: duplicate field ${fd.key}`);
    keys.add(fd.key);
    if ((fd.kind === 'enum') !== (fd.options !== undefined)) throw new DeskError('FORMS_INVALID', `${f.id}.${fd.key}: options`);
    if (fd.max_length !== undefined && fd.kind !== 'text' && fd.kind !== 'long_text') throw new DeskError('FORMS_INVALID', `${f.id}.${fd.key}: max_length`);
    if ((fd.min !== undefined || fd.max !== undefined) && fd.kind !== 'integer') throw new DeskError('FORMS_INVALID', `${f.id}.${fd.key}: min/max`);
    if (fd.min !== undefined && fd.max !== undefined && fd.min > fd.max) throw new DeskError('FORMS_INVALID', `${f.id}.${fd.key}: min > max`);
  }
  return f;
}

export type FieldCode = 'REQUIRED' | 'WRONG_TYPE' | 'TOO_LONG' | 'OUT_OF_RANGE' | 'NOT_IN_ENUM' | 'BAD_FORMAT' | 'UNKNOWN_FIELD';
export interface FieldError { key: string; code: FieldCode }

/** Absent: not an own key, null, or the empty string (PRD 5.1). Shared with routing's notion of "present". */
export function isAbsent(values: Record<string, unknown>, key: string): boolean {
  if (!Object.hasOwn(values, key)) return true;
  const v = values[key];
  return v === null || v === undefined || v === '';
}

export const codePointLength = (s: string) => [...s].length;

function check(fd: FieldDef, v: unknown): FieldCode | null {
  switch (fd.kind) {
    case 'text':
    case 'long_text':
      if (typeof v !== 'string') return 'WRONG_TYPE';
      return fd.max_length !== undefined && codePointLength(v) > fd.max_length ? 'TOO_LONG' : null;
    case 'integer':
      if (typeof v !== 'number' || !Number.isSafeInteger(v)) return 'WRONG_TYPE';
      return (fd.min !== undefined && v < fd.min) || (fd.max !== undefined && v > fd.max) ? 'OUT_OF_RANGE' : null;
    case 'enum':
      if (typeof v !== 'string') return 'WRONG_TYPE';
      return fd.options!.includes(v) ? null : 'NOT_IN_ENUM';
    case 'date':
      if (typeof v !== 'string') return 'WRONG_TYPE';
      return parseDateOrNull(v) === null ? 'BAD_FORMAT' : null;
    case 'boolean':
      return typeof v === 'boolean' ? null : 'WRONG_TYPE';
    case 'url':
      if (typeof v !== 'string') return 'WRONG_TYPE';
      return v.startsWith('https://') ? null : 'BAD_FORMAT';
  }
}

export function validateSubmission(form: Form, values: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  for (const fd of form.fields) {
    if (isAbsent(values, fd.key)) {
      if (fd.required) errors.push({ key: fd.key, code: 'REQUIRED' });
      continue;
    }
    const code = check(fd, values[fd.key]);
    if (code) errors.push({ key: fd.key, code });
  }
  const known = new Set(form.fields.map((f) => f.key));
  for (const k of Object.keys(values).filter((k) => !known.has(k)).sort(cmpCodePoints)) errors.push({ key: k, code: 'UNKNOWN_FIELD' });
  return errors;
}
