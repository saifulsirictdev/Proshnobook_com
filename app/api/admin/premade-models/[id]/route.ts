import { admin } from "@/lib/guard";
import { ensurePremadeTable } from "@/lib/premade-model";
import { db } from "@/lib/db";
import { bankSameOrigin } from "@/lib/question-bank-origin";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Delete a premade model from the pool. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await admin();
  } catch {
    return reply({ error: "শুধু Admin-এর অনুমতি আছে।" }, 403);
  }
  if (!bankSameOrigin(_req))
    return reply({ error: "শুধু একই origin-এর Admin অনুরোধ গ্রহণ করা হয়।" }, 403);

  try {
    await ensurePremadeTable(db);
  } catch {
    return reply({ error: "ডেটাবেস প্রস্তুত হচ্ছে, আবার চেষ্টা করুন।" }, 503);
  }

  const { id } = await params;
  if (id.length > 200) return reply({ error: "অবৈধ ID" }, 400);

  try {
    await db.premadeModel.delete({ where: { id } });
    revalidatePath("/admin/model-test/premade");
    return reply({ ok: true });
  } catch {
    return reply({ error: "মডেল মেয়াদ হয়নি।" }, 400);
  }
}
