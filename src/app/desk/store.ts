import { notFound } from 'next/navigation';
import { audit } from '@/core/audit';
import type { OrgCtx } from '@/core/authz/guards';
import { can, type Permission } from '@/core/authz/permissions';
import { now as clockNow } from '@/core/clock';
import { withOrg, type Tx } from '@/core/db/rls';
import { Refused } from '@/core/errors';
import type { Prisma } from '@/generated/prisma/client';
import { aging } from '@/lib/desk/aging';
import type { DeskConfig } from '@/lib/desk/config';
import { type Actor, type DeskEvent, type ResultCode, type Role, TABLE, replay } from '@/lib/desk/lifecycle';
import { DeskError } from '@/lib/desk/num';
import { clocksFromReplay } from '@/lib/desk/sla';
import { formatDeskTime, parseDeskTime } from '@/lib/desk/time';
import { configAt, currentVersions, type Versions } from './config-store';
import { toDeskMinute, toDeskTime } from './edge';

// The lifecycle store (PHASE-2-PLAN 2.6): the only code that writes RequestEvent. Every write goes through appendIn,
// which replays the log under the request's pinned configuration to get the new event's one result code, and records
// the event whatever that code is (CLAUDE.md rule 5). State, clocks and age are computed on read, never stored.

/** The template permission each desk role needs (PRD 12). A profile above its template role grants nothing. */
const FLOOR: Partial<Record<Role, Permission>> = { staff: 'results.write', triager: 'results.write', lead: 'results.write', manager: 'org.update' };

/** A member's desk identity now: their profile's role and team if the template role allows it, else requester. */
async function identity(tx: Tx, orgId: string, userId: string): Promise<Actor | null> {
  const m = await tx.membership.findUnique({
    where: { orgId_userId: { orgId, userId } },
    select: { role: true, deskProfile: { select: { role: true, team: true } } },
  });
  if (!m) return null;
  const p = m.deskProfile;
  const perm = p ? FLOOR[p.role as Role] : undefined;
  if (!p || !perm || !can(m.role, perm)) return { id: userId, role: 'requester', team: null };
  return { id: userId, role: p.role as Role, team: p.team };
}

type RequestRow = { id: string; requesterId: string; configVersions: Prisma.JsonValue };

/** The request, if the caller may see it: anyone on the desk, or the requester for their own (PRD 12). */
async function visible(tx: Tx, ctx: OrgCtx, req: RequestRow | null): Promise<{ req: RequestRow; actor: Actor }> {
  const actor = req ? await identity(tx, ctx.orgId, ctx.userId) : null;
  if (!req || !actor || (actor.role === 'requester' && req.requesterId !== ctx.userId)) notFound();
  return { req, actor };
}

async function eventsOf(tx: Tx, requestId: string): Promise<DeskEvent[]> {
  const rows = await tx.requestEvent.findMany({ where: { requestId }, orderBy: { seq: 'asc' } });
  return rows.map((e) => ({ seq: e.seq, name: e.name, at: e.at, actor: { id: e.actorId, role: e.actorRole as Role, team: e.actorTeam }, payload: e.payload as Record<string, unknown> }));
}

export type EventInput = { name: string; payload: Record<string, unknown>; assignee?: string };
export type Appended = { requestId: string; seq: number; code: ResultCode };

