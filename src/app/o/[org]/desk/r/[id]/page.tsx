import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { requireOrg } from '@/core/authz/guards';
import { ActionForm } from '@/core/ui/action-form';
import { people, type RequestView, requestView } from '@/app/desk/store';
import { PRIORITIES, validateSubmission } from '@/lib/desk/forms';
import { DeskError } from '@/lib/desk/num';
import { route } from '@/lib/desk/routing';
import type { Clock } from '@/lib/desk/sla';
import * as A from '../../actions';
import { ClockText, ComputedAt, DeskNav, dur, nameOf, type Names, StateChip, StatusPill, titleOf, words } from '../../ui';

export const metadata = { title: 'Request' };

const ACTION: Record<string, (slug: string, form: FormData) => Promise<unknown>> = {
  request_info: A.requestInfo, provide_info: A.provideInfo, accept: A.acceptRequest, decline: A.declineRequest,
  start: A.startRequest, return_to_queue: A.returnToQueue, ask_requester: A.askRequester, requester_reply: A.requesterReply,
  deliver: A.deliverRequest, accept_delivery: A.acceptDelivery, reopen: A.reopenRequest, cancel: A.cancelRequest,
  set_priority: A.setPriority, reroute: A.rerouteRequest, resize: A.resizeRequest,
};
// The step forward from each state, and the two that end a request unmet.
const tone = (name: string) => (['accept', 'start', 'deliver', 'accept_delivery'].includes(name) ? 'desk-primary' : name === 'decline' || name === 'cancel' ? 'desk-danger' : undefined);
const TEXT: Record<string, string> = { request_info: 'question', ask_requester: 'question', decline: 'reason', cancel: 'reason', reopen: 'reason' };

function ClockRow({ name, c }: { name: string; c: Clock | null }) {
  if (!c) return <tr><th scope="row">{name}</th><td colSpan={5}>Not running</td></tr>;
  return (
    <tr data-clock-row={name}>
      <th scope="row">{name}</th>
      <td data-label="Status" data-clock={c.status}><StatusPill status={c.status} />{c.breached_before_stop ? ' (breached before it stopped)' : ''}</td>
      <td data-label="Used">{dur(c.elapsed_min)} of {dur(c.target_min)}</td>
      <td data-label="Remaining">{c.over_by_min > 0 ? `over by ${dur(c.over_by_min)}` : `${dur(c.remaining_min)} left`}</td>
      <td data-label="Due (desk time)">{c.due_at ? c.due_at.replace('T', ' ') : '—'}</td>
      <td data-label="Threshold">at risk from {dur(c.at_risk_threshold_min)}</td>
    </tr>
  );
}

function Choice({ name, label, options, value }: { name: string; label: string; options: readonly string[]; value?: string | null }) {
  return (
    <label>
      {label}{' '}
      <select name={name} defaultValue={value ?? ''} required>
        <option value="" disabled>Choose…</option>
        {options.map((o) => <option key={o} value={o}>{words(o)}</option>)}
      </select>
    </label>
  );
}

function EventForm({ name, v, slug }: { name: string; v: RequestView; slug: string }) {
  const req = v.replay.request;
  const queues = [...v.cfg.queueTeam].filter(([, team]) => team !== null).map(([q]) => q);
  const sizes = [...v.cfg.sizes.keys()];
  const values = (v.events[0]?.payload.values ?? {}) as Record<string, unknown>;
  const hint = name === 'accept' && req ? route(v.cfg.routing, req.type, values) : null;
  return (
    <ActionForm action={ACTION[name]!.bind(null, slug)}>
      <input type="hidden" name="requestId" value={v.id} />
      {TEXT[name] && (
        <label>
          {words(TEXT[name])}{' '}
          <textarea name={TEXT[name]} maxLength={4000} rows={2} required />
        </label>
      )}
      {name === 'accept' && (
        <>
          {hint && <p><small>Routing suggests {words(hint.queue)}{hint.matched_rule ? ` (rule ${hint.matched_rule})` : ' (default queue)'}{hint.suggested_size ? `, size ${hint.suggested_size}` : ''}. You decide.</small></p>}
          <Choice name="queue" label="Queue" options={queues} value={hint && queues.includes(hint.queue) ? hint.queue : null} />{' '}
          <Choice name="size" label="Size" options={sizes} value={hint?.suggested_size} />{' '}
          <Choice name="priority" label="Priority" options={PRIORITIES} value={req?.priority} />{' '}
        </>
      )}
      {name === 'set_priority' && <><Choice name="priority" label="Priority" options={PRIORITIES} value={req?.priority} />{' '}</>}
      {name === 'reroute' && <><Choice name="queue" label="Queue" options={queues} value={req?.queue} />{' '}</>}
      {name === 'resize' && <><Choice name="size" label="Size" options={sizes} value={req?.size} />{' '}</>}
      <button type="submit" className={tone(name)}>{words(name)}</button>
    </ActionForm>
  );
}

