import { beforeEach, describe, expect, it } from 'vitest';
import { currentVersions, writeConfig } from '@/app/desk/config-store';
import { fromDeskTime } from '@/app/desk/edge';
import { append, listRequests, requestView, submit } from '@/app/desk/store';
import type { OrgCtx } from '@/core/authz/guards';
import { dbSystem as db } from '@/core/db/system'; // fixtures run as the owner role (RLS enforce leg)
import { Refused } from '@/core/errors';
import type { Role as TemplateRole } from '@/generated/prisma/enums';
import { canonical } from '@/lib/desk/canonical';
import { loadConfig } from '@/lib/desk/config';
import type { DeskEvent } from '@/lib/desk/lifecycle';
import { diff, type GoldenCase, readConfigDocs, readGolden, run } from '../../scripts/desk/cases';
import { resetAuthTables } from '../helpers/auth';
import { makeOrg } from '../helpers/org';

// PHASE-2-PLAN 2.5a and 2.9: the store against a real Postgres. Golden cases are cast through append() and read back
// through requestView(); the output must equal desk:eval's for the same case, byte for byte once user ids are mapped
// back to the fixture's names.

beforeEach(resetAuthTables);

const docs = readConfigDocs();
const cal = loadConfig(docs).calendar;
const at = (deskTime: string) => fromDeskTime(cal, deskTime);
const TEMPLATE_ROLE: Record<string, TemplateRole> = { requester: 'member', staff: 'scorekeeper', triager: 'scorekeeper', lead: 'scorekeeper', manager: 'admin' };

type Org = { id: string; slug: string };
const ctxFor = async (org: Org, userId: string): Promise<OrgCtx> => {
  const m = await db.membership.findUniqueOrThrow({ where: { orgId_userId: { orgId: org.id, userId } } });
  return { userId, orgId: org.id, slug: org.slug, role: m.role, session: {} as OrgCtx['session'] };
};

/** A member whose template role and desk profile give them this desk identity. */
async function person(org: Org, name: string, role: string, team: string | null = null) {
  const u = await db.user.upsert({ where: { email: `${name}@example.test` }, create: { email: `${name}@example.test` }, update: {} });
  await db.membership.upsert({ where: { orgId_userId: { orgId: org.id, userId: u.id } }, create: { orgId: org.id, userId: u.id, role: TEMPLATE_ROLE[role]! }, update: { role: TEMPLATE_ROLE[role]! } });
  const p = { role, team };
  await db.deskProfile.upsert({ where: { orgId_userId: { orgId: org.id, userId: u.id } }, create: { orgId: org.id, userId: u.id, ...p }, update: p });
  return u.id;
}

/** Casts a golden log through submit()/append(), each event at its own desk time. Returns fixture id → user id. */
async function cast(org: Org, events: readonly DeskEvent[]) {
  const ids = new Map<string, string>();
  const idOf = async (a: { id: string; role: string; team?: string | null }) => {
    const id = await person(org, `${a.id}-${org.slug}`, a.role, a.team ?? null);
    ids.set(a.id, id);
    return id;
  };
  let requestId = '';
  const results = [];
  for (const e of [...events].sort((x, y) => x.seq - y.seq)) {
    const ctx = await ctxFor(org, await idOf(e.actor));
    const { assignee, ...payload } = e.payload as { assignee?: { id: string; role: string; team?: string | null } };
    const assigneeId = assignee ? await idOf(assignee) : undefined;
    if (e.name === 'submit') results.push(await submit(ctx, payload as { type: unknown; values: unknown }, { now: at(e.at) }));
    else results.push(await append(ctx, requestId, { name: e.name, payload, assignee: assigneeId }, { now: at(e.at) }));
    requestId = results[0]!.requestId;
  }
  return { requestId, ids, results };
}

/** The store's output for a case, with user ids replaced by the fixture's names. */
function named(value: unknown, ids: Map<string, string>): unknown {
  let s = canonical(value);
  for (const [name, id] of ids) s = s.replaceAll(`"${id}"`, `"${name}"`);
  return JSON.parse(s);
}

const pick = (c: GoldenCase, view: Awaited<ReturnType<typeof requestView>>) => (c.fn === 'replay' ? view.replay : c.fn === 'clocks' ? view.clocks : view.age);
const golden = readGolden().flatMap((f) => f.cases).filter((c) => ['replay', 'clocks', 'aging'].includes(c.fn));
const ordered = (c: GoldenCase) => (c.input.events as DeskEvent[]).every((e, i, a) => i === 0 || e.at >= a[i - 1]!.at);

