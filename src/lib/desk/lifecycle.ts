// The request lifecycle (PRD section 4): the one function that turns an event log into state. Every event gets exactly
// one result code from a closed set, in a fixed precedence, and only an OK event changes anything.
import type { DeskConfig } from './config';
import { PRIORITIES, type Priority, validateSubmission } from './forms';
import { DeskError, assertInt } from './num';
import { parseDeskTime } from './time';

export const STATES = ['submitted', 'needs_info', 'triaged', 'in_progress', 'waiting_on_requester', 'delivered', 'closed', 'declined', 'cancelled'] as const;
export type State = (typeof STATES)[number];
export const TERMINAL: ReadonlySet<State> = new Set(['closed', 'declined', 'cancelled']);
export const ROLES = ['requester', 'staff', 'triager', 'lead', 'manager', 'system'] as const;
export type Role = (typeof ROLES)[number];

/** Closed set, in precedence order (PRD 4.3). A new code needs a DECISIONS row first. */
export const RESULT_CODES = ['UNKNOWN_EVENT', 'OUT_OF_ORDER', 'TERMINAL_STATE', 'INVALID_TRANSITION', 'NOT_PERMITTED', 'MISSING_FIELD', 'OK'] as const;
export type ResultCode = (typeof RESULT_CODES)[number];

export interface Actor { id: string; role: Role; team?: string | null }
export interface DeskEvent { seq: number; name: string; at: string; actor: Actor; payload: Record<string, unknown> }

export interface Request {
  type: string;
  requester: string;
  priority: Priority;
  queue: string | null;
  size: string | null;
  assignee: string | null;
  submitted_at: number;
}
interface Ctx { state: State | null; req: Request | null; actor: Actor; payload: Record<string, unknown>; cfg: DeskConfig }

// Who may send an event (PRD 4.2). "Team" is the team that owns the request's current queue.
type Who = 'anyone' | 'triager' | 'manager' | 'own_requester' | 'team_staff_or_lead' | 'team_lead' | 'assignee';
const teamOf = (c: Ctx) => (c.req?.queue ? (c.cfg.queueTeam.get(c.req.queue) ?? null) : null);
const WHO: Record<Who, (c: Ctx) => boolean> = {
  anyone: () => true,
  triager: (c) => c.actor.role === 'triager',
  manager: (c) => c.actor.role === 'manager',
  own_requester: (c) => c.req !== null && c.actor.id === c.req.requester,
  team_staff_or_lead: (c) => (c.actor.role === 'staff' || c.actor.role === 'lead') && teamOf(c) !== null && c.actor.team === teamOf(c),
  team_lead: (c) => c.actor.role === 'lead' && teamOf(c) !== null && c.actor.team === teamOf(c),
  assignee: (c) => c.req?.assignee != null && c.actor.id === c.req.assignee,
};

const text = (k: string) => (c: Ctx) => typeof c.payload[k] === 'string' && c.payload[k] !== '';
const priority = (c: Ctx) => (PRIORITIES as readonly unknown[]).includes(c.payload.priority);
const size = (c: Ctx) => typeof c.payload.size === 'string' && c.cfg.sizes.has(c.payload.size);
// A queue a request can be placed in: known and owned by a team (intake-triage is not).
const queue = (c: Ctx) => typeof c.payload.queue === 'string' && (c.cfg.queueTeam.get(c.payload.queue) ?? null) !== null;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const none = () => true;

function submitValid(c: Ctx): boolean {
  const { type, values } = c.payload;
  if (typeof type !== 'string' || !isObj(values)) return false;
  const form = c.cfg.forms.get(type);
  return form !== undefined && validateSubmission(form, values).length === 0;
}

// The assignee named on `start` is the person's desk identity at that moment: { id, role, team } (D-032).
function assigneeValid(c: Ctx): boolean {
  const a = c.payload.assignee;
  if (!isObj(a) || typeof a.id !== 'string' || a.id === '') return false;
  if ((a.role !== 'staff' && a.role !== 'lead') || a.team !== teamOf(c)) return false;
  return c.actor.role !== 'staff' || a.id === c.actor.id; // staff may name only themselves
}

type From = readonly (State | null)[];
const NON_TERMINAL: From = STATES.filter((s) => !TERMINAL.has(s));
interface Rule { from: From; to: State | 'same'; who: readonly Who[]; payload: (c: Ctx) => boolean }

