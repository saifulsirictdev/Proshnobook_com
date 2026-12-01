import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { recordReadRoute, observedCanonical } from "./read-route-telemetry.cjs";
import { ITEM_HASH_SQL, REVISION_SQL, readMode, targetURL, verifiedPayloads, manifest } from "./question-read-model-core.cjs";

import { neonTargetURL, neonReadMode } from "./neon-database-url.cjs";

import { createVerifiedCache } from "./verified-question-cache.cjs";

type Scope = { categories: string[]; subject: string; topics?: string[] };
type ModelRow = { id: string; text: string; topic: string; options: Prisma.JsonValue; correct: string; explanation: string };
type Header = { id: string; revision: string };
type Item = Header & { computedRevision: string; payload: ModelRow; sourceCapturedAt: Date };
const globalTarget = globalThis as unknown as { questionReadTarget?: PrismaClient; verifiedQuestionCache?: ReturnType<typeof createVerifiedCache> };
function target() {
  return globalTarget.questionReadTarget ??= new PrismaClient({
    datasourceUrl: process.env.NEON_QUESTION_DATABASE_URL
      ? neonTargetURL(process.env.NEON_QUESTION_DATABASE_URL, process.env.DATABASE_URL)
      : targetURL(process.env.QUESTION_DATABASE_URL, process.env.DATABASE_URL), log: [],
  });
}
function configuredMode() {
  return process.env.NEON_QUESTION_DATABASE_URL
    ? neonReadMode(process.env, "NEON_QUESTION_DATABASE_URL", "NEON_QUESTION_READ_MODE")
    : readMode(process.env);
}

/** Internal authenticated model stock: approved payloads may use the verified
 * read-copy; unapproved private drafts ALWAYS come directly from canonical.
 * The caller derives privateSource from its authenticated user's ID, never input.
 * No permission, ownership or balance is cached. Preserve approved-first ordering
 * and the 10,001 sentinel across the combined result, including outage fallback.
 */
export async function loadVisibleModelRows(scope: Scope, privateSource: string): Promise<ModelRow[]> {
  if (!/^AI_PENDING:[0-9a-f]{64}$/.test(privateSource)) throw Error("INVALID_PRIVATE_SOURCE");
  const filter = { category: { in: scope.categories }, subject: scope.subject,
    ...(scope.topics ? { topic: { in: scope.topics } } : {}) };
  const canonical = () => db.question.findMany({
    where: { ...filter, OR: [{ approved: true }, { approved: false, source: privateSource }] },
    select: { id: true, text: true, topic: true, options: true, correct: true, explanation: true },
    orderBy: [{ approved: "desc" as const }, { id: "asc" as const }], take: 10001,
  });
  // Off/shadow retain the established single canonical query. No duplicate reads
  // or accidental enablement just because a target connection string exists.
  const visibleMode = configuredMode();
  if (visibleMode !== "read") return observedCanonical(canonical, "visible_questions", visibleMode === "shadow" ? "canonical_shadow" : "canonical_off", process.env);
  const approved = await loadApprovedModelRows(scope);
  if (approved.length >= 10001) return approved;
  const drafts = await db.question.findMany({
    where: { ...filter, approved: false, source: privateSource },
    select: { id: true, text: true, topic: true, options: true, correct: true, explanation: true },
    orderBy: { id: "asc" }, take: 10001 - approved.length,
  });
  recordReadRoute("visible_questions", "canonical_private", process.env);
  // A concurrent approval change can move a row between the two snapshots.
  // Re-read once canonically instead of returning duplicates or losing the bound.
  const approvedIds = new Set(approved.map(row => row.id));
  if (drafts.some(row => approvedIds.has(row.id))) return observedCanonical(canonical, "visible_questions", "canonical_conflict", process.env);
  return [...approved, ...drafts];
}

/** Internal approved-stock model assembly ONLY. This never serves question content
 * to a browser and does not replace checkout/entitlement or owner-draft reads.
 * Callers must authenticate before invoking it. Missing/stale/unavailable target
 * falls back to current canonical approved data, never to stale target content.
 */
