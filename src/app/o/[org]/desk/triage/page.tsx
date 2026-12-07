import { requireOrg } from '@/core/authz/guards';
import { listRequests, people } from '@/app/desk/store';
import { route } from '@/lib/desk/routing';
import { requireDeskRole } from '../guard';
import { ComputedAt, DeskNav, RequestTable, words } from '../ui';

export const metadata = { title: 'Triage' };

// PHASE-3-PLAN 3.4: what waits on triage, with the routing suggestion. Accepting happens on the request page, where
// queue, size and priority are prefilled from the same suggestion and stay editable.
export default async function Triage({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const [{ viewer, items }, ps] = await Promise.all([listRequests(ctx), people(ctx)]);
  requireDeskRole(viewer, 'triage');
  const names = new Map(ps.map((p) => [p.id, p.label]));
  const waiting = items.filter((i) => i.view?.replay.state === 'submitted' || i.view?.replay.state === 'needs_info');
  return (
    <main>
      <DeskNav slug={ctx.slug} who={viewer} current="triage" />
      <h1>Triage</h1>
      <ComputedAt at={items.find((i) => i.view)?.view?.now} />
      <RequestTable slug={ctx.slug} items={waiting} names={names} caption="Submitted and needs-info requests, oldest first" />
      {waiting.length > 0 && (
        <>
          <h2>Routing suggestions</h2>
          <ul>
            {waiting.map(({ id, view: v }) => {
              const r = v!.replay.request!;
              const hint = route(v!.cfg.routing, r.type, (v!.events[0]!.payload.values ?? {}) as Record<string, unknown>);
              return <li key={id}>{words(r.type)}: {words(hint.queue)}{hint.matched_rule ? ` (rule ${hint.matched_rule})` : ' (default)'}{hint.suggested_size ? `, size ${hint.suggested_size}` : ''}</li>;
            })}
          </ul>
        </>
      )}
    </main>
  );
}