/** The transition table (PRD 4.2), as data. */
export const TABLE: Readonly<Record<string, Rule>> = {
  submit: { from: [null], to: 'submitted', who: ['anyone'], payload: submitValid },
  request_info: { from: ['submitted'], to: 'needs_info', who: ['triager', 'manager'], payload: text('question') },
  provide_info: { from: ['needs_info'], to: 'submitted', who: ['own_requester', 'manager'], payload: none },
  accept: { from: ['submitted'], to: 'triaged', who: ['triager', 'manager'], payload: (c) => queue(c) && size(c) && priority(c) },
  decline: { from: ['submitted', 'needs_info'], to: 'declined', who: ['triager', 'manager'], payload: text('reason') },
  start: { from: ['triaged'], to: 'in_progress', who: ['team_staff_or_lead', 'manager'], payload: assigneeValid },
  return_to_queue: { from: ['in_progress'], to: 'triaged', who: ['assignee', 'team_lead', 'manager'], payload: none },
  ask_requester: { from: ['in_progress'], to: 'waiting_on_requester', who: ['assignee', 'team_lead', 'manager'], payload: text('question') },
  requester_reply: { from: ['waiting_on_requester'], to: 'in_progress', who: ['own_requester', 'manager'], payload: none },
  deliver: { from: ['in_progress'], to: 'delivered', who: ['assignee', 'team_lead', 'manager'], payload: none },
  accept_delivery: { from: ['delivered'], to: 'closed', who: ['own_requester', 'manager'], payload: none },
  reopen: { from: ['delivered'], to: 'in_progress', who: ['own_requester', 'manager'], payload: text('reason') },
  cancel: { from: ['submitted', 'needs_info', 'triaged', 'in_progress', 'waiting_on_requester'], to: 'cancelled', who: ['own_requester', 'triager', 'manager'], payload: text('reason') },
  set_priority: { from: NON_TERMINAL, to: 'same', who: ['triager', 'manager'], payload: priority },
  reroute: { from: ['triaged'], to: 'same', who: ['triager', 'manager'], payload: queue },
  resize: { from: ['triaged', 'in_progress', 'waiting_on_requester'], to: 'same', who: ['triager', 'team_lead', 'manager'], payload: size },
};

export interface EventResult { seq: number; code: ResultCode; state_after: State | null }
/** An applied event, with what the clocks need: its time and the state and priority on either side of it. */
export interface Applied {
  seq: number;
  name: string;
  at: number;
  state_before: State | null;
  state_after: State;
  priority_before: Priority | null;
  priority_after: Priority;
}
export interface Replay { results: EventResult[]; state: State | null; request: Request | null; applied: Applied[] }

function codeFor(name: string, at: number, latest: number, c: Ctx): ResultCode {
  const rule = Object.hasOwn(TABLE, name) ? TABLE[name] : undefined;
  if (!rule) return 'UNKNOWN_EVENT';
  if (at < latest) return 'OUT_OF_ORDER';
  if (c.state !== null && TERMINAL.has(c.state)) return 'TERMINAL_STATE';
  if (!rule.from.includes(c.state)) return 'INVALID_TRANSITION';
  if (c.actor.role === 'system' || !rule.who.some((w) => WHO[w](c))) return 'NOT_PERMITTED';
  if (!rule.payload(c)) return 'MISSING_FIELD';
  return 'OK';
}

function apply(name: string, at: number, c: Ctx): { state: State; req: Request } {
  const p = c.payload;
  if (name === 'submit') {
    const type = p.type as string;
    const req: Request = { type, requester: c.actor.id, priority: c.cfg.forms.get(type)!.default_priority, queue: null, size: null, assignee: null, submitted_at: at };
    return { state: 'submitted', req };
  }
  const req = { ...c.req! };
  if (name === 'accept') Object.assign(req, { queue: p.queue, size: p.size, priority: p.priority });
  if (name === 'set_priority') req.priority = p.priority as Priority;
  if (name === 'reroute') req.queue = p.queue as string;
  if (name === 'resize') req.size = p.size as string;
  if (name === 'start') req.assignee = (p.assignee as { id: string }).id;
  if (name === 'return_to_queue') req.assignee = null;
  const to = TABLE[name]!.to;
  return { state: to === 'same' ? c.state! : to, req };
}

/**
 * Replay a request's log in `seq` order. Every event with `at` ≤ now is evaluated; an event after `now` is an error,
 * NOW_BEFORE_EVENT. A malformed log (duplicate seq, bad time, bad actor) is LOG_INVALID: the store never writes one.
 */
export function replay(cfg: DeskConfig, events: readonly DeskEvent[], now: number): Replay {
  assertInt(now, 'now');
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  ordered.forEach((e, i) => {
    assertInt(e.seq, 'seq');
    if (i > 0 && e.seq === ordered[i - 1]!.seq) throw new DeskError('LOG_INVALID', `duplicate seq ${e.seq}`);
    if (!e.actor || typeof e.actor.id !== 'string' || !(ROLES as readonly string[]).includes(e.actor.role)) throw new DeskError('LOG_INVALID', `seq ${e.seq}: actor`);
    if (!isObj(e.payload)) throw new DeskError('LOG_INVALID', `seq ${e.seq}: payload`);
  });
  let state: State | null = null;
  let req: Request | null = null;
  let latest = Number.MIN_SAFE_INTEGER;
  const results: EventResult[] = [];
  const applied: Applied[] = [];
  for (const e of ordered) {
    let at: number;
    try {
      at = parseDeskTime(e.at);
    } catch {
      throw new DeskError('LOG_INVALID', `seq ${e.seq}: at ${String(e.at)}`);
    }
    if (at > now) throw new DeskError('NOW_BEFORE_EVENT', `seq ${e.seq}`);
    const ctx: Ctx = { state, req, actor: e.actor, payload: e.payload, cfg };
    const code = codeFor(e.name, at, latest, ctx);
    latest = Math.max(latest, at); // whatever the code: a rejected event still sets the line (PRD 4.3, WE-18)
    if (code === 'OK') {
      const next = apply(e.name, at, ctx);
      applied.push({ seq: e.seq, name: e.name, at, state_before: state, state_after: next.state, priority_before: req?.priority ?? null, priority_after: next.req.priority });
      state = next.state;
      req = next.req;
    }
    results.push({ seq: e.seq, code, state_after: state });
  }
  return { results, state, request: req, applied };
}