describe('golden cases through the store (2.9)', () => {
  it('covers every replay, clocks and aging case; only WE-18 has a log out of time order', () => {
    expect(golden).toHaveLength(42);
    expect(golden.filter((c) => !ordered(c)).map((c) => c.id)).toEqual(['WE-18', 'WE-18']);
  });

  it.each(golden.filter(ordered).map((c) => [`${c.id}${c.note ? ` (${c.note})` : ''}`, c] as const))('%s', async (_, c) => {
    const org = await makeOrg('golden');
    const { requestId, ids, results } = await cast(org, c.input.events);
    const owner = await person(org, 'reader', 'manager');
    const view = await requestView(await ctxFor(org, owner), requestId, { now: at(c.input.now) });
    const engine = run(docs, c);
    expect(canonical(named(pick(c, view), ids))).toBe(canonical(engine));
    expect(diff(c.expect, named(pick(c, view), ids))).toEqual([]);
    // the code stored at append time is the code a full replay gives on read
    expect(results.map((r) => r.code)).toEqual(view.replay.results.map((r) => r.code));
  });

  it('WE-18: append refuses the out-of-order event; the same log written directly reads back as desk:eval', async () => {
    const c = golden.find((g) => g.id === 'WE-18' && g.fn === 'replay')!;
    const events = c.input.events as DeskEvent[];
    const org = await makeOrg('we18');
    await expect(cast(org, events)).rejects.toBeInstanceOf(Refused); // seq 3 at 10:30 after seq 2 at 11:00

    // A damaged log (as if written before the store's check) still replays: the engine reports OUT_OF_ORDER.
    const org2 = await makeOrg('we18b');
    const ids = new Map<string, string>();
    for (const e of events) ids.set(e.actor.id, await person(org2, `${e.actor.id}-raw`, e.actor.role, e.actor.team ?? null));
    const reqr = ids.get(events[0]!.actor.id)!;
    const r = await db.request.create({ data: { orgId: org2.id, requesterId: reqr, submittedAt: at(events[0]!.at), configVersions: await currentVersions(db, org2.id) } });
    const engine = run(docs, c) as { results: { code: string }[] };
    for (const [i, e] of events.entries()) {
      const p = e.payload as { assignee?: { id: string } };
      const payload = p.assignee ? { ...p, assignee: { ...p.assignee, id: ids.get(p.assignee.id) ?? p.assignee.id } } : p;
      await db.requestEvent.create({
        data: { orgId: org2.id, requestId: r.id, seq: e.seq, name: e.name, at: e.at, actorId: ids.get(e.actor.id)!, actorRole: e.actor.role, actorTeam: e.actor.team ?? null, payload, code: engine.results[i]!.code },
      });
    }
    const view = await requestView(await ctxFor(org2, await person(org2, 'reader', 'manager')), r.id, { now: at(c.input.now) });
    expect(canonical(named(view.replay, ids))).toBe(canonical(engine));
    expect(view.replay.results.map((x) => x.code)).toContain('OUT_OF_ORDER');
  });
});

const EMAIL = { type: 'email_campaign', values: { title: 'Spring launch email', audience_size: 120000, send_date: '2027-01-20', region: 'amer', brief: 'Announce the spring range.' } };

describe('the event log is append-only (2.2, 2.9)', () => {
  it('refuses UPDATE and DELETE of an event or a config version while the org exists; an org delete cascades', async () => {
    const org = await makeOrg();
    const req = await person(org, 'req', 'requester');
    const { requestId } = await submit(await ctxFor(org, req), EMAIL, { now: at('2027-01-04T10:00') });
    await expect(db.requestEvent.updateMany({ where: { requestId }, data: { code: 'NOT_PERMITTED' } })).rejects.toThrow(/RequestEvent is append-only/);
    await expect(db.requestEvent.deleteMany({ where: { requestId } })).rejects.toThrow(/RequestEvent is append-only/);
    await expect(db.request.delete({ where: { id: requestId } })).rejects.toThrow(/RequestEvent is append-only/);
    await expect(db.deskConfigVersion.updateMany({ where: { orgId: org.id }, data: { version: 99 } })).rejects.toThrow(/DeskConfigVersion is append-only/);
    await expect(db.deskConfigVersion.deleteMany({ where: { orgId: org.id } })).rejects.toThrow(/DeskConfigVersion is append-only/);
    await expect(db.requestEvent.create({ data: { orgId: org.id, requestId, seq: 2, name: 'x', at: '2027-01-04T10:00', actorId: req, actorRole: 'requester', payload: {}, code: 'MAYBE' } })).rejects.toThrow(/code_check/);

    await db.org.delete({ where: { id: org.id } });
    expect(await db.requestEvent.count()).toBe(0);
    expect(await db.deskConfigVersion.count()).toBe(0);
  });
});

