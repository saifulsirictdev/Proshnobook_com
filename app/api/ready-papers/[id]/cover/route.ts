import { db } from "@/lib/db";
import { READY_PREFIX, parseReady } from "@/lib/ready-papers";
import { readyPaperCover } from "@/lib/ready-paper-cover";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function publicPaper(raw: string | undefined) {
  const p = raw ? parseReady(raw) : null;
  return p && p.published && !p.deletedAt && (!p.ownerId || p.moderation === "approved") ? p : null;
}
function unavailable(status = 404) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) return unavailable();
  try {
    const row = await db.setting.findUnique({ where: { key: READY_PREFIX + id } });
    const paper = publicPaper(row?.value);
    if (!paper || paper.id !== id) return unavailable();
    const image = await readyPaperCover(paper.url, paper.at);
    // Check removal/moderation/source replacement again after potentially slow I/O.
    const latest = publicPaper((await db.setting.findUnique({ where: { key: READY_PREFIX + id } }))?.value);
    if (!latest || latest.id !== id || latest.url !== paper.url || latest.at !== paper.at) return unavailable();
    return new Response(Uint8Array.from(image), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(image.byteLength),
        "Cache-Control": "public, max-age=300, s-maxage=300",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": 'inline; filename="first-page.jpg"',
      },
    });
  } catch {
    // No PDF, storage details, private metadata or stack traces in failure bodies.
    return unavailable(503);
  }
}
