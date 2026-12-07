/* eslint-disable @typescript-eslint/no-explicit-any -- untyped JSON fixtures and config documents */
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/lib/desk/config';
import { route } from '../../src/lib/desk/routing';
import { cfg, clone, docs } from './helpers';

const withRules = (rules: unknown[]) => () => loadConfig({ ...docs, routing: { default_queue: 'intake-triage', rules } });
const t = (type: string) => ({ left: 'type', op: 'eq', right: type });

describe('routing configuration', () => {
  it('refuses an unknown queue, form type, field, or size', () => {
    expect(withRules([{ id: 'A', when: [t('email_campaign')], queue: 'nowhere' }])).toThrow(/RULES_INVALID/);
    expect(withRules([{ id: 'A', when: [t('fax_blast')], queue: 'web' }])).toThrow(/RULES_INVALID/);
    expect(withRules([{ id: 'A', when: [t('landing_page'), { left: 'field.region', op: 'eq', right: 'emea' }], queue: 'web' }])).toThrow(/RULES_INVALID/);
    expect(withRules([{ id: 'A', when: [t('landing_page')], queue: 'web', suggested_size: 'XXL' }])).toThrow(/RULES_INVALID/);
  });
  it('refuses gte or lte on a field that is not an integer', () => {
    expect(withRules([{ id: 'A', when: [t('email_campaign'), { left: 'field.title', op: 'gte', right: 3 }], queue: 'web' }])).toThrow(/RULES_INVALID/);
  });
  it('a field defined by any matchable type is enough; with no type condition every type is matchable', () => {
    expect(withRules([{ id: 'A', when: [{ left: 'field.region', op: 'exists' }], queue: 'events' }])).not.toThrow();
  });
});

describe('route', () => {
  it('exists is false for an absent, null or empty field', () => {
    const c = loadConfig({ ...docs, routing: { default_queue: 'intake-triage', rules: [{ id: 'A', when: [{ left: 'field.landing_url', op: 'exists' }], queue: 'web' }] } });
    expect(route(c.routing, 'email_campaign', {}).queue).toBe('intake-triage');
    expect(route(c.routing, 'email_campaign', { landing_url: '' }).queue).toBe('intake-triage');
    expect(route(c.routing, 'email_campaign', { landing_url: 'https://example.com' }).queue).toBe('web');
  });
  it('gte on a non-integer value is false', () => {
    expect(route(cfg.routing, 'email_campaign', { audience_size: '100000' }).matched_rule).toBe('RR-04');
  });
  it('rule order is configuration: reversing it changes the result', () => {
    const r = clone(docs.routing as any);
    r.rules.reverse();
    const c = loadConfig({ ...docs, routing: r });
    expect(route(c.routing, 'event_support', { region: 'emea' }).matched_rule).toBe('RR-02');
  });
});
