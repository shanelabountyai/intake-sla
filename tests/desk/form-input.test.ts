import { describe, expect, it } from 'vitest';
import { valuesFrom } from '@/app/desk/form-input';
import { compileForm, validateSubmission } from '@/lib/desk/forms';
import emailCampaign from '../../config/desk/forms/email_campaign.json';

const form = compileForm(emailCampaign);

describe('valuesFrom (Phase 3 decision 2a)', () => {
  it('reads f.<key> inputs by the form definition: integers, absent empties, unknown names dropped', () => {
    const v = valuesFrom(form, { 'f.title': 'Spring', 'f.audience_size': '120000', 'f.send_date': '2027-01-20', 'f.region': 'amer', 'f.brief': 'Hi', 'f.landing_url': '', 'f.extra': 'x', type: 'email_campaign' });
    expect(v).toEqual({ title: 'Spring', audience_size: 120000, send_date: '2027-01-20', region: 'amer', brief: 'Hi' });
    expect(validateSubmission(form, v)).toEqual([]);
  });
  it('leaves a value it cannot read as typed for the engine to reject', () => {
    const v = valuesFrom(form, { 'f.audience_size': '12.5', 'f.title': '   ' });
    expect(v).toEqual({ audience_size: '12.5' });
    expect(validateSubmission(form, v).map((e) => e.code)).toContain('WRONG_TYPE');
  });
  it('booleans arrive as "true"/"false" from a select', () => {
    const f = compileForm({ id: 'x', label: 'X', default_priority: 'normal', fields: [{ key: 'b', kind: 'boolean', required: true }] });
    expect(valuesFrom(f, { 'f.b': 'false' })).toEqual({ b: false });
    expect(valuesFrom(f, { 'f.b': 'true' })).toEqual({ b: true });
  });
});
