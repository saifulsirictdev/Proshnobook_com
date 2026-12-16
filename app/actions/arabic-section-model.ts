"use server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  arabicSectionMissingMessage,
  arabicSectionSubjectConfig,
  pickArabicSectionItems,
} from "@/lib/madrasa-arabic-model";

/**
 * Arabic section written Auto Model (owner pivot 2026-12-16):
 * দাখিল ৬ষ্ঠ/৭ম/৮ম আরবি ১ম ও ২য় পত্র and দাখিল ৯ম-১০ম আরবি ১ম ও
 * ২য় পত্র. Like the English item blueprint: randomly pick ONE
 * approved, Auto-Model-eligible full-section item from EACH
 * paper-section category and assemble the full 100-mark model
 * (৬-৮ ১ম: الف/ب/ج/د; ৬-৮ ২য়: الف/ب/ج; ৯-১০ ১ম: الف/ب/ج/د/هـ, each
 * ২০; ৯-১০ ২য়: الف ৫৫ + ب ৪৫). Note single
 * questions (autoModelEligible=false) are never picked.
 * No AI, no quota, no partial model: a section without an approved
 * item stops the model and names the missing section(s).
 */
export async function assembleArabicSectionModel(
  category: string,
  subject: string,
) {
  const user = (await auth())?.user;
  if (!user?.id || user.role === "STUDENT")
    return { ok: false as const, error: "শিক্ষক অ্যাকাউন্টে লগইন করুন।" };
  const config = arabicSectionSubjectConfig(category, subject);
  if (!config)
    return {
      ok: false as const,
      error: "এই শ্রেণি–বিষয়ে section model প্রযোজ্য নয়।",
    };

  try {
    const rows = await db.question.findMany({
      where: {
        // Legacy grouped rows are class-8 stock until re-import migrates.
        category:
          category === "Madrasa class_8"
            ? { in: [category, "Madrasa class_6_8"] }
            : category,
        subject,
        approved: true,
        topic: { in: config.sections.map((s) => s.topic) },
      },
      select: { id: true, topic: true, correct: true, options: true },
      orderBy: { createdAt: "desc" },
    });
    const pick = pickArabicSectionItems(rows, Math.random, config);
    if (!pick.ok)
      return {
        ok: false as const,
        error: arabicSectionMissingMessage(pick.missing),
        missing: pick.missing,
      };
    return { ok: true as const, ids: pick.ids };
  } catch {
    return {
      ok: false as const,
      error: "প্রশ্নভান্ডার লোড হয়নি। আবার চেষ্টা করুন।",
    };
  }
}
