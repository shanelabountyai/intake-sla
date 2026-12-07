import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import pg from 'pg';
import { toDeskMinute } from '../src/app/desk/edge';
import { readConfigDocs } from '../scripts/desk/cases';
import { aging } from '../src/lib/desk/aging';
import { capacity } from '../src/lib/desk/capacity';
import { loadConfig } from '../src/lib/desk/config';
import { type DeskEvent, replay, type Role, TERMINAL } from '../src/lib/desk/lifecycle';
import { route } from '../src/lib/desk/routing';
import { type Clock, clocks } from '../src/lib/desk/sla';
import { formatDeskTime, parseDeskTime } from '../src/lib/desk/time';

// Phase 3 exit criteria 2 and 3, against the production build and one fixture org with past-dated events.
// 2: the manager views equal the engines' answer, computed here from the same log at the desk time the page prints.
// 3: every desk page fits 390 px, and passes the small structural check below. That check is not axe and not an audit:
// it does not cover contrast, focus order, keyboard use or what a screen reader says (D-047).

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL_SYSTEM ?? process.env.DATABASE_URL, max: 1 });
const docs = readConfigDocs();
const cfg = loadConfig(docs);
const run = randomUUID().slice(0, 8);
const org = { id: randomUUID(), slug: `e2e-manage-${run}` };
const versions = JSON.stringify(Object.fromEntries(Object.keys(docs).map((k) => [k, 1])));
const email = (who: string) => `mgr-${who}-${run}@example.test`;
const ids: Record<string, string> = {};
// [who, template role, desk role, team, allocation]
const PEOPLE = [
  ['boss', 'owner', 'manager', null, 10000],
  ['req', 'member', null, null, 0],
  ['ann', 'scorekeeper', 'lead', 'campaign-ops', 10000],
  ['bo', 'scorekeeper', 'staff', 'campaign-ops', 5000],
] as const;
// A week off starting tomorrow, so it always falls inside the capacity window.
const day = (n: number) => `${new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)}T00:00`;
const TIME_OFF = [day(1), day(8)] as const;
const requests: { id: string; events: DeskEvent[] }[] = [];

const who = (name: string, role: Role, team: string | null = null) => ({ id: ids[name]!, role, team });
const ev = (seq: number, name: string, at: string, actor: DeskEvent['actor'], payload: Record<string, unknown> = {}): DeskEvent => ({ seq, name, at, actor, payload });
const submitted = (title: string, at: string) =>
  ev(1, 'submit', at, who('req', 'requester'), { type: 'email_campaign', values: { title, audience_size: 1000, send_date: '2027-03-01', region: 'amer', brief: 'Fixture request.' } });
const accepted = (at: string) => ev(2, 'accept', at, who('boss', 'manager'), { queue: 'campaign-ops', size: 'L', priority: 'normal' });

/** A submit time that leaves the first-response clock at risk now, about half way through the at-risk band. */
function atRiskSince(now: number): string {
  let best: { at: string; off: number } | null = null;
  for (let t = now; t > now - 14 * 24 * 60; t -= 1) {
    const at = formatDeskTime(t);
    const c = clocks(cfg, [submitted('probe', at)], now).first_response!;
    if (c.status !== 'at_risk') continue;
    const off = Math.abs(c.remaining_min - 24); // 240 min target, at risk at 48 or fewer left (illustrative)
    if (!best || off < best.off) best = { at, off };
  }
  if (!best) throw new Error('no at-risk submit time found');
  return best.at;
}