export default async function RequestPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const ctx = await requireOrg((await params).org);
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound(); // not a uuid: the uuid column would throw
  let v: RequestView;
  try {
    v = await requestView(ctx, id);
  } catch (e) {
    if (e instanceof DeskError) {
      return (
        <main>
          <h1>Request</h1>
          <p role="alert">This request cannot be read right now ({e.code}). The desk clock is behind its last event; try again in a minute.</p>
        </main>
      );
    }
    throw e;
  }
  const ps = await people(ctx);
  const names: Names = new Map(ps.map((p) => [p.id, p.label]));
  const req = v.replay.request;
  const team = req?.queue ? (v.cfg.queueTeam.get(req.queue) ?? null) : null;
  const assignees = ps
    .filter((p) => (p.desk.role === 'staff' || p.desk.role === 'lead') && team !== null && p.desk.team === team)
    .filter((p) => v.viewer.role !== 'staff' || p.id === v.viewer.id);
  const submit = v.events[0];
  const form = typeof submit?.payload.type === 'string' ? v.cfg.forms.get(submit.payload.type) : undefined;
  const fieldErrors = submit && submit.code !== 'OK' && form ? validateSubmission(form, (submit.payload.values ?? {}) as Record<string, unknown>) : [];

  return (
    <main>
      <DeskNav slug={ctx.slug} who={v.viewer} />
      <div className="desk-head">
        <h1>{titleOf(v)}</h1>
        <span data-state={v.replay.state ?? 'none'}><StateChip state={v.replay.state ?? 'not opened: the submit was rejected'} /></span>
        {v.clocks.first_response && <span>First response: <ClockText c={v.clocks.first_response} /></span>}
        {v.clocks.resolution && <span>Resolution: <ClockText c={v.clocks.resolution} /></span>}
      </div>
      <ComputedAt at={v.now} />

      {fieldErrors.length > 0 && (
        <section>
          <h2>Why the submit was rejected</h2>
          <ul>{fieldErrors.map((e) => <li key={e.key}>{words(e.key)}: {words(e.code.toLowerCase())}</li>)}</ul>
        </section>
      )}

      <div className="desk-columns">
        <div>
          {form && (
            <section aria-label="What was asked" className="desk-panel">
              <h2>What was asked</h2>
              <dl className="desk-facts">
                {form.fields.map((f) => {
                  const x = (submit?.payload.values as Record<string, unknown> | undefined)?.[f.key];
                  return (
                    <Fragment key={f.key}>
                      <dt>{words(f.key)}</dt>
                      <dd style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x === undefined || x === null || x === '' ? '—' : typeof x === 'boolean' ? (x ? 'yes' : 'no') : f.kind === 'enum' ? words(String(x)) : String(x)}</dd>
                    </Fragment>
                  );
                })}
              </dl>
            </section>
          )}

          <h2>What you can do</h2>
          {v.may.length === 0 ? (
            <p>Nothing: no event is open to you on this request now.</p>
          ) : (
            v.may.map((name) => (
              <section key={name} aria-label={words(name)} className="desk-panel">
                <h3>{words(name)}</h3>
                {name === 'start' ? (
                  <ActionForm action={A.startRequest.bind(null, ctx.slug)}>
                    <input type="hidden" name="requestId" value={v.id} />
                    {assignees.length ? (
                      <label>
                        Assignee{' '}
                        <select name="assignee" required defaultValue={assignees.length === 1 ? assignees[0]!.id : ''}>
                          <option value="" disabled>Choose…</option>
                          {assignees.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                      </label>
                    ) : (
                      <p>No one on this queue’s team can take it.</p>
                    )}{' '}
                    <button type="submit" className="desk-primary" disabled={!assignees.length}>start</button>
                  </ActionForm>
                ) : (
                  <EventForm name={name} v={v} slug={ctx.slug} />
                )}
              </section>
            ))
          )}

          <h2>Event log</h2>
          <div className="desk-scroll">
            <table>
              <caption>Every event is kept, including ones the desk rejected; only an OK event changes the request.</caption>
              <thead><tr><th scope="col">#</th><th scope="col">When (desk time)</th><th scope="col">Event</th><th scope="col">By</th><th scope="col">Result</th><th scope="col">Detail</th></tr></thead>
              <tbody>
                {v.events.map((e) => (
                  <tr key={e.seq} data-code={e.code}>
                    <td>{e.seq}</td>
                    <td>{e.at.replace('T', ' ')}</td>
                    <td>{words(e.name)}</td>
                    <td>{nameOf(names, e.actor.id)} ({words(e.actor.role)})</td>
                    <td>{e.code === 'OK' ? e.code : <span className="desk-chip desk-code-bad">{e.code}</span>}</td>
                    <td>{['question', 'reason', 'queue', 'size', 'priority'].filter((k) => typeof e.payload[k] === 'string').map((k) => `${words(k)}: ${String(e.payload[k])}`).join('; ')}{e.payload.assignee ? `assignee: ${nameOf(names, (e.payload.assignee as { id: string }).id)}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <div className="desk-panel">
              <dl className="desk-facts">
                <dt>Form</dt><dd>{form?.label ?? words(String(submit?.payload.type ?? '—'))}</dd>
                <dt>Requester</dt><dd>{nameOf(names, v.requesterId)}</dd>
                <dt>Priority</dt><dd>{words(req?.priority)}</dd>
                <dt>Queue</dt><dd>{words(req?.queue)}{team ? ` (team ${team})` : ''}</dd>
                <dt>Size</dt><dd>{req?.size ?? '—'}</dd>
                <dt>Assignee</dt><dd>{nameOf(names, req?.assignee)}</dd>
                <dt>Age</dt><dd>{v.age ? `${dur(v.age.age_min)} (${words(v.age.bucket)})` : '—'}</dd>
              </dl>
          </div>

          <h2>SLA clocks</h2>
          <div className="desk-scroll">
            <table className="desk-stack" aria-label="SLA clocks">
              <thead><tr><th scope="col">Clock</th><th scope="col">Status</th><th scope="col">Used</th><th scope="col">Remaining</th><th scope="col">Due (desk time)</th><th scope="col">Threshold</th></tr></thead>
              <tbody>
                <ClockRow name="First response" c={v.clocks.first_response} />
                <ClockRow name="Resolution" c={v.clocks.resolution} />
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
