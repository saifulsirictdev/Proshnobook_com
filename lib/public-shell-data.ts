import "server-only";
import { db } from "@/lib/db";
import { createPublicMetadataCache } from "./public-metadata-cache.cjs";

// ONLY already-public display text. Thirty-second per-process bound; no auth,
// private records, page body, PDF location, balance, entitlement or question data.
const noticeCache = createPublicMetadataCache();
const footerCache = createPublicMetadataCache();
export async function publicNotice(): Promise<{ text: string } | null> {
  return noticeCache(() => db.notice.findFirst({
    where: { active: true }, orderBy: { createdAt: "desc" }, select: { text: true },
  }), { bypass: process.env.PUBLIC_METADATA_CACHE === "off" }).catch(() => null);
}
export async function publicFooterPages(): Promise<{ slug: string; title: string }[]> {
  return footerCache(() => db.page.findMany({
    select: { slug: true, title: true }, orderBy: { title: "asc" },
  }), { bypass: process.env.PUBLIC_METADATA_CACHE === "off" }).catch(() => []);
}
