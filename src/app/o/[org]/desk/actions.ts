'use server';
import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/core/audit';
import { orgAction, ref } from '@/core/authz/action';
import { inOrg, type OrgCtx } from '@/core/authz/guards';
import { type Tx, withOrg } from '@/core/db/rls';
import { Refused } from '@/core/errors';
import { deskConfig, KINDS, writeConfig } from '@/app/desk/config-store';
import { valuesFrom } from '@/app/desk/form-input';
import { append, type Appended, submit } from '@/app/desk/store';
import { validateSubmission } from '@/lib/desk/forms';
import { DeskError } from '@/lib/desk/num';
import { parseDeskTime } from '@/lib/desk/time';

// One action per lifecycle event (PHASE-2-PLAN 2.7). The template floor is checked by the guard (membership) and by the
// store's desk identity (PRD 12); who may send what is the engine's table, and its answer is recorded as the event's
// code. Payload fields are optional on purpose: the engine is the one validator (Phase 2 decision 4), so an empty
// reason is recorded as MISSING_FIELD rather than refused before it reaches the log (CLAUDE.md rule 5).

const text = z.string().max(4000).optional();
const word = z.string().max(100).optional();
const requestId = ref('request');
const desk = (ctx: OrgCtx) => `/o/${ctx.slug}/desk`;

/** Every desk page reads the log, so any write refreshes them all. A rejected event is recorded and said so. */
function done(ctx: OrgCtx, name: string, r: Appended) {
  revalidatePath(desk(ctx), 'layout');
  return r.code === 'OK' ? { notice: `Recorded: ${name.replaceAll('_', ' ')}.` } : { error: `Recorded as ${r.code}: the desk did not apply this ${name.replaceAll('_', ' ')}.` };
}

const event = (name: string, shape: z.ZodRawShape) =>
  orgAction(null, z.object({ requestId, ...shape }), async (ctx, i) => {
    const { requestId: id, ...payload } = i as { requestId: string } & Record<string, unknown>;
    return done(ctx, name, await append(ctx, id, { name, payload }));
  });

// Phase 3 decision 2 (a): one input per field, `f.<key>`, read by the current form definition. D-045: the engine's own
// form check runs first (the zod bound is only a size guard: `max_length` counts code points); a submit it would reject writes nothing and comes back with the field errors and what was typed.
export const submitRequest = orgAction(null, z.object({ type: word }).catchall(z.string().max(100_000)), async (ctx, i) => {
  const { cfg } = await deskConfig(ctx);
  const form = typeof i.type === 'string' ? cfg.forms.get(i.type) : undefined;
  if (!form) throw new Refused('That form is no longer offered. Pick a form again.');
  const values = valuesFrom(form, i);
  const fieldErrors = validateSubmission(form, values);
  if (fieldErrors.length) {
    const raw = Object.fromEntries(Object.entries(i).filter(([k, v]) => k.startsWith('f.') && typeof v === 'string')) as Record<string, string>;
    return { error: `Not submitted: ${fieldErrors.length} field${fieldErrors.length === 1 ? '' : 's'} to fix.`, fieldErrors, raw };
  }
  const r = await submit(ctx, { type: form.id, values });
  revalidatePath(desk(ctx), 'layout');
  redirect(`${desk(ctx)}/r/${r.requestId}`);
});

export const requestInfo = event('request_info', { question: text });
export const provideInfo = event('provide_info', {});
export const acceptRequest = event('accept', { queue: word, size: word, priority: word });
export const declineRequest = event('decline', { reason: text });
export const returnToQueue = event('return_to_queue', {});
export const askRequester = event('ask_requester', { question: text });
export const requesterReply = event('requester_reply', {});
export const deliverRequest = event('deliver', {});
export const acceptDelivery = event('accept_delivery', {});
export const reopenRequest = event('reopen', { reason: text });
export const cancelRequest = event('cancel', { reason: text });
export const setPriority = event('set_priority', { priority: word });
export const rerouteRequest = event('reroute', { queue: word });
export const resizeRequest = event('resize', { size: word });

// `start` names the person who will do the work: a member of this org, whose desk identity the store copies in.
export const startRequest = orgAction(null, z.object({ requestId, assignee: ref('member') }), async (ctx, i) =>
  done(ctx, 'start', await append(ctx, i.requestId, { name: 'start', payload: {}, assignee: i.assignee })),
);

