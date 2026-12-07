import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import pg from 'pg';
import { readConfigDocs } from '../scripts/desk/cases';
import { loadConfig } from '../src/lib/desk/config';
import type { DeskEvent, Role } from '../src/lib/desk/lifecycle';
import { clocks } from '../src/lib/desk/sla';
import { parseDeskTime } from '../src/lib/desk/time';

// Phase 3 exit criterion 1, against the production build: a requester submits, a triager asks for information and
// accepts, a lead starts and delivers, the requester accepts. At each step the clocks on the page are compared with the
// engine's answer for the desk time the page prints (Phase 3 decision 1 a): the server's clock is not pinned.
// The org runs on configuration version 1, which is config/desk/ as shipped.

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL_SYSTEM ?? process.env.DATABASE_URL, max: 1 });
const cfg = loadConfig(readConfigDocs());
const run = randomUUID().slice(0, 8);
const org = { id: randomUUID(), slug: `e2e-desk-${run}`, name: `Desk e2e ${run}` };
// Template role is the floor for the desk role (PRD 12): scorekeeper carries results.write.
const PEOPLE = [
  ['req', 'member', null, null],
  ['tri', 'scorekeeper', 'triager', null],
  ['lead', 'scorekeeper', 'lead', 'campaign-ops'],
] as const;
const email = (who: string) => `desk-${who}-${run}@example.test`;
const ids: Record<string, string> = {};

test.beforeAll(async () => {
  await db.query('DELETE FROM "RateLimit"'); // the server sees every local run as one IP
  await db.query('INSERT INTO "Org" (id, slug, name, "updatedAt") VALUES ($1, $2, $3, now())', [org.id, org.slug, org.name]);
  for (const [who, role, deskRole, team] of PEOPLE) {
    ids[who] = randomUUID();
    await db.query('INSERT INTO "User" (id, email, "isDemo", "updatedAt") VALUES ($1, $2, true, now())', [ids[who], email(who)]);
    await db.query('INSERT INTO "Membership" ("orgId", "userId", role, "updatedAt") VALUES ($1, $2, $3, now())', [org.id, ids[who], role]);
    if (deskRole) await db.query('INSERT INTO "DeskProfile" ("orgId", "userId", role, team, "updatedAt") VALUES ($1, $2, $3, $4, now())', [org.id, ids[who], deskRole, team]);
  }
});

test.afterAll(async () => {
  await db.query('DELETE FROM "Org" WHERE id = $1', [org.id]); // cascades; the append-only triggers allow it once the org goes
  await db.query('DELETE FROM "User" WHERE email LIKE $1', [`desk-%-${run}@example.test`]);
  await db.end();
});