test.beforeAll(async ({ browser }) => {
  await db.query('DELETE FROM "RateLimit"');
  await db.query('INSERT INTO "Org" (id, slug, name, "updatedAt") VALUES ($1, $2, $3, now())', [org.id, org.slug, `Manage e2e ${run}`]);
  for (const [name, role, deskRole, team, alloc] of PEOPLE) {
    ids[name] = randomUUID();
    await db.query('INSERT INTO "User" (id, email, "isDemo", "totpEnrolledAt", "updatedAt") VALUES ($1, $2, true, $3, now())', [ids[name], email(name), role === 'owner' ? new Date() : null]);
    await db.query('INSERT INTO "Membership" ("orgId", "userId", role, "updatedAt") VALUES ($1, $2, $3, now())', [org.id, ids[name], role]);
    if (deskRole) await db.query('INSERT INTO "DeskProfile" ("orgId", "userId", role, team, "allocationBps", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())', [org.id, ids[name], deskRole, team, alloc]);
  }
  await db.query('INSERT INTO "TimeOff" (id, "orgId", "userId", "fromAt", "toAt") VALUES ($1, $2, $3, $4, $5)', [randomUUID(), org.id, ids.bo, ...TIME_OFF]);

  // A first read of the desk seeds configuration version 1, which the fixture requests are pinned to.
  const page = await browser.newPage();
  await signIn(page, 'boss');
  await page.goto(`/o/${org.slug}/desk/config`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.close();

  const now = toDeskMinute(cfg.calendar, new Date());
  const logs: DeskEvent[][] = [
    [submitted('Old and unanswered', '2026-01-05T10:00')],
    [submitted('Old and accepted', '2026-01-05T10:00'), accepted('2026-01-05T11:00')],
    [submitted('Waiting on a question', '2026-02-02T10:00'), ev(2, 'request_info', '2026-02-02T11:00', who('boss', 'manager'), { question: 'Which list?' })],
    [submitted('Cancelled long ago', '2026-02-02T10:00'), ev(2, 'cancel', '2026-02-02T11:00', who('boss', 'manager'), { reason: 'Not needed.' })],
    [submitted('Nearly out of time', atRiskSince(now))],
  ];
  for (const [i, events] of logs.entries()) {
    const id = randomUUID();
    requests.push({ id, events });
    await db.query('INSERT INTO "Request" (id, "orgId", "requesterId", "submittedAt", "configVersions") VALUES ($1, $2, $3, $4, $5)', [id, org.id, ids.req, new Date(Date.UTC(2026, 0, 1 + i)), versions]);
    for (const e of events) {
      await db.query(
        'INSERT INTO "RequestEvent" (id, "orgId", "requestId", seq, name, at, "actorId", "actorRole", "actorTeam", payload, code) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
        [randomUUID(), org.id, id, e.seq, e.name, e.at, e.actor.id, e.actor.role, e.actor.team, JSON.stringify(e.payload), 'OK'],
      );
    }
  }
});

test.afterAll(async () => {
  await db.query('DELETE FROM "Org" WHERE id = $1', [org.id]);
  await db.query('DELETE FROM "User" WHERE email LIKE $1', [`mgr-%-${run}@example.test`]);
  await db.end();
});

async function signIn(page: Page, name: string) {
  await page.goto('/demo');
  await page.getByRole('button', { name: email(name) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
  // The template makes owners pass two-factor; this session is marked as having done so.
  await db.query('UPDATE "Session" SET "mfaAt" = now() WHERE "userId" = $1', [ids[name]]);
}

/** Request ids in a table, in row order. An empty list is a sentence, not a table. */
async function idsIn(page: Page, caption: string): Promise<string[]> {
  const hrefs = await page.getByRole('table', { name: caption, exact: true }).locator('tbody a').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  return hrefs.map((h) => h.split('/').at(-1)!);
}

const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min}m`);

test('the manager views list the engines’ requests and show their capacity numbers for the fixture org', async ({ page }) => {
  await signIn(page, 'boss');
  await page.goto(`/o/${org.slug}/desk/manage`);
  const printed = (await page.locator('[data-desk-now]').getAttribute('data-desk-now'))!;
  const now = parseDeskTime(printed);

  const all = requests.map((r) => {
    const rep = replay(cfg, r.events, now);
    const c = clocks(cfg, r.events, now);
    return { ...r, rep, clocks: [c.first_response, c.resolution].filter((x): x is Clock => x !== null), age: aging(cfg, r.events, now) };
  });
  const open = all.filter((r) => !TERMINAL.has(r.rep.state!));
  const breaches = open.filter((r) => r.clocks.some((c) => c.status === 'breached' || c.status === 'missed'));
  const risk = (r: (typeof all)[number]) => Math.min(...r.clocks.filter((c) => c.status === 'at_risk').map((c) => c.remaining_min));
  const atRisk = all.filter((r) => r.clocks.some((c) => c.status === 'at_risk')).sort((a, b) => risk(a) - risk(b) || (a.id < b.id ? -1 : 1));
  const intake = open.filter((r) => r.rep.state === 'submitted' || r.rep.state === 'needs_info');
  // The fixture is only worth comparing if each view has something in it.
  expect([breaches.length > 0, atRisk.length > 0, intake.length > 0]).toEqual([true, true, true]);

  expect(await idsIn(page, 'Open requests with a breached or missed clock')).toEqual(breaches.map((r) => r.id));
  expect(await idsIn(page, 'Requests with an at-risk clock, least time left first')).toEqual(atRisk.map((r) => r.id));
  expect(await idsIn(page, 'Submitted and needs-info requests with their first-response clock')).toEqual(intake.map((r) => r.id));
  for (const { label } of cfg.aging) {
    expect(await idsIn(page, `Open, ${label}`), label).toEqual(open.filter((r) => r.age?.bucket === label).map((r) => r.id));
  }

  const capRequests = open.map((r) => ({
    id: r.id,
    queue: r.rep.request!.queue ?? route(cfg.routing, r.rep.request!.type, r.events[0]!.payload.values as Record<string, unknown>).queue,
    state: r.rep.state!,
    size: r.rep.request!.size,
  }));
  const teams = [...new Set([...cfg.queueTeam.values()].filter((t): t is string => t !== null))].sort();
  for (const team of teams) {
    const members = team === 'campaign-ops'
      ? [{ id: ids.ann!, allocation_bps: 10000, time_off: [] }, { id: ids.bo!, allocation_bps: 5000, time_off: [TIME_OFF] }]
      : [];
    const c = capacity(cfg, { team, now, members, requests: capRequests });
    if (team === 'campaign-ops') expect(c.committed_min).toBeGreaterThan(0);
    await expect(page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: team, exact: true }) }).locator('td')).toHaveText([
      dur(c.available_min),
      dur(c.committed_min),
      c.free_min < 0 ? `−${dur(-c.free_min)}` : dur(c.free_min),
      c.utilisation_bps === null ? '—' : `${Math.floor(c.utilisation_bps / 100)}%`,
      c.band.replaceAll('_', ' '),
      String(c.unsized_intake),
    ]);
  }
});

/** Structural problems on the current page. Small on purpose: see the header for what it does not cover. */
function structureProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const all = <T extends Element>(s: string) => [...document.querySelectorAll<T>(s)];
    const tag = (e: Element) => e.outerHTML.slice(0, 100);
    if (!document.documentElement.lang) out.push('no lang on <html>');
    if (!document.title.trim()) out.push('no <title>');
    if (all('main').length !== 1) out.push(`${all('main').length} <main> landmarks`);
    if (all('h1').length !== 1) out.push(`${all('h1').length} <h1>`);
    let level = 0;
    for (const h of all('h1,h2,h3,h4,h5,h6')) {
      const n = Number(h.tagName[1]);
      if (n > level + 1) out.push(`heading jumps from h${level} to h${n}: ${tag(h)}`);
      level = n;
    }
    for (const f of all<HTMLInputElement>('input:not([type=hidden]),select,textarea')) {
      if (!f.labels?.length && !f.getAttribute('aria-label') && !f.getAttribute('aria-labelledby')) out.push(`unlabelled field: ${tag(f)}`);
    }
    for (const e of all('a[href],button,summary')) if (!e.textContent?.trim() && !e.getAttribute('aria-label')) out.push(`no name: ${tag(e)}`);
    for (const i of all('img')) if (!i.hasAttribute('alt')) out.push(`image without alt: ${tag(i)}`);
    for (const t of all('table')) if (!t.querySelector('caption') && !t.getAttribute('aria-label') && !t.getAttribute('aria-labelledby')) out.push(`table without a name: ${tag(t)}`);
    for (const p of all('.desk-pill,.desk-chip')) if (!p.textContent?.trim()) out.push(`status with no word: ${tag(p)}`);
    for (const e of all('[aria-labelledby],[aria-describedby]')) {
      for (const id of `${e.getAttribute('aria-labelledby') ?? ''} ${e.getAttribute('aria-describedby') ?? ''}`.split(/\s+/).filter(Boolean)) {
        if (!document.getElementById(id)) out.push(`reference to a missing id "${id}": ${tag(e)}`);
      }
    }
    const seen = new Set<string>();
    for (const e of all('[id]')) {
      if (seen.has(e.id)) out.push(`duplicate id "${e.id}"`);
      seen.add(e.id);
    }
    return out;
  });
}

test('the structural check does report a broken page', async ({ page }) => {
  await page.setContent('<h1>a</h1><h3>b</h3><input><button></button><img src="x"><table></table><p id="d"></p><p id="d" aria-describedby="gone"></p>');
  expect((await structureProblems(page)).length).toBe(10);
});

test('every desk page fits 390 px and passes the structural check', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'boss');
  const paths = ['', '/new', '/new?type=email_campaign', `/r/${requests[0]!.id}`, `/r/${requests[1]!.id}`, '/triage', '/team', '/manage', '/config', '/people'];
  for (const path of paths) {
    const res = await page.goto(`/o/${org.slug}/desk${path}`);
    expect(res!.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path}: sideways scroll`).toBe(0);
    expect(await structureProblems(page), path).toEqual([]);
  }
});

// Exit criterion 4. The sweep runs with the assist on; `AI_ENABLED=0 npm run test:e2e -- e2e/desk-manage.spec.ts` runs it off.
test('a request can be submitted, and the page says whether the assist is on', async ({ page }) => {
  await signIn(page, 'req');
  await page.goto(`/o/${org.slug}/desk/new`); // the form picker is where the assist is offered
  const off = process.env.AI_ENABLED === '0';
  await expect(page.getByText('The assist is turned off')).toHaveCount(off ? 1 : 0);
  await expect(page.getByRole('button', { name: 'Suggest a form' })).toHaveCount(off ? 0 : 1);
  await page.goto(`/o/${org.slug}/desk/new?type=email_campaign`);
  await page.getByLabel('title (required)').fill('Submitted either way');
  await page.getByLabel('audience size (required)').fill('10');
  await page.getByLabel('send date (required)').fill('2027-03-01');
  await page.getByLabel('region (required)').selectOption('amer');
  await page.getByLabel('brief (required)').fill('Fixture.');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await page.waitForURL(/\/desk\/r\/[0-9a-f-]{36}$/);
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'submitted');
});
