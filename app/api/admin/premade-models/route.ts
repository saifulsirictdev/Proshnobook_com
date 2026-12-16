import { admin } from "@/lib/guard";
import { db } from "@/lib/db";
import {
  ensurePremadeTable,
  parsePremadeModel,
  premadeItemCounts,
  type PremadeModelInput,
} from "@/lib/premade-model";
import { bankSameOrigin } from "@/lib/question-bank-origin";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const listSchema = z.object({
  category: z.string().trim().min(1).max(100),
  subject: z.string().trim().min(1).max(200),
  variant: z.enum(["MCQ", "CQ"]),
});

/** List premade models in the pool for a scope. */
export async function GET(req: Request) {
  try {
    await admin();
  } catch {
    return reply({ error: "শুধু Admin-এর অনুমতি আছে।" }, 403);
  }
  try {
    await ensurePremadeTable(db);
  } catch {
    return reply({ error: "ডেটাবেস প্রস্তুত হচ্ছে, আবার চেষ্টা করুন।" }, 503);
  }
  try {
    const url = new URL(req.url);
    const scope = listSchema.parse(Object.fromEntries(url.searchParams));
    const rows = await db.premadeModel.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        category: true,
        subject: true,
        variant: true,
        title: true,
        minutes: true,
        totalMarks: true,
        source: true,
        createdAt: true,
      },
    });
    return reply({ models: rows });
  } catch (e) {
    return reply(
      { error: e instanceof Error ? e.message : "তালিকা লোড হয়নি।" },
      400,
    );
  }
}

const saveSchema = z.object({
  action: z.enum(["check", "save"]),
  title: z.string().trim().min(1).max(300).optional(),
  raw: z.string().min(1),
});

/** Check or save a premade model JSON into the pool. */
export async function POST(req: Request) {
  let actor;
  try {
    actor = await admin();
    if (!actor.id) throw Error();
  } catch {
    return reply({ error: "শুধু Admin-এর অনুমতি আছে।" }, 403);
  }
  // Cookie-authenticated JSON endpoint: do not allow cross-site submissions.
  if (!bankSameOrigin(req))
    return reply({ error: "শুধু একই origin-এর Admin অনুরোধ গ্রহণ করা হয়।" }, 403);

  try {
    const body = saveSchema.parse(await req.json());
    let model: PremadeModelInput;
    try {
      model = parsePremadeModel(body.raw);
    } catch (e) {
      return reply(
        { error: e instanceof Error ? e.message : "JSON যাচাই হয়নি।" },
        400,
      );
    }

    try {
      await ensurePremadeTable(db);
    } catch {
      return reply({ error: "ডেটাবেস প্রস্তুত হচ্ছে, আবার চেষ্টা করুন।" }, 503);
    }

    if (body.action === "check") {
      return reply({
        ok: true,
        preview: {
          category: model.category,
          subject: model.subject,
          variant: model.variant,
          title: model.title,
          minutes: model.minutes,
          totalMarks: model.totalMarks,
          itemCount: model.items.length,
          counts: premadeItemCounts(model.items),
        },
      });
    }

    // action === "save"
    const row = await db.premadeModel.create({
      data: {
        category: model.category,
        subject: model.subject,
        variant: model.variant,
        title: model.title,
        minutes: model.minutes,
        totalMarks: model.totalMarks,
        items: model.items as never,
        settings: model.settings as never,
        source: "admin-import",
      },
    });
    revalidatePath("/admin/model-test/premade");
    return reply({ ok: true, id: row.id });
  } catch (e) {
    return reply(
      { error: e instanceof Error ? e.message : "সংরক্ষণ করা যায়নি।" },
      400,
    );
  }
}
