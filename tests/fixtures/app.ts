import { currentVersions } from '@/app/desk/config-store';
import { dbSystem as db } from '@/core/db/system';

// CLONE-OWNED. The INV-01..04 harness seeds these rows in both fixture orgs, so it can drive
// actions whose inputs use ref('<model>') for the clone's own tables. Return { model: id } for
// one row of each model, owned by `org.orgId`. INV-29 (RLS enforce) calls it too, so every org-owned clone table has rows to scope.
// intake-sla: the actor (an owner) is the desk's manager; one submitted request of theirs, dated in the past so an
// action's append at the real clock is later than it.
export async function seedApp(org: { orgId: string; userId: string }, key: 'a' | 'b'): Promise<Record<string, string>> {
  const { orgId, userId } = org;
  await db.deskProfile.create({ data: { orgId, userId, role: 'manager' } });
  const timeOff = await db.timeOff.create({ data: { id: `00000000-0000-4000-8000-00000000${key}002`, orgId, userId, fromAt: '2026-01-06T00:00', toAt: '2026-01-07T00:00' } });
  const configVersions = await currentVersions(db, orgId);
  // A fixed id: the harness re-seeds before every call and reuses the ids it read on the first seed.
  const request = await db.request.create({ data: { id: `00000000-0000-4000-8000-00000000${key}001`, orgId, requesterId: userId, submittedAt: new Date('2026-01-05T16:00:00Z'), configVersions } });
  const values = { title: `Fixture ${key}`, audience_size: 1000, send_date: '2026-02-02', region: 'amer', brief: 'Fixture request.' };
  await db.requestEvent.create({
    data: { orgId, requestId: request.id, seq: 1, name: 'submit', at: '2026-01-05T10:00', actorId: userId, actorRole: 'manager', payload: { type: 'email_campaign', values }, code: 'OK' },
  });
  return { request: request.id, timeOff: timeOff.id };
}

// CLONE-OWNED. The clone's models with no orgId column, i.e. outside tenancy and RLS on purpose (INV-42, v1.7.0). Name
// each one with a comment saying why; a model without orgId that is not here (or in core's list) fails INV-42.
export const GLOBAL_MODELS: readonly string[] = [];
