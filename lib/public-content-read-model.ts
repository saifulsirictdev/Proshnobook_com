import "server-only";
import { Prisma, PrismaClient, type Post, type Page } from "@prisma/client";
import { db } from "@/lib/db";
import { recordReadRoute, observedCanonical } from "./read-route-telemetry.cjs";
import { neonTargetURL, neonReadMode } from "./neon-database-url.cjs";

type Table = "Post" | "Page";
type Header = { id: string; revision: string };
type Item = Header & { payload: Record<string, unknown> };
const globalContent = globalThis as unknown as { neonContentReadTarget?: PrismaClient };
function target() {
  return globalContent.neonContentReadTarget ??= new PrismaClient({
    datasourceUrl: neonTargetURL(process.env.NEON_CONTENT_DATABASE_URL, process.env.DATABASE_URL), log: [],
  });
}
const mode = () => neonReadMode(process.env, "NEON_CONTENT_DATABASE_URL", "NEON_CONTENT_READ_MODE");
const hash = Prisma.raw("encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex')");
async function verified(table: Table, where: Prisma.Sql, limit: number, ordered: boolean): Promise<Record<string, unknown>[]> {
  const relation = Prisma.raw(table === "Post" ? 'public."Post"' : 'public."Page"');
  const headers = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
    return tx.$queryRaw<Header[]>(Prisma.sql`SELECT r.id,${hash} AS revision FROM ${relation} r
      WHERE ${where} ${ordered ? Prisma.sql`ORDER BY r."createdAt" DESC,r.id ASC` : Prisma.sql`ORDER BY r.id ASC`} LIMIT ${limit}`);
  }, { maxWait: 10000, timeout: 12000 });
  if (!headers.length) return [];
  const rows = await target().$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
    return tx.$queryRaw<Item[]>(Prisma.sql`SELECT r.id,${hash} AS revision,to_jsonb(r) AS payload FROM ${relation} r
      JOIN jsonb_to_recordset(${JSON.stringify(headers)}::jsonb) AS wanted(id text,revision text) ON wanted.id=r.id
      WHERE EXISTS (SELECT 1 FROM public."ContentReadState" s WHERE s.key='public-v1' AND s."capturedAt">CURRENT_TIMESTAMP-INTERVAL '24 hours')`);
  }, { maxWait: 10000, timeout: 12000 });
  const items = new Map(rows.map(row => [row.id, row]));
  if (rows.length !== headers.length || items.size !== rows.length) throw Error("INCOMPLETE_CONTENT_COPY");
  return headers.map(header => {
    const row = items.get(header.id);
    if (!row || row.revision !== header.revision || row.payload?.id !== header.id ||
      (table === "Post" && row.payload.published !== true)) throw Error("STALE_CONTENT_COPY");
    const payload = { ...row.payload, createdAt: new Date(String(row.payload.createdAt)),
      ...(table === "Page" ? { updatedAt: new Date(String(row.payload.updatedAt)) } : {}) };
    if (!Number.isFinite(payload.createdAt.getTime())) throw Error("INVALID_CONTENT_DATE");
    return payload;
  });
}
/** Public published lists only. Admin writes, drafts and post view counters stay canonical.
 * Current source hashes are mandatory: unpublish/edit/delete immediately rejects old copy.
 */
export async function loadPublicPosts(options: { take?: number; tag?: string } = {}): Promise<Post[]> {
  const take = options.take ?? 60;
  if (!Number.isInteger(take) || take < 1 || take > 500) throw Error("INVALID_CONTENT_LIMIT");
  const canonical = () => db.post.findMany({ where: { published: true, ...(options.tag ? { tags: { has: options.tag } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], take });
  if (mode() === "off") return observedCanonical(canonical, "public_posts", "canonical_off", process.env);
  try {
    const where = Prisma.sql`r.published=true ${options.tag ? Prisma.sql`AND ${options.tag}=ANY(r.tags)` : Prisma.empty}`;
    const rows = await verified("Post", where, take, true);
    if (mode() === "shadow") return observedCanonical(canonical, "public_posts", "canonical_shadow", process.env);
    recordReadRoute("public_posts", rows.length ? "target" : "empty", process.env);
    return rows as unknown as Post[];
  } catch { return observedCanonical(canonical, "public_posts", "canonical_fallback", process.env); }
}
export async function loadPublicPage(slug: string): Promise<Page | null> {
  const canonical = () => db.page.findUnique({ where: { slug } });
  if (mode() === "off") return observedCanonical(canonical, "public_page", "canonical_off", process.env);
  try {
    const rows = await verified("Page", Prisma.sql`r.slug=${slug}`, 1, false);
    if (mode() === "shadow") return observedCanonical(canonical, "public_page", "canonical_shadow", process.env);
    recordReadRoute("public_page", rows.length ? "target" : "empty", process.env);
    return (rows[0] as unknown as Page) ?? null;
  } catch { return observedCanonical(canonical, "public_page", "canonical_fallback", process.env); }
}
