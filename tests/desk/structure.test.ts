import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { orgTables } from '../../scripts/rls-policies';

// PHASE-2-PLAN 2.3. Design rule 3 (nothing derived is stored) and rule 4 (only the lifecycle store writes the log),
// read from the source, so a later change that breaks either fails here before any database is involved.
const schema = readFileSync('prisma/schema/intake.prisma', 'utf8');
const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name = '', body = '']) => ({
  name,
  fields: body.split('\n').map((l) => /^\s*(\w+)\s+\S/.exec(l)?.[1]).filter((f): f is string => !!f),
}));
const DERIVED = /due|deadline|status|state|elapsed|breach|priority|remaining|overdue|aging|age/i;

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []));

describe('intake schema (design rule 3)', () => {
  it('has the five Phase 2 models', () => expect(models.map((m) => m.name)).toEqual(['DeskProfile', 'TimeOff', 'DeskConfigVersion', 'Request', 'RequestEvent']));

  it('has no column whose name says it holds a derived value', () => {
    const hits = models.flatMap((m) => m.fields.filter((f) => DERIVED.test(f)).map((f) => `${m.name}.${f}`));
    expect(hits).toEqual([]);
  });

  it('the scan sees a derived column when one is there (control)', () => {
    expect(['dueAt', 'clockStatus', 'state', 'elapsedMin', 'priority'].filter((f) => DERIVED.test(f))).toHaveLength(5);
  });

  it('every intake model has a required orgId and a generated RLS policy', () => {
    const intake = orgTables().filter((t) => models.some((m) => m.name === t.model));
    expect(intake.map((t) => [t.model, t.nullable])).toEqual(models.map((m) => [m.name, false]));
    const policies = readdirSync('prisma/migrations')
      .filter((d) => d.includes('rls_policies'))
      .map((d) => readFileSync(`prisma/migrations/${d}/migration.sql`, 'utf8'))
      .join('\n');
    for (const t of intake) expect(policies).toContain(`CREATE POLICY org_isolation ON "${t.table}"`);
  });
});

describe('the event log has one writer (rule 4)', () => {
  it('only src/app/desk/store.ts writes RequestEvent', () => {
    const write = /requestEvent\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\b|(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"RequestEvent"/i;
    const writers = walk('src').filter((f) => !f.startsWith('src/generated/') && write.test(readFileSync(f, 'utf8'))); // the Prisma client is generated
    expect(writers).toEqual(['src/app/desk/store.ts']);
  });

  it('the store never updates or deletes an event', () => {
    expect(readFileSync('src/app/desk/store.ts', 'utf8')).not.toMatch(/requestEvent\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b/);
  });
});
