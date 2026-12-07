import { requireOrg } from '@/core/authz/guards';
import { now } from '@/core/clock';
import { deskConfig } from '@/app/desk/config-store';
import { toDeskMinute } from '@/app/desk/edge';
import { listRequests, people } from '@/app/desk/store';
import { capacity } from '@/lib/desk/capacity';
import { TERMINAL } from '@/lib/desk/lifecycle';
import { route } from '@/lib/desk/routing';
import type { Clock } from '@/lib/desk/sla';
import { formatDeskTime } from '@/lib/desk/time';
import { requireDeskRole } from '../guard';
import { ComputedAt, DeskNav, dur, RequestTable, words } from '../ui';

export const metadata = { title: 'Manager views' };

const clocksOf = (c: { first_response: Clock | null; resolution: Clock | null }) => [c.first_response, c.resolution].filter((x): x is Clock => x !== null);

// PRD section 10, all derived on read at one `now`. Capacity uses the current configuration and desk profiles.
export default async function Manage({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const instant = now();
  const [{ viewer, items }, ps, { cfg }] = await Promise.all([listRequests(ctx, { now: instant }), people(ctx), deskConfig(ctx)]);
  requireDeskRole(viewer, 'manage');
  const names = new Map(ps.map((p) => [p.id, p.label]));
  const read = items.filter((i) => i.view);
  const open = read.filter((i) => i.view!.replay.state !== null && !TERMINAL.has(i.view!.replay.state));

  const breaches = open.filter((i) => clocksOf(i.view!.clocks).some((c) => c.status === 'breached' || c.status === 'missed'));
  const risk = (i: (typeof read)[number]) => Math.min(...clocksOf(i.view!.clocks).filter((c) => c.status === 'at_risk').map((c) => c.remaining_min));
  const atRisk = read
    .filter((i) => clocksOf(i.view!.clocks).some((c) => c.status === 'at_risk'))
    .sort((a, b) => risk(a) - risk(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const intake = open.filter((i) => i.view!.replay.state === 'submitted' || i.view!.replay.state === 'needs_info');
  const buckets = cfg.aging.map((b) => b.label);

  const at = toDeskMinute(cfg.calendar, instant);
  const teams = [...new Set([...cfg.queueTeam.values()].filter((t): t is string => t !== null))].sort();
  const capRequests = open.map(({ id, view: v }) => {
    const r = v!.replay.request!;
    const queue = r.queue ?? route(cfg.routing, r.type, (v!.events[0]!.payload.values ?? {}) as Record<string, unknown>).queue;
    return { id, queue, state: v!.replay.state!, size: r.size, effort_min: r.size === null ? undefined : v!.cfg.sizes.get(r.size) };
  });
  // A queue pinned on an old request may be gone from the current configuration: no team row can hold it.
  const unplaced = capRequests.filter((r) => !cfg.queueTeam.has(r.queue)).length;
  const caps = teams.map((team) =>
    capacity(cfg, {
      team,
      now: at,
      members: ps.filter((p) => (p.desk.role === 'staff' || p.desk.role === 'lead') && p.desk.team === team).map((p) => ({ id: p.id, allocation_bps: p.allocationBps, time_off: p.timeOff.map((t) => [t.fromAt, t.toAt] as const) })),
      requests: capRequests,
    }),
  );

  return (
    <main>
      <DeskNav slug={ctx.slug} who={viewer} current="manage" />
      <h1>Manager views</h1>
      <ComputedAt at={read[0]?.view?.now} />
      {items.length > read.length && <p role="alert">{items.length - read.length} request(s) could not be read at this time and are left out.</p>}

      <ul className="desk-index">
        {([['breaches', 'Breaches', breaches.length], ['at-risk', 'At risk', atRisk.length], ['aging', 'Aging', open.filter((i) => i.view!.age).length], ['capacity', 'Capacity', caps.length], ['intake', 'Intake', intake.length]] as const).map(([id, label, n]) => (
          <li key={id}><a href={`#${id}`}>{label}</a> ({n})</li>
        ))}
      </ul>

      <h2 id="breaches">Breaches</h2>
      <RequestTable slug={ctx.slug} items={breaches} names={names} caption="Open requests with a breached or missed clock" />

      <h2 id="at-risk">At risk</h2>
      <RequestTable slug={ctx.slug} items={atRisk} names={names} caption="Requests with an at-risk clock, least time left first" />

      <h2 id="aging">Aging</h2>
      {buckets.map((label) => (
        <RequestTable key={label} slug={ctx.slug} items={open.filter((i) => i.view!.age?.bucket === label)} names={names} caption={`Open, ${label}`} />
      ))}

      <h2 id="capacity">Capacity</h2>
      {unplaced > 0 && <p role="alert">{unplaced} open request(s) sit in a queue the current configuration no longer has, and are not counted below.</p>}
      <div className="desk-scroll">
        <table>
          <caption>Per team, business hours{caps[0] ? ` from ${formatDeskTime(caps[0].window_from).replace('T', ' ')} to ${formatDeskTime(caps[0].window_to).replace('T', ' ')}` : ''} (illustrative sizes and bands)</caption>
          <thead><tr><th scope="col">Team</th><th scope="col">Available</th><th scope="col">Committed</th><th scope="col">Free</th><th scope="col">Utilisation</th><th scope="col">Band</th><th scope="col">Unsized intake</th></tr></thead>
          <tbody>
            {caps.map((c) => (
              <tr key={c.team}>
                <th scope="row">{c.team}</th>
                <td>{dur(c.available_min)}</td>
                <td>{dur(c.committed_min)}</td>
                <td>{c.free_min < 0 ? `−${dur(-c.free_min)}` : dur(c.free_min)}</td>
                <td>{c.utilisation_bps === null ? '—' : `${Math.floor(c.utilisation_bps / 100)}%`}</td>
                <td><span className="desk-chip">{words(c.band)}</span></td>
                <td>{c.unsized_intake}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="intake">Intake</h2>
      <RequestTable slug={ctx.slug} items={intake} names={names} caption="Submitted and needs-info requests with their first-response clock" />
    </main>
  );
}