async function signIn(page: Page, who: string) {
  await page.context().clearCookies();
  await page.goto('/demo');
  await page.getByRole('button', { name: email(who) }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/demo'));
}

/** Each running clock's status and due time on the request page equal the engine's, from the stored log, at the desk time the page printed. */
async function expectClocksMatchEngine(page: Page, requestId: string) {
  const now = await page.locator('[data-desk-now]').getAttribute('data-desk-now');
  const { rows } = await db.query('SELECT seq, name, at, "actorId", "actorRole", "actorTeam", payload FROM "RequestEvent" WHERE "requestId" = $1 ORDER BY seq', [requestId]);
  const events: DeskEvent[] = rows.map((r) => ({ seq: r.seq, name: r.name, at: r.at, actor: { id: r.actorId, role: r.actorRole as Role, team: r.actorTeam }, payload: r.payload }));
  const want = clocks(cfg, events, parseDeskTime(now!));
  for (const [label, c] of [['First response', want.first_response], ['Resolution', want.resolution]] as const) {
    const row = page.locator(`[data-clock-row="${label}"]`);
    if (!c) continue;
    await expect(row.locator('[data-clock]')).toHaveAttribute('data-clock', c.status);
    await expect(row.locator('td').nth(3)).toHaveText(c.due_at ? c.due_at.replace('T', ' ') : '—');
  }
  return want;
}

async function send(page: Page, event: string, fill: (s: ReturnType<Page['getByRole']>) => Promise<void> = async () => {}) {
  const section = page.getByRole('region', { name: event.replaceAll('_', ' ') });
  const before = await page.locator('tr[data-code]').count();
  await fill(section);
  await section.getByRole('button', { name: event.replaceAll('_', ' '), exact: true }).click();
  // The OK event changes what is offered, so the form (and its notice) re-renders away; the log row is the evidence.
  await expect(page.locator('tr[data-code]')).toHaveCount(before + 1);
  await expect(page.locator('tr[data-code]').last()).toHaveAttribute('data-code', 'OK');
}

test('a request goes from submit to closed, and clock status and due time match the engine at every step', async ({ page }) => {
  test.setTimeout(120_000);
  const base = `/o/${org.slug}/desk`;

  // Requester: the assist suggests a form (labelled as a fake), then the typed form.
  await signIn(page, 'req');
  await page.goto(`${base}/new`);
  await page.getByLabel('Describe what you need').fill('We need an email newsletter to the spring list.');
  await page.getByRole('button', { name: 'Suggest a form' }).click();
  await expect(page.getByText('Draft from a fake model')).toBeVisible();
  await page.goto(`${base}/new?type=email_campaign`);
  await page.getByLabel('title (required)').fill('Spring launch email');
  await page.getByLabel('audience size (required)').fill('120000');
  await page.getByLabel('send date (required)').fill('2027-03-01');
  await page.getByLabel('region (required)').selectOption('amer');
  await page.getByLabel('brief (required)').fill('Announce the spring range.');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await page.waitForURL(/\/desk\/r\/[0-9a-f-]{36}$/);
  const requestId = page.url().split('/').at(-1)!;
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'submitted');
  await expectClocksMatchEngine(page, requestId);

  // Triager: ask for information.
  await signIn(page, 'tri');
  await page.goto(`${base}/r/${requestId}`);
  await send(page, 'request_info', (s) => s.getByLabel('question').fill('Which segment of the list?'));
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'needs_info');
  await expectClocksMatchEngine(page, requestId);

  // Requester: provide it. A triage action is not offered to them.
  await signIn(page, 'req');
  await page.goto(`${base}/r/${requestId}`);
  await expect(page.getByRole('button', { name: 'accept', exact: true })).toHaveCount(0);
  await send(page, 'provide_info');
  await expectClocksMatchEngine(page, requestId);

  // Triager: accept with the routing suggestion prefilled (RR-03: campaign-ops, size L).
  await signIn(page, 'tri');
  await page.goto(`${base}/r/${requestId}`);
  const accept = page.getByRole('region', { name: 'accept' });
  await expect(accept.getByLabel('Queue')).toHaveValue('campaign-ops');
  await expect(accept.getByLabel('Size')).toHaveValue('L');
  await send(page, 'accept');
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'triaged');
  await expectClocksMatchEngine(page, requestId);

  // Lead: start (assigning themself), then deliver.
  await signIn(page, 'lead');
  await page.goto(`${base}/r/${requestId}`);
  await send(page, 'start', (s) => s.getByLabel('Assignee').selectOption(ids.lead!));
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'in_progress');
  await expectClocksMatchEngine(page, requestId);
  await send(page, 'deliver');
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'delivered');
  await expectClocksMatchEngine(page, requestId);

  // Requester: accept the delivery.
  await signIn(page, 'req');
  await page.goto(`${base}/r/${requestId}`);
  await send(page, 'accept_delivery');
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'closed');
  const final = await expectClocksMatchEngine(page, requestId);
  expect(final.resolution?.status).toMatch(/^(met|missed)$/);
  await expect(page.locator('tr[data-code]')).toHaveCount(7);
  await expect(page.locator('tr[data-code="OK"]')).toHaveCount(7);
});

test('a submit with a field error writes nothing and keeps what was typed (D-045)', async ({ page }) => {
  await signIn(page, 'req');
  const before = (await db.query('SELECT count(*)::int AS n FROM "Request" WHERE "orgId" = $1', [org.id])).rows[0].n;
  await page.goto(`/o/${org.slug}/desk/new?type=email_campaign`);
  await page.getByLabel('title (required)').fill('Typed title');
  // Bypass the browser's own checks to reach the server's.
  await page.locator('form').evaluate((f) => f.setAttribute('novalidate', ''));
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Not submitted' })).toBeVisible();
  await expect(page.getByLabel('title (required)')).toHaveValue('Typed title');
  expect((await db.query('SELECT count(*)::int AS n FROM "Request" WHERE "orgId" = $1', [org.id])).rows[0].n).toBe(before);
});