describe('who may read and write a request (PRD 12)', () => {
  it('another requester, and another org, get notFound for both reading and appending; the desk sees it', async () => {
    const org = await makeOrg();
    const other = await makeOrg('other');
    const ada = await person(org, 'ada', 'requester');
    const bea = await person(org, 'bea', 'requester');
    const tri = await person(org, 'tri', 'triager');
    const eve = await person(other, 'eve', 'manager');
    const { requestId } = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    const notFound = { kind: 'notFound' };
    const now = { now: at('2027-01-04T11:00') };

    await expect(requestView(await ctxFor(org, bea), requestId, now)).rejects.toMatchObject(notFound);
    await expect(append(await ctxFor(org, bea), requestId, { name: 'cancel', payload: { reason: 'x' } }, now)).rejects.toMatchObject(notFound);
    await expect(requestView(await ctxFor(other, eve), requestId, now)).rejects.toMatchObject(notFound);
    await expect(append(await ctxFor(other, eve), requestId, { name: 'cancel', payload: { reason: 'x' } }, now)).rejects.toMatchObject(notFound);
    expect(await db.requestEvent.count({ where: { requestId } })).toBe(1);

    expect((await requestView(await ctxFor(org, ada), requestId, now)).replay.state).toBe('submitted');
    expect((await requestView(await ctxFor(org, tri), requestId, now)).replay.state).toBe('submitted');
  });

  it('a desk profile above the template role grants nothing: the event is recorded as NOT_PERMITTED', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const sneak = await person(org, 'sneak', 'triager');
    await db.membership.update({ where: { orgId_userId: { orgId: org.id, userId: sneak } }, data: { role: 'member' } }); // floor below results.write
    const { requestId } = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    // a requester who is not the request's requester cannot even see it
    await expect(append(await ctxFor(org, sneak), requestId, { name: 'accept', payload: { queue: 'campaign-ops', size: 'M', priority: 'normal' } }, { now: at('2027-01-04T10:30') })).rejects.toMatchObject({ kind: 'notFound' });
    // the requester themself sending accept: recorded, NOT_PERMITTED, and no audit row for it
    const r = await append(await ctxFor(org, ada), requestId, { name: 'accept', payload: { queue: 'campaign-ops', size: 'M', priority: 'normal' } }, { now: at('2027-01-04T10:30') });
    expect(r).toMatchObject({ seq: 2, code: 'NOT_PERMITTED' });
    expect(await db.auditEvent.count({ where: { orgId: org.id, action: { startsWith: 'desk.' } } })).toBe(1); // the submit only
  });

  it('records an OK accept with the configuration versions current at that moment', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const tri = await person(org, 'tri', 'triager');
    const { requestId } = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    expect(await append(await ctxFor(org, tri), requestId, { name: 'accept', payload: { queue: 'campaign-ops', size: 'M', priority: 'normal' } }, { now: at('2027-01-04T10:30') })).toMatchObject({ code: 'OK' });
    const row = await db.request.findUniqueOrThrow({ where: { id: requestId } });
    expect(row.acceptVersions).toEqual(row.configVersions);
  });
});

