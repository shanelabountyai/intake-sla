'use client';
import { useActionState, useSyncExternalStore } from 'react';
import type { FieldDef, FieldError } from '@/lib/desk/forms';

// The submit form (D-045): unlike the template's ActionForm, it keeps what was typed when the server finds a field
// error, and shows each error next to its field. Nothing was written when it does.
type State = { error?: string; fieldErrors?: FieldError[]; raw?: Record<string, string> } | null;
const words = (s: string) => s.replaceAll('_', ' ');
const MESSAGE: Record<string, string> = {
  REQUIRED: 'is required', WRONG_TYPE: 'is not the right kind of value', TOO_LONG: 'is too long', OUT_OF_RANGE: 'is out of range',
  NOT_IN_ENUM: 'is not one of the choices', BAD_FORMAT: 'is not in the right format', UNKNOWN_FIELD: 'is not on this form',
};

function Input({ f, value, invalid }: { f: FieldDef; value?: string; invalid: boolean }) {
  const name = `f.${f.key}`;
  const common = { name, id: name, required: f.required, defaultValue: value, 'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? `${name}-err` : undefined };
  switch (f.kind) {
    case 'long_text':
      return <textarea {...common} maxLength={f.max_length} rows={6} />;
    case 'enum':
      return (
        <select {...common} defaultValue={value ?? ''}>
          <option value="">Choose…</option>
          {f.options!.map((o) => <option key={o} value={o}>{words(o)}</option>)}
        </select>
      );
    case 'boolean':
      return (
        <select {...common} defaultValue={value ?? ''}>
          <option value="">Choose…</option>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      );
    case 'integer':
      return <input {...common} type="number" step={1} min={f.min} max={f.max} inputMode="numeric" />;
    case 'date':
      return <input {...common} type="date" />;
    case 'url':
      return <input {...common} type="url" />;
    default:
      return <input {...common} type="text" maxLength={f.max_length} />;
  }
}

// D-063: false in the server render and during hydration, true once React has attached. The fields stay disabled until
// then, so nothing typed before hydration can be dropped or swapped for the prefill (a person on a slow load, or
// Playwright, which waits for an enabled field before it fills one). The form needs JavaScript to submit anyway.
const noSubscribe = () => () => {};
const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);

export function SubmitForm({ action, type, fields, initial }: { action: (form: FormData) => Promise<State | undefined>; type: string; fields: FieldDef[]; initial: Record<string, string> }) {
  const [state, submit, pending] = useActionState(async (_: State, form: FormData) => (await action(form)) ?? null, null);
  const hydrated = useHydrated();
  const raw = state?.raw ?? initial;
  const errs = new Map((state?.fieldErrors ?? []).map((e) => [e.key, e.code]));
  return (
    <form action={submit}>
      {state?.error && <p role="alert">{state.error}</p>}
      <fieldset key={JSON.stringify(raw)} disabled={pending || !hydrated}>
        <input type="hidden" name="type" value={type} />
        {fields.map((f) => (
          <p key={f.key}>
            <label htmlFor={`f.${f.key}`}>
              {words(f.key)}
              {f.required ? ' (required)' : ' (optional)'}
            </label>
            <br />
            <Input f={f} value={raw[`f.${f.key}`]} invalid={errs.has(f.key)} />
            {errs.has(f.key) && <><br /><span id={`f.${f.key}-err`} className="desk-error">{words(f.key)} {MESSAGE[errs.get(f.key)!] ?? errs.get(f.key)}</span></>}
          </p>
        ))}
        <button type="submit" className="desk-primary">Submit request</button>
      </fieldset>
    </form>
  );
}
