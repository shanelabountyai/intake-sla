import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { ActionForm } from '@/core/ui/action-form';
import { configHistory, deskConfig, KINDS, type Kind } from '@/app/desk/config-store';
import { deskIdentity } from '@/app/desk/store';
import { uploadConfig } from '../actions';
import { requireDeskRole } from '../guard';
import { DeskNav, words } from '../ui';

export const metadata = { title: 'Configuration' };

// PHASE-3-PLAN 3.7, decision 3 (a): each kind's current version and history, and a whole-document upload checked
// against the rest of the set. A new version applies to new requests only (D-039, D-043).
export default async function Config({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ kind?: string }> }) {
  const ctx = await requireOrg((await params).org);
  const who = await deskIdentity(ctx);
  requireDeskRole(who, 'manage');
  const { versions } = await deskConfig(ctx);
  const sp = await searchParams;
  const kind = (KINDS as readonly string[]).includes(sp.kind ?? '') ? (sp.kind as Kind) : null;
  const history = kind ? await configHistory(ctx, kind) : [];
  const base = `/o/${ctx.slug}/desk/config`;
  return (
    <main>
      <DeskNav slug={ctx.slug} who={who} current="config" />
      <h1>Configuration</h1>
      <p>Rules are data. The shipped values are illustrative. A change makes a new version: requests already submitted keep the versions they were submitted under.</p>
      <ul className="desk-kinds">
        {KINDS.map((k) => (
          <li key={k}>
            <Link href={`${base}?kind=${k}`} aria-current={k === kind ? 'page' : undefined}>{words(k)}</Link> <span className="desk-chip">version {versions[k]}</span>
          </li>
        ))}
      </ul>
      {kind && (
        <section>
          <h2>{words(kind)}</h2>
          <h3>Upload a new version</h3>
          <ActionForm action={uploadConfig.bind(null, ctx.slug)}>
            <input type="hidden" name="kind" value={kind} />
            <label htmlFor="doc">The whole JSON document{kind === 'forms' ? ' (an array of every form)' : ''}</label>
            <br />
            <textarea id="doc" name="doc" rows={16} className="desk-doc" defaultValue={JSON.stringify(history[0]?.doc ?? null, null, 2)} required />
            <br />
            <button type="submit" className="desk-primary">Save as version {versions[kind] + 1}</button>
          </ActionForm>
          <h3>History</h3>
          {history.map((h) => (
            <details key={h.version} open={h.version === history[0]?.version}>
              <summary>Version {h.version}, {h.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC{h.createdById ? '' : ' (shipped default)'}</summary>
              <pre className="desk-doc">{JSON.stringify(h.doc, null, 2)}</pre>
            </details>
          ))}
        </section>
      )}
    </main>
  );
}