describe('pinned replay (2.5a, D-038)', () => {
  it('a newer calendar leaves an old verdict, elapsed and due time byte-identical; a request after it reads the new one', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const tri = await person(org, 'tri', 'triager');
    const mgr = await person(org, 'mgr', 'manager');
    // WE-07's shape: submit Mon 10:00, accept Mon 13:30. First response is met with 210 of 240 minutes elapsed.
    const old = (await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') })).requestId;
    await append(await ctxFor(org, tri), old, { name: 'accept', payload: { queue: 'campaign-ops', size: 'M', priority: 'normal' } }, { now: at('2027-01-04T13:30') });
    const read = async (id: string) => (await requestView(await ctxFor(org, mgr), id, { now: at('2027-01-04T16:00') })).clocks;
    const before = await read(old);
    expect(before.first_response).toMatchObject({ status: 'met', elapsed_min: 210 });

    // Calendar v2 closes Monday 2027-01-04: re-judged under it, no Monday minute would count.
    const v2 = { ...(docs.calendar as Record<string, unknown>), closed_dates: ['2027-01-04', '2027-01-18'] };
    expect(await writeConfig(await ctxFor(org, mgr), 'calendar', v2)).toEqual({ kind: 'calendar', from: 1, to: 2 });
    expect(canonical(await read(old))).toBe(canonical(before));

    const fresh = (await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T14:00') })).requestId;
    expect((await db.request.findUniqueOrThrow({ where: { id: fresh } })).configVersions).toMatchObject({ calendar: 2 });
    expect((await read(fresh)).first_response).toMatchObject({ elapsed_min: 0 }); // Monday is closed under v2
    expect(await db.auditEvent.count({ where: { orgId: org.id, action: 'desk.config.changed' } })).toBe(1);
  });

  it('a configuration write that does not compile writes nothing; only org.update may write', async () => {
    const org = await makeOrg();
    const mgr = await person(org, 'mgr', 'manager');
    const tri = await person(org, 'tri', 'triager');
    await expect(writeConfig(await ctxFor(org, mgr), 'calendar', { id: 'broken' })).rejects.toMatchObject({ code: 'CALENDAR_INVALID' });
    await expect(writeConfig(await ctxFor(org, tri), 'calendar', docs.calendar)).rejects.toThrow(/org.update/);
    expect(await db.deskConfigVersion.count({ where: { orgId: org.id } })).toBe(0); // the lazy seed rolled back with it
  });
});

describe('concurrent appends (PHASE-2-PLAN risk 1)', () => {
  it('two appends to one request at once get consecutive seqs', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const tri = await person(org, 'tri', 'triager');
    const { requestId } = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    const ctx = await ctxFor(org, tri);
    const now = { now: at('2027-01-04T10:30') };
    const both = await Promise.all([
      append(ctx, requestId, { name: 'set_priority', payload: { priority: 'high' } }, now),
      append(ctx, requestId, { name: 'set_priority', payload: { priority: 'urgent' } }, now),
    ]);
    expect(both.map((b) => b.seq).sort()).toEqual([2, 3]);
  });
});

describe('listRequests and the events a viewer may send (PHASE-3-PLAN 3.1, 3.3)', () => {
  it('requesters list their own, the desk lists all; `may` is the engine table asked for this viewer', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const bea = await person(org, 'bea', 'requester');
    const tri = await person(org, 'tri', 'triager');
    const first = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    const second = await submit(await ctxFor(org, bea), EMAIL, { now: at('2027-01-04T10:05') });
    const now = { now: at('2027-01-04T11:00') };

    const ids = async (u: string) => (await listRequests(await ctxFor(org, u), now)).items.map((i) => i.id);
    expect(await ids(ada)).toEqual([first.requestId]);
    expect(await ids(bea)).toEqual([second.requestId]);
    expect(await ids(tri)).toEqual([first.requestId, second.requestId]);

    const list = await listRequests(await ctxFor(org, tri), now);
    expect(list.viewer.role).toBe('triager');
    expect(list.items[0]!.view!.now).toBe('2027-01-04T11:00');
    expect(list.items[0]!.view!.replay.state).toBe('submitted');

    // From `submitted`, by PRD 4.2: the requester may only cancel; a triager may also request info, accept, decline, set priority.
    expect((await requestView(await ctxFor(org, ada), first.requestId, now)).may).toEqual(['cancel']);
    expect((await requestView(await ctxFor(org, tri), first.requestId, now)).may).toEqual(['request_info', 'accept', 'decline', 'cancel', 'set_priority']);
    // Asking writes nothing.
    expect(await db.requestEvent.count({ where: { requestId: first.requestId } })).toBe(1);
  });

  it('a request that cannot be replayed at this `now` is listed with the engine error, not a crash', async () => {
    const org = await makeOrg();
    const ada = await person(org, 'ada', 'requester');
    const { requestId } = await submit(await ctxFor(org, ada), EMAIL, { now: at('2027-01-04T10:00') });
    const list = await listRequests(await ctxFor(org, ada), { now: at('2027-01-04T09:00') });
    expect(list.items).toEqual([{ id: requestId, view: null, error: 'NOW_BEFORE_EVENT' }]);
  });
});
