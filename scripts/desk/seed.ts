import { pathToFileURL } from 'node:url';
import { currentVersions, configAt } from '@/app/desk/config-store';
import { fromDeskTime, toDeskMinute } from '@/app/desk/edge';
import { append, submit } from '@/app/desk/store';
import type { OrgCtx } from '@/core/authz/guards';
import { sealSecret } from '@/core/auth/secret-box';
import { now } from '@/core/clock';
import { db } from '@/core/db'; // importing it is what refuses a cloud database (INV-18, INV-27)
import { asSystem, withOrg } from '@/core/db/rls';
import type { Role as TemplateRole } from '@/generated/prisma/enums';
import { businessMinutesBetween, type Calendar } from '@/lib/desk/calendar';
import type { Role as DeskRole } from '@/lib/desk/lifecycle';
import { formatDate, formatDeskTime, MIN_PER_DAY } from '@/lib/desk/time';
import { DEMO_TOTP_SECRET } from '../seed-demo';

// The desk demo (PHASE-4-PLAN 4.1): one invented company, invented people on example.com, a request in every state, and
// at least one breached, one at-risk and one paused clock and one over-committed team at `today`. Every request goes
// through submit()/append(), so every code is the engine's. Event times are placed in business minutes before `today`,
// so the same `today` gives the same events and the clocks read the same whenever the seed is run.

export const DESK_ORG = { slug: 'larkfield', name: 'Larkfield Instruments (invented)' };
const email = (who: string) => `${who}@larkfield.example.com`;

// who: [template role, desk role, team, allocation in basis points]
const PEOPLE = {
  manager: ['owner', 'manager', null, 0],
  triager: ['scorekeeper', 'triager', null, 0],
  'campaigns.lead': ['scorekeeper', 'lead', 'campaign-ops', 8000],
  'campaigns.staff': ['scorekeeper', 'staff', 'campaign-ops', 10000],
  creative: ['scorekeeper', 'staff', 'creative', 8000],
  data: ['scorekeeper', 'staff', 'data', 8000],
  events: ['scorekeeper', 'staff', 'events', 8000],
  web: ['scorekeeper', 'staff', 'web', 5000], // half time and a few days off: the over-committed team
  'requester.one': ['member', null, null, 0],
  'requester.two': ['member', null, null, 0],
} as const satisfies Record<string, readonly [TemplateRole, DeskRole | null, string | null, number]>;
type Who = keyof typeof PEOPLE;

/** One event: how many business minutes before `today`, its name, who sends it, its payload. */
type Step = [ago: number, name: string, who: Who, payload?: Record<string, unknown>, assignee?: Who];
type Seeded = { type: string; values: Record<string, unknown>; by: Who; at: number; steps: Step[] };

const accept = (ago: number, queue: string, size: string, priority = 'normal'): Step => [ago, 'accept', 'triager', { queue, size, priority }];
const start = (ago: number, who: Who): Step => [ago, 'start', who, {}, who];

/** The requests. `date` is a day safely after `today`, for the forms' date fields. */
function requests(date: string): Seeded[] {
  const brief = 'Invented request for the demo.';
  const email_campaign = (title: string) => ({ type: 'email_campaign', values: { title, audience_size: 12000, send_date: date, region: 'amer', brief } });
  const event_support = (title: string) => ({ type: 'event_support', values: { title, event_date: date, region: 'amer', brief } });
  const landing_page = (title: string) => ({ type: 'landing_page', values: { title, launch_date: date, brief, needs_form: true } });
  const needed = (type: string, title: string) => ({ type, values: { title, needed_by: date, brief } });
  return [
    { ...email_campaign('Spring webinar invite'), by: 'requester.one', at: 60, steps: [] },
    { ...email_campaign('Partner newsletter refresh'), by: 'requester.two', at: 300, steps: [[240, 'request_info', 'triager', { question: 'Which partner list should this go to?' }]] },
    { ...event_support('Trade show booth kit'), by: 'requester.one', at: 500, steps: [accept(420, 'events', 'M')] },
    { ...needed('report_request', 'Pipeline report for the board'), by: 'requester.two', at: 900, steps: [accept(870, 'data', 'M', 'urgent'), start(860, 'data')] },
    { ...landing_page('Product page rebuild'), by: 'requester.one', at: 2100, steps: [accept(2040, 'web', 'L'), start(2000, 'web')] },
    { ...landing_page('Pricing page update'), by: 'requester.two', at: 200, steps: [accept(150, 'web', 'XL')] },
    { ...needed('creative_asset', 'Launch video'), by: 'requester.one', at: 600, steps: [accept(560, 'creative', 'L'), start(500, 'creative'), [300, 'ask_requester', 'creative', { question: 'Which product shots can we use?' }]] },
    { ...needed('creative_asset', 'Customer story graphics'), by: 'requester.two', at: 700, steps: [accept(650, 'creative', 'S'), start(600, 'creative'), [200, 'deliver', 'creative']] },
    { ...needed('list_pull', 'Webinar follow-up list'), by: 'requester.one', at: 1000, steps: [accept(950, 'data', 'S', 'low'), start(900, 'data'), [700, 'deliver', 'data'], [650, 'accept_delivery', 'requester.one']] },
    { ...needed('creative_asset', 'Holiday banner'), by: 'requester.two', at: 800, steps: [[760, 'decline', 'triager', { reason: 'Covered by the existing banner set.' }]] },
    { ...event_support('Roadshow signage'), by: 'requester.one', at: 400, steps: [[350, 'cancel', 'requester.one', { reason: 'The stop was dropped.' }]] },
  ];
}

