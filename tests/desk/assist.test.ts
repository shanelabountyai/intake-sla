import { describe, expect, it } from 'vitest';
import { FakeModel, type ModelPort, draftBrief, keywordPattern, suggestType } from '../../src/lib/desk/assist';
import { codePointLength } from '../../src/lib/desk/forms';
import { cfg } from './helpers';

const fake = new FakeModel(cfg);
const broken: ModelPort = { classify: () => { throw new Error('down'); }, draftBrief: () => { throw new Error('down'); } };
const liar: ModelPort = { classify: () => ({ type: 'fax_blast', matched: ['fax'] }), draftBrief: () => 'x'.repeat(4001) };

describe('fake classification', () => {
  it('matches whole words and phrases only, across any whitespace, case-insensitively', () => {
    expect(keywordPattern('list').test('Lisbon')).toBe(false);
    expect(keywordPattern('list').test('listing')).toBe(false);
    expect(keywordPattern('list').test('the LIST, please')).toBe(true);
    expect(keywordPattern('landing page').test('a landing\n\t page')).toBe(true);
    expect(keywordPattern('landing page').test('landingpage')).toBe(false);
    expect(keywordPattern('event').test('event2')).toBe(false);
    expect(keywordPattern('event').test('évent')).toBe(false);
  });
  it('a keyword counts once; a tie goes to the type listed first', () => {
    expect(fake.classify('email email email')).toEqual({ type: 'email_campaign', matched: ['email'] });
    expect(fake.classify('a newsletter with a banner')).toEqual({ type: 'email_campaign', matched: ['newsletter'] });
  });
});

describe('code checks the output', () => {
  it('assist off, a failing port, or an unknown type all give the plain form', () => {
    expect(suggestType(cfg, null, 'email').fallback).toBe(true);
    expect(suggestType(cfg, broken, 'email').fallback).toBe(true);
    expect(suggestType(cfg, liar, 'email')).toEqual({ type: null, matched: [], fallback: true });
  });
  it('a drafted brief that does not fit is replaced by the template with the requester text', () => {
    expect(draftBrief(cfg, fake, 'email_campaign', 'Spring sale').fallback).toBe(false);
    const d = draftBrief(cfg, liar, 'email_campaign', 'Spring sale');
    expect(d.fallback).toBe(true);
    expect(d.brief).toContain('Spring sale');
    expect(draftBrief(cfg, broken, 'email_campaign', 'Spring sale').fallback).toBe(true);
  });
  it('the fallback itself is cut to the field limit', () => {
    expect(codePointLength(draftBrief(cfg, null, 'email_campaign', '😀'.repeat(5000)).brief)).toBe(4000);
  });
});
