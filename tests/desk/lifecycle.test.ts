// Every cell of PRD 4.2: each event, from each state (and from no state), by each kind of actor. The expected code is
// computed from a second transcription of the PRD table written here, not from the engine's TABLE.
import { describe, expect, it } from 'vitest';
import { type DeskEvent, replay } from '../../src/lib/desk/lifecycle';
import { parseDeskTime } from '../../src/lib/desk/time';
import { cfg } from './helpers';

const REQ = { id: 'u-req', role: 'requester' } as const;
const STAFF = { id: 'u-staff', role: 'staff', team: 'campaign-ops' } as const;
const ACTORS = {
  own_requester: REQ,
  other_requester: { id: 'u-other', role: 'requester' },
  assignee_staff: STAFF,
  team_staff: { id: 'u-staff-b', role: 'staff', team: 'campaign-ops' },
  other_staff: { id: 'u-staff-w', role: 'staff', team: 'web' },
  team_lead: { id: 'u-lead', role: 'lead', team: 'campaign-ops' },
  other_lead: { id: 'u-lead-w', role: 'lead', team: 'web' },
  triager: { id: 'u-tri', role: 'triager' },
  manager: { id: 'u-mgr', role: 'manager' },
  system: { id: 'u-sys', role: 'system' },
} as const;
type ActorKey = keyof typeof ACTORS;

// PRD 4.2, transcribed: from-states and who may send it.
const T: Record<string, [string[] | 'nonterminal', ActorKey[]]> = {
  submit: [['none'], ['own_requester', 'other_requester', 'assignee_staff', 'team_staff', 'other_staff', 'team_lead', 'other_lead', 'triager', 'manager']],
  request_info: [['submitted'], ['triager', 'manager']],
  provide_info: [['needs_info'], ['own_requester', 'manager']],
  accept: [['submitted'], ['triager', 'manager']],
  decline: [['submitted', 'needs_info'], ['triager', 'manager']],
  start: [['triaged'], ['assignee_staff', 'team_staff', 'team_lead', 'manager']],
  return_to_queue: [['in_progress'], ['assignee_staff', 'team_lead', 'manager']],
  ask_requester: [['in_progress'], ['assignee_staff', 'team_lead', 'manager']],
  requester_reply: [['waiting_on_requester'], ['own_requester', 'manager']],
  deliver: [['in_progress'], ['assignee_staff', 'team_lead', 'manager']],
  accept_delivery: [['delivered'], ['own_requester', 'manager']],
  reopen: [['delivered'], ['own_requester', 'manager']],
  cancel: [['submitted', 'needs_info', 'triaged', 'in_progress', 'waiting_on_requester'], ['own_requester', 'triager', 'manager']],
  set_priority: ['nonterminal', ['triager', 'manager']],
  reroute: [['triaged'], ['triager', 'manager']],
  resize: [['triaged', 'in_progress', 'waiting_on_requester'], ['triager', 'team_lead', 'manager']],
};
const TERMINALS = ['closed', 'declined', 'cancelled'];

const values = { title: 'Spring launch email', audience_size: 120000, send_date: '2027-01-20', region: 'amer', brief: 'Announce the spring range.' };
const e = (name: string, actor: object, payload: Record<string, unknown> = {}) => ({ name, actor, payload });
const SUBMIT = e('submit', REQ, { type: 'email_campaign', values });
const ACCEPT = e('accept', ACTORS.triager, { queue: 'campaign-ops', size: 'M', priority: 'normal' });
const START = e('start', STAFF, { assignee: STAFF });
const PREFIX: Record<string, object[]> = {
  none: [],
  submitted: [SUBMIT],
  needs_info: [SUBMIT, e('request_info', ACTORS.triager, { question: 'q' })],
  triaged: [SUBMIT, ACCEPT],
  in_progress: [SUBMIT, ACCEPT, START],
  waiting_on_requester: [SUBMIT, ACCEPT, START, e('ask_requester', STAFF, { question: 'q' })],
  delivered: [SUBMIT, ACCEPT, START, e('deliver', STAFF)],
  closed: [SUBMIT, ACCEPT, START, e('deliver', STAFF), e('accept_delivery', REQ)],
  declined: [SUBMIT, e('decline', ACTORS.triager, { reason: 'r' })],
  cancelled: [SUBMIT, e('cancel', REQ, { reason: 'r' })],
};

function payloadFor(name: string, actor: (typeof ACTORS)[ActorKey]): Record<string, unknown> {
  switch (name) {
    case 'submit': return { type: 'email_campaign', values };
    case 'request_info': case 'ask_requester': return { question: 'q' };
    case 'decline': case 'cancel': case 'reopen': return { reason: 'r' };
    case 'accept': return { queue: 'campaign-ops', size: 'M', priority: 'high' };
    case 'start': return { assignee: actor.role === 'staff' ? actor : STAFF };
    case 'set_priority': return { priority: 'urgent' };
    case 'reroute': return { queue: 'web' };
    case 'resize': return { size: 'L' };
    default: return {};
  }
}

