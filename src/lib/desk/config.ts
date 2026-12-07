// The desk configuration, validated and compiled once. Every rule an engine applies comes from here (design rule 4).
// The caller reads the documents (from config/desk/ now, from versioned rows in Phase 2) and passes them in.
import { z } from 'zod';
import { type Calendar, compileCalendar } from './calendar';
import { type Form, PRIORITIES, type Priority, compileForm } from './forms';
import { DeskError, cmpCodePoints } from './num';
import { type Routing, compileRouting } from './routing';

const Illustrative = { illustrative: z.string().optional() };
const PolicySchema = z.object({
  ...Illustrative,
  at_risk_bps: z.number().int().min(0).max(10000),
  rows: z.array(z.object({
    type: z.string().min(1),
    priority: z.enum(PRIORITIES),
    first_response_min: z.number().int().nonnegative(),
    resolution_min: z.number().int().nonnegative(),
  }).strict()),
}).strict();
const SizesSchema = z.object({ ...Illustrative, sizes: z.record(z.string().min(1), z.number().int().positive()) }).strict();
const CapacitySchema = z.object({
  ...Illustrative,
  horizon_days: z.number().int().positive().max(366),
  bands: z.array(z.object({ band: z.string().min(1), max_bps: z.number().int().nonnegative().nullable() }).strict()).min(1),
}).strict();
const AgingSchema = z.object({
  ...Illustrative,
  buckets: z.array(z.object({ label: z.string().min(1), max_min: z.number().int().nonnegative().nullable() }).strict()).min(1),
}).strict();
const QueuesSchema = z.object({
  ...Illustrative,
  queues: z.array(z.object({ id: z.string().min(1), team: z.string().min(1).nullable() }).strict()).min(1),
}).strict();
const KeywordsSchema = z.object({
  ...Illustrative,
  types: z.array(z.object({ type: z.string().min(1), keywords: z.array(z.string().trim().min(1)).min(1) }).strict()),
}).strict();
const AssistSchema = z.object({
  ...Illustrative,
  fake_brief_template: z.string().includes('{text}'),
  fallback_brief_template: z.string().includes('{text}'),
}).strict();

export interface ConfigDocs {
  calendar: unknown;
  forms: unknown[];
  routing: unknown;
  sla_policy: unknown;
  sizes: unknown;
  capacity: unknown;
  aging: unknown;
  queues: unknown;
  assist_keywords: unknown;
  assist: unknown;
}

export interface Targets { first_response_min: number; resolution_min: number }
/** An ordered list of [upper bound or null, label]; the first whose bound is null or ≥ the value wins. */
export type Bands = readonly { label: string; max: number | null }[];

export interface DeskConfig {
  calendar: Calendar;
  forms: ReadonlyMap<string, Form>; // keyed by id, inserted in code-point order of id
  routing: Routing;
  policy: { at_risk_bps: number; rows: ReadonlyMap<string, Targets> }; // key `${type}|${priority}`
  sizes: ReadonlyMap<string, number>;
  capacity: { horizon_days: number; bands: Bands };
  aging: Bands;
  queueTeam: ReadonlyMap<string, string | null>;
  keywords: readonly { type: string; keywords: readonly string[] }[];
  assist: { fake_brief_template: string; fallback_brief_template: string };
}

function parse<T>(schema: z.ZodType<T>, doc: unknown, code: string): T {
  const p = schema.safeParse(doc);
  if (!p.success) throw new DeskError(code, `${p.error.issues[0]?.path.join('.')}: ${p.error.issues[0]?.message}`);
  return p.data;
}

function bands(list: readonly { label: string; max: number | null }[], code: string): Bands {
  list.forEach((b, i) => {
    const last = i === list.length - 1;
    if ((b.max === null) !== last) throw new DeskError(code, 'only the last band is unbounded, and it must be');
    if (i > 0 && b.max !== null && b.max <= list[i - 1]!.max!) throw new DeskError(code, 'bounds must increase');
  });
  return list;
}

export function bandFor(list: Bands, value: number): string {
  return list.find((b) => b.max === null || value <= b.max)!.label;
}

export function loadConfig(docs: ConfigDocs): DeskConfig {
  const calendar = compileCalendar(docs.calendar);
  const formList = docs.forms.map(compileForm).sort((a, b) => cmpCodePoints(a.id, b.id));
  const forms = new Map<string, Form>();
  for (const f of formList) {
    if (forms.has(f.id)) throw new DeskError('FORMS_INVALID', `duplicate form ${f.id}`);
    forms.set(f.id, f);
  }

  const q = parse(QueuesSchema, docs.queues, 'CONFIG_INVALID');
  const queueTeam = new Map<string, string | null>();
  for (const { id, team } of q.queues) {
    if (queueTeam.has(id)) throw new DeskError('CONFIG_INVALID', `duplicate queue ${id}`);
    queueTeam.set(id, team);
  }

  const s = parse(SizesSchema, docs.sizes, 'CONFIG_INVALID');
  const sizes = new Map(Object.entries(s.sizes).sort(([a], [b]) => cmpCodePoints(a, b)));

  const routing = compileRouting(docs.routing, forms, new Set(queueTeam.keys()), new Set(sizes.keys()));

  const pol = parse(PolicySchema, docs.sla_policy, 'POLICY_INVALID');
  const rows = new Map<string, Targets>();
  for (const r of pol.rows) {
    if (r.type !== '*' && !forms.has(r.type)) throw new DeskError('POLICY_INVALID', `unknown type ${r.type}`);
    const key = `${r.type}|${r.priority}`;
    if (rows.has(key)) throw new DeskError('POLICY_INVALID', `duplicate row ${key}`);
    rows.set(key, { first_response_min: r.first_response_min, resolution_min: r.resolution_min });
  }
  for (const p of PRIORITIES) if (!rows.has(`*|${p}`)) throw new DeskError('POLICY_INVALID', `no * row for ${p}`);

  const cap = parse(CapacitySchema, docs.capacity, 'CONFIG_INVALID');
  const ag = parse(AgingSchema, docs.aging, 'CONFIG_INVALID');
  const kw = parse(KeywordsSchema, docs.assist_keywords, 'CONFIG_INVALID');
  for (const k of kw.types) if (!forms.has(k.type)) throw new DeskError('CONFIG_INVALID', `keywords for unknown type ${k.type}`);
  const assist = parse(AssistSchema, docs.assist, 'CONFIG_INVALID');

  return {
    calendar,
    forms,
    routing,
    policy: { at_risk_bps: pol.at_risk_bps, rows },
    sizes,
    capacity: { horizon_days: cap.horizon_days, bands: bands(cap.bands.map((b) => ({ label: b.band, max: b.max_bps })), 'CONFIG_INVALID') },
    aging: bands(ag.buckets.map((b) => ({ label: b.label, max: b.max_min })), 'CONFIG_INVALID'),
    queueTeam,
    keywords: kw.types,
    assist: { fake_brief_template: assist.fake_brief_template, fallback_brief_template: assist.fallback_brief_template },
  };
}

export function targetsFor(cfg: DeskConfig, type: string, priority: Priority): Targets {
  return cfg.policy.rows.get(`${type}|${priority}`) ?? cfg.policy.rows.get(`*|${priority}`)!;
}
