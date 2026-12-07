import { requireOrg } from '@/core/authz/guards';
import { listRequests, people } from '@/app/desk/store';
import { requireDeskRole } from '../guard';
import { ComputedAt, DeskNav, RequestTable } from '../ui';

export const metadata = { title: 'Team queue' };

const WORK = ['triaged', 'in_progress', 'waiting_on_requester'] as const;

// PHASE-3-PLAN 3.5: the viewer's team's accepted work (a manager sees every team). Start, deliver and return are on the
// request page, offered only when the engine would accept them from this viewer.
export default async function Team({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const [{ viewer, items }, ps] = await Promise.all([listRequests(ctx), people(ctx)]);
  requireDeskRole(viewer, 'team');
  const names = new Map(ps.map((p) => [p.id, p.label]));
  const ours = items.filter(({ view: v }) => {
    const q = v?.replay.request?.queue;
    return v && q && (viewer.role === 'manager' || v.cfg.queueTeam.get(q) === viewer.team);
  });
  return (
    <main>
      <DeskNav slug={ctx.slug} who={viewer} current="team" />
      <h1>Team queue{viewer.team ? `: ${viewer.team}` : ''}</h1>
      <ComputedAt at={items.find((i) => i.view)?.view?.now} />
      {WORK.map((s) => (
        <section key={s}>
          <RequestTable slug={ctx.slug} items={ours.filter((i) => i.view!.replay.state === s)} names={names} caption={s.replaceAll('_', ' ')} />
        </section>
      ))}
    </main>
  );
}