export async function loadApprovedModelRows(scope: Scope): Promise<ModelRow[]> {
  const where = { category: { in: scope.categories }, subject: scope.subject, approved: true,
    ...(scope.topics ? { topic: { in: scope.topics } } : {}) };
  const canonical = () => db.question.findMany({ where,
    select: { id: true, text: true, topic: true, options: true, correct: true, explanation: true },
    orderBy: { id: "asc" }, take: 10001 });
  const mode = configuredMode();
  if (mode === "off") return observedCanonical(canonical, "approved_questions", "canonical_off", process.env);
  try {
    if (!scope.categories.length || scope.categories.length > 20 || !scope.subject || (scope.topics?.length ?? 0) > 1000) throw Error("INVALID_SCOPE");
    // Neon checks approval, scope and a SHA256 of ALL replicated fields on EVERY
    // read. No xmin/TTL-only authorization; edits, deletion and revocation take
    // effect at this canonical SELECT's snapshot, as for a normal source read.
    // One constant SELECT, no transaction setup roundtrips or source mutation.
    // Every field hash and approval is still read from canonical on EVERY request.
    const headers = await db.$queryRaw<Header[]>(Prisma.sql`SELECT q."id",${Prisma.raw(REVISION_SQL)} AS revision
      FROM public."Question" q WHERE q."approved"=true
      AND q."category" IN (${Prisma.join(scope.categories)}) AND q."subject"=${scope.subject}
      ${scope.topics ? (scope.topics.length ? Prisma.sql`AND q."topic" IN (${Prisma.join(scope.topics)})` : Prisma.sql`AND false`) : Prisma.empty}
      ORDER BY q."id" ASC LIMIT 10001`);
    if (!headers.length) { recordReadRoute("approved_questions", "empty", process.env); return []; }
    const signature = manifest(headers);
    const cacheKey = JSON.stringify([scope.categories, scope.subject, scope.topics ?? null]);
    const cache = process.env.NEON_QUESTION_DATABASE_URL && process.env.NEON_QUESTION_CACHE !== "off"
      ? (globalTarget.verifiedQuestionCache ??= createVerifiedCache()) : null;
    const cached = cache?.get(cacheKey, signature) as ModelRow[] | null | undefined;
    if (cached) {
      if (mode === "shadow") return observedCanonical(canonical, "approved_questions", "canonical_shadow", process.env);
      recordReadRoute("approved_questions", "cache", process.env);
      return cached;
    }
    const items = await target().$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
      return tx.$queryRaw<Item[]>(Prisma.sql`SELECT i.id,i.revision,i.payload,s."sourceCapturedAt",${Prisma.raw(ITEM_HASH_SQL)} AS "computedRevision"
        FROM public."QuestionReadHead" h
        JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId"
        JOIN public."QuestionReadItem" i ON i."snapshotId"=s.id
        JOIN jsonb_to_recordset(${JSON.stringify(headers)}::jsonb) AS wanted(id text,revision text)
          ON wanted.id=i.id AND wanted.revision=i.revision
        WHERE h.key='approved-v1' AND s."publishedAt" IS NOT NULL
          AND s."sourceCapturedAt">CURRENT_TIMESTAMP-INTERVAL '24 hours'`);
    }, { maxWait: 10000, timeout: 12000 });
    const rows = verifiedPayloads(headers, items) as ModelRow[];
    const validUntil = Math.min(...items.map(item => new Date(item.sourceCapturedAt).getTime() + 24 * 60 * 60 * 1000));
    cache?.set(cacheKey, signature, rows, validUntil);
    if (mode === "shadow") return observedCanonical(canonical, "approved_questions", "canonical_shadow", process.env);
    recordReadRoute("approved_questions", "target", process.env);
    return rows;
  } catch {
    // No raw errors, payloads or URLs in logs. Same authority for every fallback.
    return observedCanonical(canonical, "approved_questions", "canonical_fallback", process.env);
  }
}