// Configuration (Phase 3 decision 3 a): a whole JSON document per kind, compiled with the rest of the set before it is
// written. writeConfig checks org.update itself; the guard checks it first.
export const uploadConfig = orgAction('org.update', z.object({ kind: z.enum(KINDS), doc: z.string().min(1).max(200_000) }), async (ctx, i) => {
  let doc: unknown;
  try {
    doc = JSON.parse(i.doc);
  } catch {
    throw new Refused('That is not valid JSON.');
  }
  try {
    const r = await writeConfig(ctx, i.kind, doc);
    revalidatePath(desk(ctx), 'layout');
    return { notice: `${r.kind}: version ${r.from} → ${r.to}. New requests use it; existing requests keep theirs.` };
  } catch (e) {
    if (e instanceof DeskError) throw new Refused(`Not saved. The set does not compile with it: ${e.message}`);
    throw e;
  }
});

// Desk profiles and time off (PRD 9, 12): managers only. The template role stays the floor (store identity()).
/** A member of this org, or notFound() before any other answer (INV-01 to 04). */
async function member(tx: Tx, ctx: OrgCtx, userId: string) {
  if (!(await tx.membership.findUnique({ where: { orgId_userId: { orgId: ctx.orgId, userId } } }))) notFound();
}
const ROLE = z.enum(['requester', 'staff', 'triager', 'lead', 'manager']);
export const setDeskProfile = orgAction(
  'org.update',
  z.object({ member: ref('member'), role: ROLE, team: word, allocationPct: z.coerce.number().int().min(0).max(100) }),
  async (ctx, i) => {
    const data = { role: i.role, team: i.role === 'staff' || i.role === 'lead' ? i.team || null : null, allocationBps: i.allocationPct * 100 };
    await withOrg(ctx, async (tx) => {
      await member(tx, ctx, i.member);
      await tx.deskProfile.upsert({ where: { orgId_userId: { orgId: ctx.orgId, userId: i.member } }, create: { ...inOrg(ctx), userId: i.member, ...data }, update: data });
      await audit(ctx, 'desk.profile.set', { targetType: 'member', targetId: i.member, data }, tx);
    });
    revalidatePath(desk(ctx), 'layout');
    return { notice: 'Saved.' };
  },
);

/** Desk time "YYYY-MM-DDTHH:MM" as integer minutes, or null. */
function minuteOf(s: string): number | null {
  try {
    return parseDeskTime(s);
  } catch {
    return null;
  }
}
export const addTimeOff = orgAction('org.update', z.object({ member: ref('member'), fromAt: z.string().max(16), toAt: z.string().max(16) }), async (ctx, i) => {
  await withOrg(ctx, async (tx) => {
    await member(tx, ctx, i.member); // another org's member: notFound before any other answer
    const [from, to] = [minuteOf(i.fromAt), minuteOf(i.toAt)];
    if (from === null || to === null) throw new Refused('Use desk time, YYYY-MM-DDTHH:MM.');
    if (to <= from) throw new Refused('The end must be after the start.');
    if (!(await tx.deskProfile.findUnique({ where: { orgId_userId: { orgId: ctx.orgId, userId: i.member } } }))) throw new Refused('Give this person a desk profile first.');
    await tx.timeOff.create({ data: { ...inOrg(ctx), userId: i.member, fromAt: i.fromAt, toAt: i.toAt } });
    await audit(ctx, 'desk.timeoff.added', { targetType: 'member', targetId: i.member, data: { fromAt: i.fromAt, toAt: i.toAt } }, tx);
  });
  revalidatePath(desk(ctx), 'layout');
  return { notice: 'Saved.' };
});

export const removeTimeOff = orgAction('org.update', z.object({ id: ref('timeOff') }), async (ctx, i) => {
  await withOrg(ctx, async (tx) => {
    const t = await tx.timeOff.findFirst({ where: { ...inOrg(ctx), id: i.id } });
    if (!t) notFound();
    await tx.timeOff.delete({ where: { id: t.id } });
    await audit(ctx, 'desk.timeoff.removed', { targetType: 'member', targetId: t.userId, data: { fromAt: t.fromAt, toAt: t.toAt } }, tx);
  });
  revalidatePath(desk(ctx), 'layout');
  return { notice: 'Removed.' };
});
