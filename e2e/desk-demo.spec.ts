import { execSync } from 'node:child_process';
import { expect, type Page, test } from '@playwright/test';

// Phase 4 exit criterion 2: the click-through in docs/DEMO.md, on the seeded org, against the production build.
// Keep the two in step: a stop added or renamed there changes here. Seeded as a child process, as demo.spec.ts does.
test.beforeAll(() => { execSync('npm run seed:desk:test -- --reset'); });

async function signIn(page: Page, who: string) {
  await page.context().clearCookies();
  await page.goto('/demo');
  await page.getByRole('button', { name: `${who}@larkfield.example.com` }).click();
  await page.getByRole('link', { name: 'Larkfield Instruments (invented)' }).click();
  await page.getByRole('link', { name: 'Desk', exact: true }).click();
}
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Desk' }).getByRole('link', { name }).click();
const table = (page: Page, name: string) => page.getByRole('table', { name, exact: true });
const state = (page: Page) => page.locator('[data-state]');
const press = (page: Page, event: string) => page.getByRole('region', { name: event }).getByRole('button', { name: event, exact: true }).click();
const TITLE = 'Autumn customer email';

test('the demo script works on the seeded desk', async ({ page }) => {
  test.setTimeout(120_000);

  // 1. Requester submits.
  await signIn(page, 'requester.one');
  await expect(table(page, 'Requests you submitted, oldest first')).toContainText('Product page rebuild');
  await tab(page, 'New request');
  await page.getByLabel('Describe what you need').fill('We need an email newsletter to our customer list.');
  await page.getByRole('button', { name: 'Suggest a form' }).click();
  await expect(page.getByText('Draft from a fake model')).toBeVisible();
  await page.getByRole('link', { name: 'Email campaign' }).first().click();
  await page.getByLabel('title (required)').fill(TITLE);
  await page.getByLabel('audience size (required)').fill('120000');
  await page.getByLabel('send date (required)').fill('2027-03-01');
  await page.getByLabel('region (required)').selectOption('amer');
  await page.getByLabel('brief (required)').fill('Invented: announce the autumn range.');
  await expect(page.getByLabel('brief (required)')).toHaveValue('Invented: announce the autumn range.');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(state(page)).toHaveAttribute('data-state', 'submitted');

  // 2. Triager accepts with the routing suggestion.
  await signIn(page, 'triager');
  await tab(page, 'Triage');
  await page.getByRole('link', { name: TITLE }).click();
  await expect(page.getByRole('region', { name: 'What was asked' })).toContainText('Invented: announce the autumn range.');
  await expect(page.getByRole('region', { name: 'accept' }).getByLabel('Queue')).toHaveValue('campaign-ops');
  await expect(page.getByRole('region', { name: 'accept' }).getByLabel('Size')).toHaveValue('L');
  await press(page, 'accept');
  await expect(state(page)).toHaveAttribute('data-state', 'triaged');

  // 3. Staff starts, then asks the requester: the resolution clock pauses.
  await signIn(page, 'campaigns.staff');
  await tab(page, 'Team queue');
  await page.getByRole('link', { name: TITLE }).click();
  await press(page, 'start');
  await expect(state(page)).toHaveAttribute('data-state', 'in_progress');
  await page.getByRole('region', { name: 'ask requester' }).getByLabel('question').fill('Which customer segment?');
  await press(page, 'ask requester');
  await expect(page.locator('[data-clock-row="Resolution"] [data-clock]')).toHaveAttribute('data-clock', 'paused');
  const url = page.url();

  // 4. Requester replies; staff delivers; requester accepts the delivery.
  await signIn(page, 'requester.one');
  await page.getByRole('link', { name: TITLE }).click();
  await press(page, 'requester reply');
  await expect(state(page)).toHaveAttribute('data-state', 'in_progress');
  await signIn(page, 'campaigns.staff');
  await page.goto(url);
  await press(page, 'deliver');
  await expect(state(page)).toHaveAttribute('data-state', 'delivered');
  await signIn(page, 'requester.one');
  await page.getByRole('link', { name: TITLE }).click();
  await press(page, 'accept delivery');
  await expect(state(page)).toHaveAttribute('data-state', 'closed');

  // 5. Manager views.
  await signIn(page, 'manager');
  await tab(page, 'Manager views');
  await expect(table(page, 'Open requests with a breached or missed clock')).toContainText('Pipeline report for the board');
  await expect(table(page, 'Requests with an at-risk clock, least time left first')).toContainText('Product page rebuild');
  await expect(page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'web', exact: true }) })).toContainText('over');
  await expect(table(page, 'Submitted and needs-info requests with their first-response clock')).toContainText('Partner newsletter refresh');

  // 6. Configuration and people.
  await tab(page, 'Configuration');
  await page.getByRole('link', { name: 'routing' }).click();
  await expect(page.getByRole('button', { name: 'Save as version 2' })).toBeVisible();
  await tab(page, 'People');
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
});
