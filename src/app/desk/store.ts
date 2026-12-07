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
import { type Actor, type DeskEvent, type ResultCode, type Role, replay } from '@/lib/desk/lifecycle';
import { clocksFromReplay } from '@/lib/desk/sla';
import { parseDeskTime } from '@/lib/desk/time';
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

export type RequestView = { id: string; events: DeskEvent[]; replay: ReturnType<typeof replay>; clocks: ReturnType<typeof clocksFromReplay>; age: ReturnType<typeof aging> };

/** Everything about a request, derived at `now` from its log under its pinned configuration. */
export function requestView(ctx: OrgCtx, requestId: string, opts: { now?: Date } = {}): Promise<RequestView> {
  const instant = opts.now ?? clockNow();
  return withOrg(
    ctx,
    async (tx) => {
      const { req } = await visible(tx, ctx, await tx.request.findFirst({ where: { id: requestId, orgId: ctx.orgId } }));
      const cfg: DeskConfig = await configAt(tx, ctx.orgId, req.configVersions as Versions);
      const events = await eventsOf(tx, req.id);
      const at = toDeskMinute(cfg.calendar, instant);
      const r = replay(cfg, events, at);
      return { id: req.id, events, replay: r, clocks: clocksFromReplay(cfg, r, at), age: aging(cfg, events, at) };
    },
    { atomic: false },
  );
}
