// Routing rules as data (PRD section 6): load-time validation and first-match routing.
import { z } from 'zod';
import type { Form } from './forms';
import { isAbsent } from './forms';
import { DeskError } from './num';

const Scalar = z.union([z.string(), z.number().int(), z.boolean()]);
const Condition = z.object({
  left: z.string().regex(/^(type|field\.[A-Za-z0-9_]+)$/),
  op: z.enum(['eq', 'in', 'gte', 'lte', 'exists']),
  right: z.union([Scalar, z.array(Scalar).min(1)]).optional(),
}).strict();
const Rule = z.object({
  id: z.string().min(1),
  when: z.array(Condition),
  queue: z.string().min(1),
  suggested_size: z.string().min(1).optional(),
}).strict();
export const RoutingSchema = z.object({
  illustrative: z.string().optional(),
  default_queue: z.string().min(1),
  rules: z.array(Rule),
}).strict();
export type Routing = z.infer<typeof RoutingSchema>;
type Cond = z.infer<typeof Condition>;

export interface RouteResult {
  queue: string;
  matched_rule: string | null;
  suggested_size: string | null;
  evaluated: string[];
}

const bad = (why: string): never => {
  throw new DeskError('RULES_INVALID', why);
};

export function compileRouting(doc: unknown, forms: ReadonlyMap<string, Form>, queues: ReadonlySet<string>, sizes: ReadonlySet<string>): Routing {
  const p = RoutingSchema.safeParse(doc);
  if (!p.success) bad(p.error.issues[0]?.message ?? 'schema');
  const r = p.data!;
  if (!queues.has(r.default_queue)) bad(`unknown default queue ${r.default_queue}`);
  const ids = new Set<string>();
  for (const rule of r.rules) {
    if (ids.has(rule.id)) bad(`duplicate rule ${rule.id}`);
    ids.add(rule.id);
    if (!queues.has(rule.queue)) bad(`${rule.id}: unknown queue ${rule.queue}`);
    if (rule.suggested_size !== undefined && !sizes.has(rule.suggested_size)) bad(`${rule.id}: unknown size`);
    // The types this rule could match: narrowed by every condition on `type`.
    let types = [...forms.keys()];
    for (const c of rule.when) {
      if (c.op === 'exists' ? c.right !== undefined : c.right === undefined) bad(`${rule.id}: ${c.op} right side`);
      if (c.op === 'in' ? !Array.isArray(c.right) : Array.isArray(c.right)) bad(`${rule.id}: ${c.op} right side`);
      if ((c.op === 'gte' || c.op === 'lte') && !Number.isSafeInteger(c.right)) bad(`${rule.id}: ${c.op} needs an integer`);
      if (c.left !== 'type') continue;
      if (c.op !== 'eq' && c.op !== 'in') bad(`${rule.id}: type ${c.op}`);
      const named = (Array.isArray(c.right) ? c.right : [c.right]) as unknown[];
      for (const t of named) if (typeof t !== 'string' || !forms.has(t)) bad(`${rule.id}: unknown form type ${String(t)}`);
      types = types.filter((t) => named.includes(t));
    }
    for (const c of rule.when) {
      if (c.left === 'type') continue;
      const key = c.left.slice('field.'.length);
      const defs = types.flatMap((t) => forms.get(t)!.fields.filter((f) => f.key === key));
      if (defs.length === 0) bad(`${rule.id}: no matchable type defines ${key}`);
      if ((c.op === 'gte' || c.op === 'lte') && defs.some((f) => f.kind !== 'integer')) bad(`${rule.id}: ${c.op} on non-integer ${key}`);
    }
  }
  return r;
}

function holds(c: Cond, type: string, values: Record<string, unknown>): boolean {
  let v: unknown;
  if (c.left === 'type') v = type;
  else {
    const key = c.left.slice('field.'.length);
    if (isAbsent(values, key)) return false;
    v = values[key];
  }
  switch (c.op) {
    case 'exists':
      return true;
    case 'eq':
      return v === c.right;
    case 'in':
      return (c.right as unknown[]).includes(v);
    case 'gte':
      return Number.isSafeInteger(v) && (v as number) >= (c.right as number);
    case 'lte':
      return Number.isSafeInteger(v) && (v as number) <= (c.right as number);
  }
}

export function route(routing: Routing, type: string, values: Record<string, unknown>): RouteResult {
  const evaluated: string[] = [];
  for (const rule of routing.rules) {
    evaluated.push(rule.id);
    if (rule.when.every((c) => holds(c, type, values))) {
      return { queue: rule.queue, matched_rule: rule.id, suggested_size: rule.suggested_size ?? null, evaluated };
    }
  }
  return { queue: routing.default_queue, matched_rule: null, suggested_size: null, evaluated };
}
