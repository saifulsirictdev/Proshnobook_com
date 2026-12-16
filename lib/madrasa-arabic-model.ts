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

/**
 * Owner pivot 2026-12-16 evening — দাখিল ৬ষ্ঠ–৮ম আরবি ১ম পত্র ONLY.
 *
 * This one subject no longer uses whole-paper ready JSON for the written
 * (CQ) variant. Its paper is four fixed sections (from the owner's
 * Model_Test.pdf: পূর্ণমান ১০০, সময় ৩ ঘণ্টা); the owner adds one whole
 * section set per category item in the question bank, and Auto Model —
 * like the English item blueprint — randomly picks ONE approved item from
 * EACH section category and assembles the full 100-mark model.
 * The MCQ variant of this subject and every other Arabic paper keep the
 * ready-JSON rule above.
 */
export const ARABIC_1ST_68_CATEGORY = "Madrasa class_6_8";
// Derived from the catalog so the stored subject string matches verbatim.
export const ARABIC_1ST_68_SUBJECT =
  MADRASA_CLASSES.find((c) => c.class === ARABIC_1ST_68_CATEGORY)?.subjects.find(
    (s) => s.name.startsWith("আরবি ১ম পত্র"),
  )?.name ?? "";

export const ARABIC_1ST_68_SECTIONS = [
  { id: "d68_ar1_sec_madrus", topic: "(الف) النص المدروس (৩২ নম্বর)", marks: 32 },
  {
    id: "d68_ar1_sec_ghayr_madrus",
    topic: "(ب) النص غير المدروس (১৮ নম্বর)",
    marks: 18,
  },
  { id: "d68_ar1_sec_nazm", topic: "(ج) النظم (২০ নম্বর)", marks: 20 },
  {
    id: "d68_ar1_sec_mufradat",
    topic: "(د) اختبار المفردات والكتابة (৩০ নম্বর)",
    marks: 30,
  },
] as const;

export const ARABIC_1ST_68_TOTAL_MARKS = ARABIC_1ST_68_SECTIONS.reduce(
  (n, s) => n + s.marks,
  0,
);
export const ARABIC_1ST_68_MINUTES = 180;

export function isArabic1st68SectionSubject(
  category: string,
  subject: string,
): boolean {
  return (
    category === ARABIC_1ST_68_CATEGORY && subject === ARABIC_1ST_68_SUBJECT
  );
}

/**
 * Admin topic list for this subject: ONLY the four section topics.
 * Catalog topics are already just the sections, but DB scope topics from
 * older stock (e.g. একবচন ও বহুবচন) must not leak back into the list.
 * Every other subject keeps its merged catalog+DB topics unchanged.
 */
/**
 * A paper item that is one whole Arabic section set. Such items carry
 * their own section heading + الدرجات line, so the paper renderer must
 * not prefix a question serial ("০১।") or a marks badge ("[১]").
 */
export function isArabicSectionPaperItem(item: {
  category?: string;
  subject?: string;
  topic?: string;
}): boolean {
  if (!ARABIC_1ST_68_SECTIONS.some((s) => s.topic === item.topic))
    return false;
  return (
    item.category === ARABIC_1ST_68_CATEGORY ||
    item.subject === ARABIC_1ST_68_SUBJECT ||
    (!item.category && !item.subject)
  );
}

export function restrictArabic1st68Topics(
  category: string,
  subject: string,
  topics: string[],
): string[] {
  if (!isArabic1st68SectionSubject(category, subject)) return topics;
  return ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
}

/**
 * Preparation exemption for the section subject: returns the section topics
 * to list (requested subset or all four) when AI preparation must be skipped
 * entirely — no generation, no daily preparation-batch quota — or null for
 * every other subject, which keeps the existing preparation flow.
 */
export function arabicSectionPreparationTopics(
  category: string,
  subject: string,
  requested: string[] = [],
): string[] | null {
  if (!isArabic1st68SectionSubject(category, subject)) return null;
  const sections = ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  const subset = [...new Set(requested)].filter((topic) =>
    sections.includes(topic as (typeof sections)[number]),
  );
  return subset.length ? subset : sections;
}

/** Ready-JSON pool rule, excluding the section-assembled written variant. */
export function isMadrasaArabicReadyJson(
  category: string,
  subject: string,
  variant: string,
): boolean {
  if (!isMadrasaArabicPaper(category, subject)) return false;
  return !(isArabic1st68SectionSubject(category, subject) && variant === "CQ");
}

export type ArabicSectionRow = {
  id: string;
  topic: string;
  correct?: string | null;
  options?: unknown;
};

/**
 * A section item is a whole written set stored as ONE question-bank row
 * under the section topic: CQ (stimulus + sub-questions) or SHORT (the full
 * section text). MCQ rows are never section items.
 */
export function isArabicSectionItem(row: ArabicSectionRow): boolean {
  if (!ARABIC_1ST_68_SECTIONS.some((s) => s.topic === row.topic)) return false;
  if (row.correct && row.correct.trim()) return false;
  const o =
    row.options && typeof row.options === "object" && !Array.isArray(row.options)
      ? (row.options as Record<string, unknown>)
      : {};
  const choices = ["A", "B", "C", "D"].filter(
    (k) => typeof o[k] === "string" && (o[k] as string).trim(),
  );
  return choices.length < 4;
}

export type ArabicSectionPick =
  | { ok: true; ids: string[] }
  | { ok: false; missing: string[] };

/** Pick one random item per section, preserving الف→ب→ج→د order. */
export function pickArabicSectionItems(
  rows: ArabicSectionRow[],
  random: () => number = Math.random,
): ArabicSectionPick {
  const ids: string[] = [];
  const missing: string[] = [];
  for (const section of ARABIC_1ST_68_SECTIONS) {
    const pool = rows.filter(
      (row) => row.topic === section.topic && isArabicSectionItem(row),
    );
    if (!pool.length) {
      missing.push(section.topic);
      continue;
    }
    const index = Math.min(
      pool.length - 1,
      Math.max(0, Math.floor(random() * pool.length)),
    );
    ids.push(pool[index].id);
  }
  return missing.length ? { ok: false, missing } : { ok: true, ids };
}

export function arabicSectionMissingMessage(missing: string[]): string {
  return `এই অংশগুলোতে এখনো অনুমোদিত প্রশ্ন যোগ হয়নি: ${missing.join("، ")}। সব অংশে প্রশ্ন থাকলেই পূর্ণ model তৈরি হবে।`;
}
