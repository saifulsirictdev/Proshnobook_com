import { MADRASA_CLASSES } from "./madrasa-data";

/**
 * Madrasa Arabic 1st + 2nd paper ready-model rule (owner decision 2026-12-16).
 *
 * For these subjects ONLY, Auto Model serves a ready JSON model from the
 * admin premade pool (random pick, opened as-is in the editor). If the pool
 * has no model for the subject/variant, Auto Model stops with
 * "model তৈরি নেই" — it never falls back to database/AI assembly.
 * Every other subject keeps the existing behavior.
 *
 * Pairs are derived from the madrasa catalog itself so the exact stored
 * category/subject strings can never drift from the catalog spelling.
 * বালাগাত ও মানতিক is deliberately outside this rule.
 */
function isArabicPaperName(name: string): boolean {
  if (!name.startsWith("আরবি ")) return false;
  return (
    name.includes("১ম পত্র") ||
    name.includes("২য় পত্র") ||
    name.includes("২য় পত্র") ||
    name.startsWith("আরবি সাহিত্য")
  );
}

export const MADRASA_ARABIC_PAPERS: readonly {
  category: string;
  subject: string;
}[] = MADRASA_CLASSES.flatMap((entry) =>
  entry.subjects
    .filter((subject) => isArabicPaperName(subject.name))
    .map((subject) => ({ category: entry.class, subject: subject.name })),
);

export function isMadrasaArabicPaper(
  category: string,
  subject: string,
): boolean {
  return MADRASA_ARABIC_PAPERS.some(
    (pair) => pair.category === category && pair.subject === subject,
  );
}

export const MADRASA_ARABIC_NO_MODEL_MESSAGE =
  "এই বিষয়ের জন্য এখনো model তৈরি নেই।";
