import Link from 'next/link';
import type { ListItem, RequestView } from '@/app/desk/store';
import type { Actor } from '@/lib/desk/lifecycle';
import type { Clock } from '@/lib/desk/sla';

// Shared pieces of the desk pages. Nothing here computes a clock: every number comes from the store's views.

export const words = (s: string | null | undefined) => (s ? s.replaceAll('_', ' ') : '—');

/** Whole business minutes as hours and minutes. */
export const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min}m`);

export const titleOf = (v: RequestView) => {
  const values = v.events[0]?.payload.values as Record<string, unknown> | undefined;
  return typeof values?.title === 'string' ? values.title : `(untitled ${words(v.replay.request?.type ?? String(v.events[0]?.payload.type ?? 'request'))})`;
};

// The glyph and colour add to the word; neither replaces it.
const GLYPH: Record<string, string> = { on_track: '●', at_risk: '◐', paused: '❚❚', breached: '▲', met: '✓', missed: '✕' };
export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`desk-pill desk-s-${status}`}>
      <span aria-hidden="true">{GLYPH[status] ?? '–'} </span>
      {words(status)}
    </span>
  );
}

const TERMINAL_STATES = ['closed', 'declined', 'cancelled'];
export function StateChip({ state }: { state: string }) {
  return <span className={TERMINAL_STATES.includes(state) ? 'desk-chip desk-muted' : 'desk-chip'}>{words(state)}</span>;
}

export function ClockText({ c }: { c: Clock | null }) {
  if (!c) return <>—</>;
  const detail = c.status === 'breached' || c.status === 'missed' ? `over by ${dur(c.over_by_min)}` : c.status === 'met' || c.status === 'cancelled' ? `${dur(c.elapsed_min)} used` : `${dur(c.remaining_min)} left`;
  return (
    <span data-clock={c.status}>
      <StatusPill status={c.status} /> {detail}
    </span>
  );
}

/** The desk time a page was computed at (Phase 3 decision 1 a): a reader, or an e2e spec, can check against it. */
export function ComputedAt({ at }: { at: string | undefined }) {
  return at ? <p className="desk-note">Computed at desk time <time data-desk-now={at}>{at.replace('T', ' ')}</time> · business minutes only</p> : null;
}

export type Names = ReadonlyMap<string, string>;
export const nameOf = (names: Names, id: string | null | undefined) => (id ? (names.get(id) ?? 'a former member') : '—');

export function RequestTable({ slug, items, names, caption }: { slug: string; items: ListItem[]; names: Names; caption: string }) {
  if (items.length === 0) return <p>{caption}: nothing here.</p>;
  return (
    <div className="desk-scroll">
      <table className="desk-requests">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">State</th>
            <th scope="col">Priority</th>
            <th scope="col">Queue</th>
            <th scope="col">Team</th>
            <th scope="col">Assignee</th>
            <th scope="col">First response</th>
            <th scope="col">Resolution</th>
            <th scope="col">Age</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, view: v, error }) => (
            <tr key={id}>
              <td><Link href={`/o/${slug}/desk/r/${id}`}>{v ? titleOf(v) : 'Request'}</Link>{v && <><br /><small className="desk-muted">{words(v.replay.request?.type)} · {nameOf(names, v.requesterId)}</small></>}</td>
              {v ? (
                <>
                  <td data-label="State"><StateChip state={v.replay.state ?? 'not opened'} /></td>
                  <td data-label="Priority">{words(v.replay.request?.priority)}</td>
                  <td data-label="Queue">{words(v.replay.request?.queue)}</td>
                  <td data-label="Team">{(v.replay.request?.queue && v.cfg.queueTeam.get(v.replay.request.queue)) || '—'}</td>
                  <td data-label="Assignee">{nameOf(names, v.replay.request?.assignee)}</td>
                  <td data-label="First response"><ClockText c={v.clocks.first_response} /></td>
                  <td data-label="Resolution"><ClockText c={v.clocks.resolution} /></td>
                  <td data-label="Age">{v.age ? `${words(v.age.bucket)} (${dur(v.age.age_min)})` : '—'}</td>
                </>
              ) : (
                <td colSpan={8} role="alert">Cannot be read at this time ({error}). The desk clock may be behind this request’s last event.</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DESK: Record<string, readonly string[]> = { triage: ['triager', 'manager'], team: ['staff', 'lead', 'manager'], manage: ['manager'] };
export const mayView = (who: Actor, page: keyof typeof DESK) => DESK[page]!.includes(who.role);

const TABS = [
  ['', 'My requests', null],
  ['new', 'New request', null],
  ['triage', 'Triage', 'triage'],
  ['team', 'Team queue', 'team'],
  ['manage', 'Manager views', 'manage'],
  ['config', 'Configuration', 'manage'],
  ['people', 'People', 'manage'],
] as const;

export function DeskNav({ slug, who, current }: { slug: string; who: Actor; current?: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Desk" className="desk-tabs">
      {TABS.filter(([, , need]) => need === null || mayView(who, need)).map(([path, label]) => (
        <Link key={path} href={`/o/${slug}/desk${path ? `/${path}` : ''}`} aria-current={path === current ? 'page' : undefined}>{label}</Link>
      ))}
      <span className="desk-chip desk-role">on the desk as: {words(who.role)}{who.team ? `, ${who.team}` : ''}</span>
    </nav>
  );
}
