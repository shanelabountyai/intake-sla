import { beforeEach, describe, expect, it } from 'vitest';
import { deskConfig } from '@/app/desk/config-store';
import { toDeskMinute } from '@/app/desk/edge';
import { listRequests, people } from '@/app/desk/store';
import type { OrgCtx } from '@/core/authz/guards';
import { dbSystem as db } from '@/core/db/system';
import { capacity } from '@/lib/desk/capacity';
import { STATES, TERMINAL } from '@/lib/desk/lifecycle';
import { DESK_ORG, seedDesk } from '../../scripts/desk/seed';
import { resetAuthTables } from '../helpers/auth';

// PHASE-4-PLAN 4.2. A Monday inside business hours, and a Saturday: the conditions must hold at either.
beforeEach(resetAuthTables);

async function managerCtx(): Promise<OrgCtx> {
  const m = await db.membership.findFirstOrThrow({ where: { org: { slug: DESK_ORG.slug }, role: 'owner' } });
  return { userId: m.userId, orgId: m.orgId, slug: DESK_ORG.slug, role: m.role, session: {} as OrgCtx['session'] };
}
const rows = async () => ({
  requests: await db.request.count(),
  events: await db.requestEvent.findMany({ orderBy: [{ at: 'asc' }, { seq: 'asc' }, { name: 'asc' }], select: { at: true, seq: true, name: true, code: true } }),
  profiles: await db.deskProfile.count(),
  timeOff: await db.timeOff.count(),
});

describe('seed:desk', () => {
  it('changes nothing when run again, and a reset at the same today writes the same events', async () => {
    const today = new Date('2026-12-07T18:00:00Z');
    expect(await seedDesk({ today })).toBe(true);
    const first = await rows();
    expect(await seedDesk({ today })).toBe(false);
    expect(await rows()).toEqual(first);
    expect(await seedDesk({ today, reset: true })).toBe(true);
    expect(await rows()).toEqual(first);
  });

  it.each(['2026-12-07T18:00:00Z', '2026-12-12T18:00:00Z'])('holds every state and the four named conditions at %s', async (iso) => {
    const today = new Date(iso);
    await seedDesk({ today });
    const ctx = await managerCtx();
    const [{ items }, ps, { cfg }] = await Promise.all([listRequests(ctx, { now: today }), people(ctx), deskConfig(ctx)]);
    const views = items.map((i) => i.view!);
    expect(new Set(views.map((v) => v.replay.state))).toEqual(new Set(STATES));
    // Open requests only, as the manager views list them, and the titles docs/DEMO.md points at.
    const open = views.filter((v) => !TERMINAL.has(v.replay.state!));
    const titled = (title: string) => {
      const v = open.find((x) => (x.events[0]!.payload.values as { title: string }).title === title)!;
      return [v.clocks.first_response?.status, v.clocks.resolution?.status];
    };
    expect(titled('Pipeline report for the board')).toContain('breached');
    expect(titled('Product page rebuild')).toContain('at_risk');
    expect(titled('Partner newsletter refresh')).toContain('paused');
    const web = capacity(cfg, {
      team: 'web',
      now: toDeskMinute(cfg.calendar, today),
      members: ps.filter((p) => p.desk.team === 'web').map((p) => ({ id: p.id, allocation_bps: p.allocationBps, time_off: p.timeOff.map((t) => [t.fromAt, t.toAt] as const) })),
      requests: views.filter((v) => v.replay.request?.queue).map((v) => ({ id: v.id, queue: v.replay.request!.queue!, state: v.replay.state!, size: v.replay.request!.size })),
    });
    expect(web.band).toBe('over');
  });
});