async function appendIn(tx: Tx, ctx: OrgCtx, req: RequestRow, actor: Actor, input: EventInput, instant: Date): Promise<Appended> {
  const cfg = await configAt(tx, ctx.orgId, req.configVersions as Versions);
  const events = await eventsOf(tx, req.id);
  const at = toDeskTime(cfg.calendar, instant);
  const last = events.at(-1);
  // The engine would record OUT_OF_ORDER; the store refuses instead, so a clock step backwards cannot damage a log.
  if (last && parseDeskTime(at) < parseDeskTime(last.at)) throw new Refused('The desk clock is behind this request’s last event. Try again in a minute.');

  const payload = { ...input.payload };
  if (input.assignee !== undefined) {
    const a = await identity(tx, ctx.orgId, input.assignee);
    if (!a) notFound();
    payload.assignee = { id: a.id, role: a.role, team: a.team ?? null }; // the desk identity at this moment (D-032)
  }
  const event: DeskEvent = { seq: (last?.seq ?? 0) + 1, name: input.name, at, actor, payload };
  const code = replay(cfg, [...events, event], parseDeskTime(at)).results.at(-1)!.code;

  await tx.requestEvent.create({
    data: {
      orgId: ctx.orgId,
      requestId: req.id,
      seq: event.seq,
      name: event.name,
      at,
      actorId: actor.id,
      actorRole: actor.role,
      actorTeam: actor.team ?? null,
      payload: payload as Prisma.InputJsonValue,
      code,
    },
  });
  if (code === 'OK') {
    await audit(ctx, `desk.${event.name}`, { targetType: 'request', targetId: req.id, data: { seq: event.seq } }, tx);
    if (event.name === 'accept') await tx.request.update({ where: { id: req.id }, data: { acceptVersions: await currentVersions(tx, ctx.orgId) } });
  }
  return { requestId: req.id, seq: event.seq, code };
}

/** Opens a request under the current configuration and appends its `submit` (seq 1). */
export function submit(ctx: OrgCtx, input: { type?: unknown; values: unknown }, opts: { now?: Date } = {}): Promise<Appended> {
  const instant = opts.now ?? clockNow();
  return withOrg(ctx, async (tx) => {
    const actor = (await identity(tx, ctx.orgId, ctx.userId))!; // requireOrg has just read the membership
    const configVersions = await currentVersions(tx, ctx.orgId);
    const req = await tx.request.create({ data: { orgId: ctx.orgId, requesterId: ctx.userId, submittedAt: instant, configVersions } });
    return appendIn(tx, ctx, req, actor, { name: 'submit', payload: { type: input.type, values: input.values } }, instant);
  });
}

/** Appends one event to a request, in one transaction with the request row locked (two appends cannot share a seq). */
export function append(ctx: OrgCtx, requestId: string, input: EventInput, opts: { now?: Date } = {}): Promise<Appended> {
  if (input.name === 'submit') throw new Error('submit opens a request: use submit()');
  const instant = opts.now ?? clockNow();
  return withOrg(ctx, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Request" WHERE id = ${requestId}::uuid AND "orgId" = ${ctx.orgId}::uuid FOR UPDATE`;
    const { req, actor } = await visible(tx, ctx, await tx.request.findFirst({ where: { id: requestId, orgId: ctx.orgId } }));
    return appendIn(tx, ctx, req, actor, input, instant);
  });
}

/** The events this actor could send now (PRD 4.2): the engine's own table, asked with an empty payload. */
function mayNow(cfg: DeskConfig, events: DeskEvent[], actor: Actor, at: number): string[] {
  const seq = (events.at(-1)?.seq ?? 0) + 1;
  const when = formatDeskTime(Math.max(at, ...events.map((e) => parseDeskTime(e.at))));
  return Object.keys(TABLE).filter((name) => {
    if (name === 'submit') return false;
    const code = replay(cfg, [...events, { seq, name, at: when, actor, payload: {} }], parseDeskTime(when)).results.at(-1)!.code;
    return code === 'OK' || code === 'MISSING_FIELD'; // MISSING_FIELD: allowed, once the form is filled in
  });
}

export type RequestView = {
  id: string;
  requesterId: string;
  events: (DeskEvent & { code: string })[];
  replay: ReturnType<typeof replay>;
  clocks: ReturnType<typeof clocksFromReplay>;
  age: ReturnType<typeof aging>;
  /** Desk time this view was computed at: pages print it so a reader (or an e2e spec) knows the `now` (Phase 3 decision 1). */
  now: string;
  may: string[];
  viewer: Actor;
  /** The request's pinned configuration, for labels and the choices an action form offers. */
  cfg: DeskConfig;
};

