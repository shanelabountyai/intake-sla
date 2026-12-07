import { audit } from '@/core/audit';
import { AuthzError, type OrgCtx } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { withOrg, type Tx } from '@/core/db/rls';
import type { Prisma } from '@/generated/prisma/client';
import { type ConfigDocs, type DeskConfig, loadConfig } from '@/lib/desk/config';
import aging from '../../../config/desk/aging.json';
import assistKeywords from '../../../config/desk/assist-keywords.json';
import assist from '../../../config/desk/assist.json';
import calendar from '../../../config/desk/calendar.json';
import capacity from '../../../config/desk/capacity.json';
import creativeAsset from '../../../config/desk/forms/creative_asset.json';
import emailCampaign from '../../../config/desk/forms/email_campaign.json';
import eventSupport from '../../../config/desk/forms/event_support.json';
import landingPage from '../../../config/desk/forms/landing_page.json';
import listPull from '../../../config/desk/forms/list_pull.json';
import reportRequest from '../../../config/desk/forms/report_request.json';
import queues from '../../../config/desk/queues.json';
import routing from '../../../config/desk/routing-rules.json';
import sizes from '../../../config/desk/sizes.json';
import slaPolicy from '../../../config/desk/sla-policy.json';

// Configuration as versioned documents (PRD 11, Phase 2 decision 2). Version 1 of every kind is seeded from
// config/desk/ the first time an org's desk is read. A change writes a new version and an audit row; no version is
// edited (a trigger refuses it). A request is read under the versions it recorded at submit (D-038, D-039).

export const KINDS = ['calendar', 'forms', 'routing', 'sla_policy', 'sizes', 'capacity', 'aging', 'queues', 'assist_keywords', 'assist'] as const;
export type Kind = (typeof KINDS)[number] & keyof ConfigDocs;
export type Versions = Record<Kind, number>;

const SEED: ConfigDocs = {
  calendar,
  forms: [creativeAsset, emailCampaign, eventSupport, landingPage, listPull, reportRequest],
  routing,
  sla_policy: slaPolicy,
  sizes,
  capacity,
  aging,
  queues,
  assist_keywords: assistKeywords,
  assist,
};

/** The latest version of every kind, seeding version 1 of any kind the org does not have yet. */
export async function currentVersions(tx: Tx, orgId: string): Promise<Versions> {
  const read = async () =>
    Object.fromEntries((await tx.deskConfigVersion.groupBy({ by: ['kind'], where: { orgId }, _max: { version: true } })).map((r) => [r.kind, r._max.version!]));
  let v = await read();
  const missing = KINDS.filter((k) => !(k in v));
  if (missing.length) {
    await tx.deskConfigVersion.createMany({
      data: missing.map((kind) => ({ orgId, kind, version: 1, doc: SEED[kind] as Prisma.InputJsonValue })),
      skipDuplicates: true, // two first reads at once both try to seed
    });
    v = await read();
  }
  return Object.fromEntries(KINDS.map((k) => [k, v[k]])) as Versions;
}

async function docsAt(tx: Tx, orgId: string, versions: Versions): Promise<ConfigDocs> {
  const rows = await tx.deskConfigVersion.findMany({ where: { orgId, OR: KINDS.map((kind) => ({ kind, version: versions[kind] })) } });
  const byKind = new Map(rows.map((r) => [r.kind, r.doc]));
  for (const k of KINDS) if (!byKind.has(k)) throw new Error(`desk config ${k} v${versions[k]} missing for org ${orgId}`);
  return Object.fromEntries(KINDS.map((k) => [k, byKind.get(k)])) as unknown as ConfigDocs;
}

/** The compiled configuration at exactly these versions: how every request is replayed. */
export async function configAt(tx: Tx, orgId: string, versions: Versions): Promise<DeskConfig> {
  return loadConfig(await docsAt(tx, orgId, versions));
}

/**
 * Writes a new version of one document. The whole set must still compile with it (cross-references between forms,
 * routing, queues and policy), or the engine's error is thrown and nothing is written. Requires org.update (PRD 12).
 */
export async function writeConfig(ctx: OrgCtx, kind: Kind, doc: unknown): Promise<{ kind: Kind; from: number; to: number }> {
  if (!can(ctx.role, 'org.update')) throw new AuthzError('org.update');
  return withOrg(ctx, async (tx) => {
    const cur = await currentVersions(tx, ctx.orgId);
    loadConfig({ ...(await docsAt(tx, ctx.orgId, cur)), [kind]: doc });
    const to = cur[kind] + 1;
    await tx.deskConfigVersion.create({ data: { orgId: ctx.orgId, kind, version: to, doc: doc as Prisma.InputJsonValue, createdById: ctx.userId } });
    await audit(ctx, 'desk.config.changed', { targetType: 'deskConfig', targetId: kind, data: { kind, from: cur[kind], to } }, tx);
    return { kind, from: cur[kind], to };
  });
}

/** The current configuration, compiled: what a new request is checked and routed against (submit form, routing hint). */
export function deskConfig(ctx: OrgCtx): Promise<{ versions: Versions; cfg: DeskConfig }> {
  return withOrg(ctx, async (tx) => {
    const versions = await currentVersions(tx, ctx.orgId);
    return { versions, cfg: await configAt(tx, ctx.orgId, versions) };
  });
}

/** Every version of one kind, newest first, with its document: the configuration page's history (PRD 11). */
export function configHistory(ctx: OrgCtx, kind: Kind) {
  return withOrg(
    ctx,
    async (tx) => {
      await currentVersions(tx, ctx.orgId); // seeds version 1 on a first read
      return tx.deskConfigVersion.findMany({ where: { orgId: ctx.orgId, kind }, orderBy: { version: 'desc' }, select: { version: true, doc: true, createdAt: true, createdById: true } });
    },
    { atomic: false },
  );
}
