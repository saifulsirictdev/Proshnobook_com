import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { ITEM_HASH_SQL, REVISION_SQL, readMode, targetURL, verifiedPayloads } from "./question-read-model-core.cjs";

import { neonTargetURL, neonReadMode } from "./neon-database-url.cjs";

type Scope = { categories: string[]; subject: string; topics?: string[] };
type ModelRow = { id: string; text: string; topic: string; options: Prisma.JsonValue; correct: string; explanation: string };
type Header = { id: string; revision: string };
type Item = Header & { computedRevision: string; payload: ModelRow };
const globalTarget = globalThis as unknown as { questionReadTarget?: PrismaClient };
function target() {
  return globalTarget.questionReadTarget ??= new PrismaClient({
    datasourceUrl: process.env.NEON_QUESTION_DATABASE_URL
      ? neonTargetURL(process.env.NEON_QUESTION_DATABASE_URL, process.env.DATABASE_URL)
      : targetURL(process.env.QUESTION_DATABASE_URL, process.env.DATABASE_URL), log: [],
  });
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
  const mode = process.env.NEON_QUESTION_DATABASE_URL
    ? neonReadMode(process.env, "NEON_QUESTION_DATABASE_URL", "NEON_QUESTION_READ_MODE")
    : readMode(process.env);
  if (mode === "off") return canonical();
  try {
    if (!scope.categories.length || scope.categories.length > 20 || !scope.subject || (scope.topics?.length ?? 0) > 1000) throw Error("INVALID_SCOPE");
    // Neon checks approval, scope and a SHA256 of ALL replicated fields on EVERY
    // read. No xmin/TTL-only authorization; edits, deletion and revocation take
    // effect at this canonical SELECT's snapshot, as for a normal source read.
    const headers = await db.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
      return tx.$queryRaw<Header[]>(Prisma.sql`SELECT q."id",${Prisma.raw(REVISION_SQL)} AS revision
        FROM public."Question" q WHERE q."approved"=true
        AND q."category" IN (${Prisma.join(scope.categories)}) AND q."subject"=${scope.subject}
        ${scope.topics ? (scope.topics.length ? Prisma.sql`AND q."topic" IN (${Prisma.join(scope.topics)})` : Prisma.sql`AND false`) : Prisma.empty}
        ORDER BY q."id" ASC LIMIT 10001`);
    }, { maxWait: 10000, timeout: 12000 });
    if (!headers.length) return [];
    const items = await target().$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
      return tx.$queryRaw<Item[]>(Prisma.sql`SELECT i.id,i.revision,i.payload,${Prisma.raw(ITEM_HASH_SQL)} AS "computedRevision"
        FROM public."QuestionReadHead" h
        JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId"
        JOIN public."QuestionReadItem" i ON i."snapshotId"=s.id
        JOIN jsonb_to_recordset(${JSON.stringify(headers)}::jsonb) AS wanted(id text,revision text)
          ON wanted.id=i.id AND wanted.revision=i.revision
        WHERE h.key='approved-v1' AND s."publishedAt" IS NOT NULL
          AND s."sourceCapturedAt">CURRENT_TIMESTAMP-INTERVAL '24 hours'`);
    }, { maxWait: 10000, timeout: 12000 });
    const rows = verifiedPayloads(headers, items) as ModelRow[];
    if (mode === "shadow") return canonical();
    return rows;
  } catch {
    // No raw errors, payloads or URLs in logs. Same authority for every fallback.
    return canonical();
  }
}
