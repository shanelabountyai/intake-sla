import { describe, expect, it } from 'vitest';
import { compileForm, validateSubmission } from '../../src/lib/desk/forms';
import { cfg } from './helpers';

const email = cfg.forms.get('email_campaign')!;
const ok = { title: 'Spring launch email', audience_size: 120000, send_date: '2027-01-20', region: 'amer', brief: 'Announce the spring range.' };

describe('validateSubmission', () => {
  it('counts max_length in code points, not UTF-16 units', () => {
    expect(validateSubmission(email, { ...ok, title: '😀'.repeat(120) })).toEqual([]);
    expect(validateSubmission(email, { ...ok, title: '😀'.repeat(121) })).toEqual([{ key: 'title', code: 'TOO_LONG' }]);
  });
  it('treats null and "" as absent, whitespace as present, and a numeric string as WRONG_TYPE', () => {
    expect(validateSubmission(email, { ...ok, title: null, brief: '' })).toEqual([{ key: 'title', code: 'REQUIRED' }, { key: 'brief', code: 'REQUIRED' }]);
    expect(validateSubmission(email, { ...ok, title: '   ' })).toEqual([]);
    expect(validateSubmission(email, { ...ok, audience_size: '120000' })).toEqual([{ key: 'audience_size', code: 'WRONG_TYPE' }]);
    expect(validateSubmission(email, { ...ok, audience_size: 1.5 })).toEqual([{ key: 'audience_size', code: 'WRONG_TYPE' }]);
    expect(validateSubmission(email, { ...ok, landing_url: 'http://example.com' })).toEqual([{ key: 'landing_url', code: 'BAD_FORMAT' }]);
  });
  it('accepts false for a required boolean', () => {
    const lp = cfg.forms.get('landing_page')!;
    expect(validateSubmission(lp, { title: 'Spring page', launch_date: '2027-02-01', brief: 'A page.', needs_form: false })).toEqual([]);
  });
  it('sorts unknown keys by code point, after the form fields', () => {
    const out = validateSubmission(email, { ...ok, b: 1, 'Z': 1, 'é': 1, '𝔸': 1, 'ﬀ': 1 });
    expect(out.map((e) => e.key)).toEqual(['Z', 'b', 'é', 'ﬀ', '𝔸']);
  });
  it('refuses a malformed form definition', () => {
    expect(() => compileForm({ id: 'x', label: 'X', default_priority: 'normal', fields: [{ key: 'a', kind: 'enum', required: true }] })).toThrow(/FORMS_INVALID/);
    expect(() => compileForm({ id: 'x', label: 'X', default_priority: 'normal', fields: [{ key: 'a', kind: 'text', required: true }, { key: 'a', kind: 'text', required: true }] })).toThrow(/FORMS_INVALID/);
  });
});