function expected(name: string, state: string, actor: ActorKey): string {
  const [from, who] = T[name]!;
  if (TERMINALS.includes(state)) return 'TERMINAL_STATE';
  const ok = from === 'nonterminal' ? state !== 'none' : from.includes(state);
  if (!ok) return 'INVALID_TRANSITION';
  return who.includes(actor) ? 'OK' : 'NOT_PERMITTED';
}

function run(prefix: object[], last: object) {
  const t0 = parseDeskTime('2027-01-04T09:00');
  const events = [...prefix, last].map((x, i) => ({ seq: i + 1, at: `2027-01-04T${String(9 + i).padStart(2, '0')}:00`, ...x })) as DeskEvent[];
  const r = replay(cfg, events, t0 + 1440);
  prefix.forEach((_, i) => expect(r.results[i]!.code).toBe('OK'));
  return r.results[r.results.length - 1]!.code;
}

describe('every cell of the event table', () => {
  let cells = 0;
  for (const name of Object.keys(T)) {
    for (const state of Object.keys(PREFIX)) {
      it(`${name} from ${state}`, () => {
        for (const key of Object.keys(ACTORS) as ActorKey[]) {
          const actor = ACTORS[key];
          expect(run(PREFIX[state]!, e(name, actor, payloadFor(name, actor))), `${name} from ${state} by ${key}`).toBe(expected(name, state, key));
          cells++;
        }
      });
    }
  }
  it('covered 16 events × 10 states × 10 actors', () => expect(cells).toBe(1600));
});

describe('payload rules', () => {
  const at = (prefix: object[], last: object) => run(prefix, last);
  it('missing or invalid payloads are MISSING_FIELD', () => {
    expect(at([], e('submit', REQ, { type: 'fax_blast', values }))).toBe('MISSING_FIELD');
    expect(at([], e('submit', REQ, { type: 'email_campaign', values: { ...values, region: 'latam' } }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.submitted!, e('accept', ACTORS.triager, { queue: 'intake-triage', size: 'M', priority: 'normal' }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.submitted!, e('accept', ACTORS.triager, { queue: 'campaign-ops', size: 'XXL', priority: 'normal' }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.submitted!, e('request_info', ACTORS.triager, { question: '' }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.triaged!, e('reroute', ACTORS.triager, { queue: 'intake-triage' }))).toBe('MISSING_FIELD');
  });
  it('a failed submit leaves no state, so a corrected submit can follow', () => {
    const evs = [e('submit', REQ, { type: 'fax_blast', values }), SUBMIT].map((x, i) => ({ seq: i + 1, at: '2027-01-04T09:00', ...x })) as DeskEvent[];
    expect(replay(cfg, evs, parseDeskTime('2027-01-04T09:00')).results.map((r) => r.code)).toEqual(['MISSING_FIELD', 'OK']);
  });
  it('start: staff name only themselves; the assignee must be staff or lead of the team', () => {
    expect(at(PREFIX.triaged!, e('start', ACTORS.team_staff, { assignee: STAFF }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.triaged!, e('start', ACTORS.team_lead, { assignee: ACTORS.other_staff }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.triaged!, e('start', ACTORS.manager, { assignee: ACTORS.triager }))).toBe('MISSING_FIELD');
    expect(at(PREFIX.triaged!, e('start', ACTORS.team_lead, { assignee: ACTORS.team_lead }))).toBe('OK');
  });
  it('return_to_queue clears the assignee; reopen keeps it', () => {
    expect(at([...PREFIX.in_progress!, e('return_to_queue', STAFF)], e('deliver', STAFF))).toBe('INVALID_TRANSITION');
    expect(at([...PREFIX.in_progress!, e('return_to_queue', STAFF), START], e('deliver', STAFF))).toBe('OK');
    expect(at([...PREFIX.delivered!, e('reopen', REQ, { reason: 'r' })], e('deliver', STAFF))).toBe('OK');
  });
  it('an unknown event name is UNKNOWN_EVENT even on a terminal request', () => {
    expect(at(PREFIX.cancelled!, e('escalate', ACTORS.manager))).toBe('UNKNOWN_EVENT');
    expect(at([], e('toString', ACTORS.manager))).toBe('UNKNOWN_EVENT');
  });
  it('an event after now is NOW_BEFORE_EVENT; a duplicate seq is LOG_INVALID', () => {
    const ev = { seq: 1, at: '2027-01-04T10:00', ...SUBMIT } as DeskEvent;
    expect(() => replay(cfg, [ev], parseDeskTime('2027-01-04T09:59'))).toThrow(/NOW_BEFORE_EVENT/);
    expect(() => replay(cfg, [ev, ev], parseDeskTime('2027-01-04T10:00'))).toThrow(/LOG_INVALID/);
  });
  it('replays in seq order whatever the array order', () => {
    const evs = [{ seq: 2, at: '2027-01-04T10:00', ...ACCEPT }, { seq: 1, at: '2027-01-04T09:00', ...SUBMIT }] as DeskEvent[];
    expect(replay(cfg, evs, parseDeskTime('2027-01-04T10:00')).state).toBe('triaged');
  });
});
