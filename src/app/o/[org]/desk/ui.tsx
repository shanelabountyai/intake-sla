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

export function ClockText({ c }: { c: Clock | null }) {
  if (!c) return <>—</>;
  const detail = c.status === 'breached' || c.status === 'missed' ? `over by ${dur(c.over_by_min)}` : c.status === 'met' || c.status === 'cancelled' ? `${dur(c.elapsed_min)} used` : `${dur(c.remaining_min)} left`;
  return (
    <span data-clock={c.status}>
      <strong>{words(c.status)}</strong>, {detail}
    </span>
  );
}

/** The desk time a page was computed at (Phase 3 decision 1 a): a reader, or an e2e spec, can check against it. */
export function ComputedAt({ at }: { at: string | undefined }) {
  return at ? <p><small>Computed at desk time <time data-desk-now={at}>{at.replace('T', ' ')}</time>. Clocks count business minutes only.</small></p> : null;
}

export type Names = ReadonlyMap<string, string>;
export const nameOf = (names: Names, id: string | null | undefined) => (id ? (names.get(id) ?? 'a former member') : '—');

export function RequestTable({ slug, items, names, caption }: { slug: string; items: ListItem[]; names: Names; caption: string }) {
  if (items.length === 0) return <p>{caption}: nothing here.</p>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">State</th>
            <th scope="col">Priority</th>
            <th scope="col">Queue</th>
            <th scope="col">Assignee</th>
            <th scope="col">First response</th>
            <th scope="col">Resolution</th>
            <th scope="col">Age</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, view: v, error }) => (
            <tr key={id}>
              <td><Link href={`/o/${slug}/desk/r/${id}`}>{v ? titleOf(v) : 'Request'}</Link>{v && <><br /><small>{words(v.replay.request?.type)} · {nameOf(names, v.requesterId)}</small></>}</td>
              {v ? (
                <>
                  <td>{words(v.replay.state ?? 'not opened')}</td>
                  <td>{words(v.replay.request?.priority)}</td>
                  <td>{words(v.replay.request?.queue)}</td>
                  <td>{nameOf(names, v.replay.request?.assignee)}</td>
                  <td><ClockText c={v.clocks.first_response} /></td>
                  <td><ClockText c={v.clocks.resolution} /></td>
                  <td>{v.age ? `${words(v.age.bucket)} (${dur(v.age.age_min)})` : '—'}</td>
                </>
              ) : (
                <td colSpan={7} role="alert">Cannot be read at this time ({error}). The desk clock may be behind this request’s last event.</td>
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

export function DeskNav({ slug, who }: { slug: string; who: Actor }) {
  const b = `/o/${slug}/desk`;
  return (
    <nav aria-label="Desk">
      <Link href={b}>My requests</Link> · <Link href={`${b}/new`}>New request</Link>
      {mayView(who, 'triage') && <> · <Link href={`${b}/triage`}>Triage</Link></>}
      {mayView(who, 'team') && <> · <Link href={`${b}/team`}>Team queue</Link></>}
      {mayView(who, 'manage') && <> · <Link href={`${b}/manage`}>Manager views</Link> · <Link href={`${b}/config`}>Configuration</Link> · <Link href={`${b}/people`}>People</Link></>}
      {' '}<small>(you are on the desk as: {words(who.role)}{who.team ? `, ${who.team}` : ''})</small>
    </nav>
  );
}
