import { requireOrg } from '@/core/authz/guards';
import { listRequests, people } from '@/app/desk/store';
import { ComputedAt, DeskNav, RequestTable } from './ui';

export const metadata = { title: 'My requests' };

export default async function MyRequests({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const [{ viewer, items }, ps] = await Promise.all([listRequests(ctx), people(ctx)]);
  const names = new Map(ps.map((p) => [p.id, p.label]));
  const mine = items.filter((i) => i.view?.requesterId === ctx.userId || (i.view === null && viewer.role === 'requester'));
  return (
    <main>
      <DeskNav slug={ctx.slug} who={viewer} current="" />
      <h1>My requests</h1>
      <ComputedAt at={items.find((i) => i.view)?.view?.now} />
      <RequestTable slug={ctx.slug} items={mine} names={names} caption="Requests you submitted, oldest first" />
    </main>
  );
}
