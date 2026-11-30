import { loadPublicPosts } from "@/lib/public-content-read-model";

export async function popularTags(limit = 12): Promise<[string, number][]> {
  const rows = await loadPublicPosts({ take: 500 }).catch(() => []);
  const count = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return Array.from(count.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit);
}
