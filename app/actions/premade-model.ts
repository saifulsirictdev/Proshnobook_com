"use server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  ensurePremadeTable,
  pickPremadeModel,
  premadeItems,
  premadeSettings,
  type PremadeModelRow,
} from "@/lib/premade-model";

/**
 * Pick a random premade model from the admin-imported pool for the given
 * category/subject/variant. Returns the ready model (items + settings) so the
 * editor loads it as-is — no DB assembly, no AI, no quota.
 * Falls back to null when the pool is empty for this scope.
 */
export async function pickPremadeModelAction(category: string, subject: string, variant: "MCQ" | "CQ") {
  const user = (await auth())?.user;
  if (!user?.id || user.role === "STUDENT")
    return { ok: false as const, error: "শিক্ষক অ্যাকাউন্টে লগইন করুন।" };

  try {
    await ensurePremadeTable(db);
    const rows = (await db.premadeModel.findMany({
      where: {
        // Legacy grouped pool models are class-8 models.
        category:
          category === "Madrasa class_8"
            ? { in: [category, "Madrasa class_6_8"] }
            : category,
        subject,
        variant,
      },
      orderBy: { createdAt: "desc" },
    })) as unknown as PremadeModelRow[];

    const chosen = pickPremadeModel(rows);
    if (!chosen) return { ok: false as const, error: "এই শ্রেণি–বিষয়ের জন্য প্রস্তুত মডেল পুল ফাঁকা।" };

    const items = premadeItems(chosen.items);
    const settings = premadeSettings(chosen.settings);

    return {
      ok: true as const,
      model: {
        id: chosen.id,
        title: chosen.title,
        minutes: chosen.minutes,
        totalMarks: chosen.totalMarks,
        items,
        settings,
      },
    };
  } catch {
    return { ok: false as const, error: "প্রস্তুত মডেল পুল লোড হয়নি। আবার চেষ্টা করুন।" };
  }
}