/** The latest desk minute with at least `bm` business minutes between it and `to`. */
function before(cal: Calendar, to: number, bm: number): number {
  let lo = to - 366 * MIN_PER_DAY;
  let hi = to;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (businessMinutesBetween(cal, mid, to) >= bm) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Seeds the demo org at `today`. If the org exists nothing changes (events are append-only); `reset` deletes that one
 * org first. Returns false when it left an existing org alone.
 */
export const seedDesk = (opts: { today?: Date; reset?: boolean } = {}): Promise<boolean> => asSystem((sys) => seedWith(sys, opts));

// Cross-org (cross-org.ts): the org and its people are written as the system role; requests go through the store.
async function seedWith(sys: Parameters<Parameters<typeof asSystem>[0]>[0], { today = now(), reset = false }: { today?: Date; reset?: boolean }): Promise<boolean> {
  const old = await sys.org.findUnique({ where: { slug: DESK_ORG.slug } });
  if (old && !reset) return false;
  if (old) await sys.org.delete({ where: { id: old.id } }); // cascades; the append-only trigger allows that
  // ponytail: not one transaction; a seed that dies part way is repaired with --reset.
  const org = await sys.org.create({ data: DESK_ORG });

  const ctx = {} as Record<Who, OrgCtx>;
  for (const [who, [role, deskRole, team, alloc]] of Object.entries(PEOPLE) as [Who, (typeof PEOPLE)[Who]][]) {
    const data = {
      isDemo: true,
      name: `${who.replace('.', ' ')} (invented)`,
      // owners must be TOTP-enrolled, as the guard requires; the secret is seed-demo's public demo value
      ...(role === 'owner' && { totpSecretSealed: sealSecret(DEMO_TOTP_SECRET, 'totp'), totpEnrolledAt: today, totpLastStep: null }),
    };
    const user = await sys.user.upsert({ where: { email: email(who) }, create: { email: email(who), ...data }, update: data });
    await sys.membership.create({ data: { orgId: org.id, userId: user.id, role } });
    if (deskRole) await sys.deskProfile.create({ data: { orgId: org.id, userId: user.id, role: deskRole, team, allocationBps: alloc } });
    ctx[who] = { userId: user.id, orgId: org.id, slug: org.slug, role, session: {} as OrgCtx['session'] };
  }

  const cal = await withOrg(ctx.manager, async (tx) => (await configAt(tx, org.id, await currentVersions(tx, org.id))).calendar);
  const t = toDeskMinute(cal, today);
  const at = (ago: number) => fromDeskTime(cal, formatDeskTime(before(cal, t, ago)));
  const day = (n: number) => formatDate(Math.floor(t / MIN_PER_DAY) + n);

  await sys.timeOff.create({ data: { orgId: org.id, userId: ctx.web.userId, fromAt: `${day(1)}T00:00`, toAt: `${day(4)}T00:00` } });

  for (const r of requests(day(45))) {
    const results = [await submit(ctx[r.by], { type: r.type, values: r.values }, { now: at(r.at) })];
    for (const [ago, name, who, payload = {}, assignee] of r.steps) {
      results.push(await append(ctx[who], results[0]!.requestId, { name, payload, assignee: assignee && ctx[assignee].userId }, { now: at(ago) }));
    }
    const bad = results.find((x) => x.code !== 'OK');
    if (bad) throw new Error(`seed: ${String(r.values.title)} seq ${bad.seq} was ${bad.code}`);
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--today');
  const today = i < 0 ? now() : new Date(args[i + 1] ?? '');
  if (Number.isNaN(today.getTime())) throw new Error('--today needs an ISO instant, for example 2026-12-07T15:00:00Z');
  const seeded = await seedDesk({ today, reset: args.includes('--reset') });
  console.log(
    seeded
      ? `Seeded ${DESK_ORG.name} at ${today.toISOString()}: ${Object.keys(PEOPLE).length} people, ${requests('').length} requests.`
      : `${DESK_ORG.slug} already exists; nothing changed. Use --reset to delete and reseed it.`,
  );
  console.log(`Sign in at /demo (DEMO_MODE=1):\n  ${Object.entries(PEOPLE).map(([who, [, deskRole, team]]) => `${email(who)}  ${deskRole ?? 'requester'}${team ? ` of ${team}` : ''}`).join('\n  ')}`);
  await db.$disconnect();
  await asSystem((sys) => sys.$disconnect());
}
