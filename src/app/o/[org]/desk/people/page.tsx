import { requireOrg } from '@/core/authz/guards';
import { ActionForm } from '@/core/ui/action-form';
import { deskConfig } from '@/app/desk/config-store';
import { people } from '@/app/desk/store';
import { addTimeOff, removeTimeOff, setDeskProfile } from '../actions';
import { requireDeskRole } from '../guard';
import { DeskNav, words } from '../ui';

export const metadata = { title: 'People' };

const ROLES = ['requester', 'staff', 'triager', 'lead', 'manager'] as const;

// PHASE-3-PLAN 3.7: desk profiles and time off, for the capacity view (PRD 9) and who may do what (PRD 12). The
// template role is the floor: a desk role it does not allow is shown, and grants nothing.
export default async function People({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const [ps, { cfg }] = await Promise.all([people(ctx), deskConfig(ctx)]);
  const me = ps.find((p) => p.id === ctx.userId)!;
  requireDeskRole(me.desk, 'manage');
  const teams = [...new Set([...cfg.queueTeam.values()].filter((t): t is string => t !== null))].sort();
  const bind = <A extends unknown[], R>(fn: (slug: string, ...a: A) => R) => fn.bind(null, ctx.slug);
  return (
    <main>
      <DeskNav slug={ctx.slug} who={me.desk} current="people" />
      <h1>People</h1>
      <p>Time off is in desk time, YYYY-MM-DDTHH:MM, start included and end excluded.</p>
      {ps.map((p) => (
        <section key={p.id} aria-label={p.label} className="desk-panel">
          <h2>{p.label}</h2>
          <p>Org role: {p.templateRole}. On the desk now: {words(p.desk.role)}{p.desk.team ? `, ${p.desk.team}` : ''}.</p>
          <ActionForm action={bind(setDeskProfile)}>
            <input type="hidden" name="member" value={p.id} />
            <label>Desk role <select name="role" defaultValue={p.desk.role}>{ROLES.map((r) => <option key={r} value={r}>{words(r)}</option>)}</select></label>{' '}
            <label>Team (staff and leads) <select name="team" defaultValue={p.desk.team ?? ''}><option value="">None</option>{teams.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>{' '}
            <label>Desk share % <input name="allocationPct" type="number" min={0} max={100} step={1} defaultValue={Math.floor(p.allocationBps / 100)} className="desk-short" /></label>{' '}
            <button type="submit">Save</button>
          </ActionForm>
          {p.timeOff.length > 0 && (
            <ul>
              {p.timeOff.map((t) => (
                <li key={t.id}>
                  {t.fromAt.replace('T', ' ')} to {t.toAt.replace('T', ' ')}
                  <ActionForm action={bind(removeTimeOff)}>
                    <input type="hidden" name="id" value={t.id} />
                    <button type="submit">Remove</button>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={bind(addTimeOff)}>
            <input type="hidden" name="member" value={p.id} />
            <label>Away from <input name="fromAt" placeholder="2027-01-04T09:00" pattern="\d{4}-\d{2}-\d{2}T\d{2}:\d{2}" required /></label>{' '}
            <label>to <input name="toAt" placeholder="2027-01-05T17:00" pattern="\d{4}-\d{2}-\d{2}T\d{2}:\d{2}" required /></label>{' '}
            <button type="submit">Add time off</button>
          </ActionForm>
        </section>
      ))}
    </main>
  );
}