async function view(tx: Tx, orgId: string, req: RequestRow, viewer: Actor, instant: Date, cache: Map<string, Promise<DeskConfig>>): Promise<RequestView> {
  const key = JSON.stringify(req.configVersions);
  if (!cache.has(key)) cache.set(key, configAt(tx, orgId, req.configVersions as Versions));
  const cfg = await cache.get(key)!;
  const rows = await tx.requestEvent.findMany({ where: { requestId: req.id }, orderBy: { seq: 'asc' } });
  const events = rows.map((e) => ({ seq: e.seq, name: e.name, at: e.at, actor: { id: e.actorId, role: e.actorRole as Role, team: e.actorTeam }, payload: e.payload as Record<string, unknown>, code: e.code }));
  const at = toDeskMinute(cfg.calendar, instant);
  const r = replay(cfg, events, at);
  return { id: req.id, requesterId: req.requesterId, events, replay: r, clocks: clocksFromReplay(cfg, r, at), age: aging(cfg, events, at), now: formatDeskTime(at), may: mayNow(cfg, events, viewer, at), viewer, cfg };
}

/** Everything about a request, derived at `now` from its log under its pinned configuration. */
export function requestView(ctx: OrgCtx, requestId: string, opts: { now?: Date } = {}): Promise<RequestView> {
  const instant = opts.now ?? clockNow();
  return withOrg(
    ctx,
    async (tx) => {
      const { req, actor } = await visible(tx, ctx, await tx.request.findFirst({ where: { id: requestId, orgId: ctx.orgId } }));
      return view(tx, ctx.orgId, req, actor, instant, new Map());
    },
    { atomic: false },
  );
}

/** A request on a list: its view, or the engine's error if it cannot be replayed at this `now` (NOW_BEFORE_EVENT). */
export type ListItem = { id: string; view: RequestView | null; error: string | null };

/**
 * The requests the viewer may see (requesters: their own; anyone on the desk: all), each replayed at one `now`.
 * The one input to every list page (PHASE-3-PLAN 3.1). Oldest first.
 */
export function listRequests(ctx: OrgCtx, opts: { now?: Date } = {}): Promise<{ viewer: Actor; items: ListItem[] }> {
  const instant = opts.now ?? clockNow();
  return withOrg(
    ctx,
    async (tx) => {
      const viewer = (await identity(tx, ctx.orgId, ctx.userId))!; // requireOrg has just read the membership
      const reqs = await tx.request.findMany({
        where: { orgId: ctx.orgId, ...(viewer.role === 'requester' ? { requesterId: ctx.userId } : {}) },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      });
      const cache = new Map<string, Promise<DeskConfig>>();
      const items: ListItem[] = [];
      for (const req of reqs) {
        try {
          items.push({ id: req.id, view: await view(tx, ctx.orgId, req, viewer, instant, cache), error: null });
        } catch (e) {
          if (!(e instanceof DeskError)) throw e;
          items.push({ id: req.id, view: null, error: e.code });
        }
      }
      return { viewer, items };
    },
    { atomic: false },
  );
}

/** The caller's desk identity (PRD 12): what pages use to decide which views and links to show. */
export function deskIdentity(ctx: OrgCtx): Promise<Actor> {
  return withOrg(ctx, async (tx) => (await identity(tx, ctx.orgId, ctx.userId))!, { atomic: false });
}

export type Person = { id: string; label: string; templateRole: string; desk: Actor; allocationBps: number; timeOff: { id: string; fromAt: string; toAt: string }[] };

/** Every member with their desk identity now: names for the log, the assignee picker, capacity and the people page. */
export function people(ctx: OrgCtx): Promise<Person[]> {
  return withOrg(
    ctx,
    async (tx) => {
      const ms = await tx.membership.findMany({
        where: { orgId: ctx.orgId },
        select: { userId: true, role: true, user: { select: { name: true, email: true } }, deskProfile: { select: { allocationBps: true, timeOff: { orderBy: { fromAt: 'asc' } } } } },
        orderBy: { user: { email: 'asc' } },
      });
      const out: Person[] = [];
      for (const m of ms) {
        const desk = (await identity(tx, ctx.orgId, m.userId))!;
        const p = m.deskProfile;
        out.push({ id: m.userId, label: m.user.name ?? m.user.email, templateRole: m.role, desk, allocationBps: p?.allocationBps ?? 0, timeOff: (p?.timeOff ?? []).map((t) => ({ id: t.id, fromAt: t.fromAt, toAt: t.toAt })) });
      }
      return out;
    },
    { atomic: false },
  );
}
