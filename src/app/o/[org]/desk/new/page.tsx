import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { env } from '@/core/env';
import { deskConfig } from '@/app/desk/config-store';
import { deskIdentity } from '@/app/desk/store';
import { draftBrief, FakeModel, suggestType } from '@/lib/desk/assist';
import { submitRequest } from '../actions';
import { SubmitForm } from './form';
import { DeskNav } from '../ui';

export const metadata = { title: 'New request' };

// PHASE-3-PLAN 3.2. The assist runs on FakeModel (a keyword table), never a live model (CLAUDE.md honesty rule 5); it
// only drafts: the requester picks the form and edits the brief, and code validates what is sent.

export default async function NewRequest({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ type?: string; text?: string }> }) {
  const ctx = await requireOrg((await params).org);
  const sp = await searchParams;
  const [{ cfg }, who] = await Promise.all([deskConfig(ctx), deskIdentity(ctx)]);
  const port = env.AI_ENABLED === '0' ? null : new FakeModel(cfg);
  const text = (sp.text ?? '').slice(0, 2000);
  const form = sp.type ? cfg.forms.get(sp.type) : undefined;
  const base = `/o/${ctx.slug}/desk/new`;

  if (!form) {
    const s = text ? suggestType(cfg, port, text) : null;
    return (
      <main>
        <DeskNav slug={ctx.slug} who={who} current="new" />
        <h1>New request</h1>
        <h2>Pick a form</h2>
        <ul>
          {[...cfg.forms.values()].map((f) => (
            <li key={f.id}><Link href={`${base}?type=${encodeURIComponent(f.id)}${text ? `&text=${encodeURIComponent(text)}` : ''}`}>{f.label}</Link></li>
          ))}
        </ul>
        <h2>Not sure which form?</h2>
        {port ? (
          <form method="get" action={base}>
            <label htmlFor="text">Describe what you need in a sentence or two</label>
            <br />
            <textarea id="text" name="text" defaultValue={text} maxLength={2000} rows={3} />
            <br />
            <button type="submit">Suggest a form</button>
          </form>
        ) : (
          <p>The assist is turned off (AI_ENABLED=0). Pick a form above.</p>
        )}
        {s && (
          <section aria-live="polite" className={s.type ? 'desk-fake' : undefined}>
            {s.type ? (
              <p>
                <strong>Draft from a fake model</strong> (a keyword table, not an AI model): this reads like{' '}
                <Link href={`${base}?type=${encodeURIComponent(s.type)}&text=${encodeURIComponent(text)}`}>{cfg.forms.get(s.type)!.label}</Link>, matched on “{s.matched.join('”, “')}”. You choose.
              </p>
            ) : (
              <p>No suggestion for that text. Pick a form above.</p>
            )}
          </section>
        )}
      </main>
    );
  }

  const draft = text ? draftBrief(cfg, port, form.id, text) : null;
  return (
    <main>
      <DeskNav slug={ctx.slug} who={who} current="new" />
      <h1>New request: {form.label}</h1>
      <p><Link href={base}>Pick a different form</Link></p>
      {draft && (
        <p role="note" className="desk-fake">
          <strong>{draft.fallback ? 'Draft from a template' : 'Draft from a fake model'}</strong>.{' '}
          The brief below is prefilled {draft.fallback ? 'from a fixed template with your own words' : 'by a fake model (a template, not an AI model)'}. Edit it before you submit.
        </p>
      )}
      <SubmitForm action={submitRequest.bind(null, ctx.slug)} type={form.id} fields={form.fields} initial={draft ? { 'f.brief': draft.brief } : {}} />
    </main>
  );
}
