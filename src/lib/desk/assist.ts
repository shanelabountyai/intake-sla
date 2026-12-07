// The AI assist, behind a fake (PRD section 13). This repository ships one ModelPort, FakeModel: deterministic,
// driven by a keyword table held as data. Code checks every output; the assist only drafts and never decides.
import type { DeskConfig } from './config';
import { codePointLength } from './forms';

export interface Classification { type: string | null; matched: string[] }
export interface ModelPort {
  classify(text: string): Classification;
  draftBrief(type: string, text: string): string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole word or phrase, case-insensitive: not preceded or followed by a letter or digit; words split by whitespace. */
export function keywordPattern(keyword: string): RegExp {
  const words = keyword.trim().split(/\s+/u).map(escape).join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, 'iu');
}

const fill = (template: string, text: string) => template.split('{text}').join(text);

export class FakeModel implements ModelPort {
  private readonly table: readonly { type: string; patterns: readonly [string, RegExp][] }[];
  constructor(private readonly cfg: DeskConfig) {
    this.table = cfg.keywords.map((k) => ({ type: k.type, patterns: k.keywords.map((w) => [w, keywordPattern(w)] as [string, RegExp]) }));
  }
  classify(text: string): Classification {
    let best: Classification = { type: null, matched: [] };
    for (const { type, patterns } of this.table) {
      const matched = patterns.filter(([, re]) => re.test(text)).map(([w]) => w);
      if (matched.length > best.matched.length) best = { type, matched }; // strict: a tie keeps the type listed first
    }
    return best;
  }
  draftBrief(_type: string, text: string): string {
    return fill(this.cfg.assist.fake_brief_template, text);
  }
}

export interface Suggestion { type: string | null; matched: string[]; fallback: boolean }
export interface Draft { brief: string; fallback: boolean }

/** A suggested form type, checked by code. Off, a failing port, an unknown type or no hit all give the plain form. */
export function suggestType(cfg: DeskConfig, port: ModelPort | null, text: string): Suggestion {
  const plain: Suggestion = { type: null, matched: [], fallback: true };
  if (!port) return plain;
  let out: Classification;
  try {
    out = port.classify(text);
  } catch {
    return plain;
  }
  if (!out || typeof out.type !== 'string' || !cfg.forms.has(out.type) || !Array.isArray(out.matched)) return plain;
  return { type: out.type, matched: [...out.matched], fallback: false };
}

/** A drafted brief that fits the form's `brief` field, or the fixed template with the requester's own text. */
export function draftBrief(cfg: DeskConfig, port: ModelPort | null, type: string, text: string): Draft {
  const field = cfg.forms.get(type)?.fields.find((f) => f.key === 'brief');
  const max = field?.max_length ?? Number.MAX_SAFE_INTEGER;
  if (port) {
    try {
      const brief = port.draftBrief(type, text);
      if (typeof brief === 'string' && brief.trim() !== '' && codePointLength(brief) <= max) return { brief, fallback: false };
    } catch {
      // fall through to the template
    }
  }
  const full = fill(cfg.assist.fallback_brief_template, text);
  return { brief: [...full].slice(0, max).join(''), fallback: true };
}
