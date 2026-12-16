"use server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  ARABIC_1ST_68_SECTIONS,
  arabicSectionMissingMessage,
  isArabic1st68SectionSubject,
  pickArabicSectionItems,
} from "@/lib/madrasa-arabic-model";

/**
 * দাখিল ৬ষ্ঠ–৮ম আরবি ১ম পত্র written Auto Model (owner pivot 2026-12-16).
 *
 * Like the English item blueprint: randomly pick ONE approved question-bank
 * item from EACH of the four paper-section categories
 * (الف النص المدروس ৩২ · ب النص غير المدروس ১৮ · ج النظم ২০ ·
 * د اختبار المفردات والكتابة ৩০) and assemble the full 100-mark model.
 * No AI, no quota, no partial model: a section without an approved item
 * stops the model and names the missing section(s).
 */
export async function assembleArabicSectionModel(
  category: string,
  subject: string,
) {
  const user = (await auth())?.user;
  if (!user?.id || user.role === "STUDENT")
    return { ok: false as const, error: "শিক্ষক অ্যাকাউন্টে লগইন করুন।" };
  if (!isArabic1st68SectionSubject(category, subject))
    return {
      ok: false as const,
      error: "এই শ্রেণি–বিষয়ে section model প্রযোজ্য নয়।",
    };

  try {
    const rows = await db.question.findMany({
      where: {
        category,
        subject,
        approved: true,
        topic: { in: ARABIC_1ST_68_SECTIONS.map((s) => s.topic) },
      },
      select: { id: true, topic: true, correct: true, options: true },
      orderBy: { createdAt: "desc" },
    });
    const pick = pickArabicSectionItems(rows);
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
