import {
  MADRASA_CLASSES,
  MADRASA_LEGACY_68_CATEGORY,
} from "./madrasa-data";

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
 * Owner pivot 2026-12-16 evening — আরবি ১ম পত্র, extended the same
 * evening to আরবি ২য় পত্র, then split per class: দাখিল ৬ষ্ঠ, ৭ম, ৮ম
 * are separate classes for every Madrasah subject and the imported
 * section items belong to class 8 only (৬ষ্ঠ/৭ম items added later).
 *
 * These two subjects no longer use whole-paper ready JSON for the written
 * (CQ) variant. Each paper is fixed sections (পূর্ণমান ১০০, সময় ৩ ঘণ্টা);
 * the owner adds one whole section set per category item in the question
 * bank, and Auto Model — like the English item blueprint — randomly picks
 * ONE approved item from EACH section category and assembles the full
 * 100-mark model. The MCQ variant of these subjects and every other
 * Arabic paper keep the ready-JSON rule above.
 *
 * ১ম পত্র sections: الف النص المدروس ৩২ · ب النص غير المدروس ১৮ ·
 * ج النظم ২০ · د اختبار المفردات والكتابة ৩০.
 * ২য় পত্র sections: الف القواعد ৩০ (قسم الصرف + قسم النحو) ·
 * ب اختبار القواعد ৩০ · ج الترجمة والإنشاء ৪০.
 */
/** Classes with the section system (separate ৬ষ্ঠ/৭ম/৮ম since 2026-12-16). */
export const ARABIC_SECTION_CATEGORIES = [
  "Madrasa class_6",
  "Madrasa class_7",
  "Madrasa class_8",
] as const;
export const ARABIC_8_CATEGORY = "Madrasa class_8";
/** Legacy grouped key; its section rows are class-8 stock. */
export const ARABIC_68_CATEGORY = MADRASA_LEGACY_68_CATEGORY;
export const ARABIC_1ST_68_CATEGORY = ARABIC_8_CATEGORY;
// Derived from the catalog so the stored subject strings match verbatim.
function catalogSubject68(prefixes: string[]): string {
  return (
    MADRASA_CLASSES.find((c) => c.class === ARABIC_8_CATEGORY)?.subjects.find(
      (s) => prefixes.some((prefix) => s.name.startsWith(prefix)),
    )?.name ?? ""
  );
}
export const ARABIC_1ST_68_SUBJECT = catalogSubject68(["আরবি ১ম পত্র"]);
export const ARABIC_2ND_68_SUBJECT = catalogSubject68([
  "আরবি ২য় পত্র",
  "আরবি ২য় পত্র",
]);

export type ArabicSection = { id: string; topic: string; marks: number };

export const ARABIC_1ST_68_SECTIONS: readonly ArabicSection[] = [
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
];

export const ARABIC_2ND_68_SECTIONS: readonly ArabicSection[] = [
  { id: "d68_ar2_sec_qawaid", topic: "(الف) القواعد (৩০ নম্বর)", marks: 30 },
  {
    id: "d68_ar2_sec_ikhtibar",
    topic: "(ب) اختبار القواعد (৩০ নম্বর)",
    marks: 30,
  },
  {
    id: "d68_ar2_sec_tarjama",
    topic: "(ج) الترجمة والإنشاء (৪০ নম্বর)",
    marks: 40,
  },
];

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function banglaNumber(n: number): string {
  return String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export type ArabicSectionSubjectConfig = {
  paper: "1st" | "2nd";
  category: string;
  subject: string;
  /** e.g. "আরবি ১ম পত্র" — derived from the catalog subject string. */
  shortSubject: string;
  sections: readonly ArabicSection[];
  totalMarks: number;
  minutes: number;
  /** "(الف) النص المدروس ৩২ · (ب) …" for banners/instructions. */
  sectionSummary: string;
};

function sectionConfig(
  paper: "1st" | "2nd",
  category: string,
  subject: string,
  sections: readonly ArabicSection[],
): ArabicSectionSubjectConfig {
  return {
    paper,
    category,
    subject,
    shortSubject: subject.split(" (")[0],
    sections,
    totalMarks: sections.reduce((n, s) => n + s.marks, 0),
    minutes: 180,
    sectionSummary: sections
      .map(
        (s) =>
          `${s.topic.replace(/ \([^)]*\)$/, "")} ${banglaNumber(s.marks)}`,
      )
      .join(" · "),
  };
}

export function arabicSectionConfigFor(
  paper: "1st" | "2nd",
  category: string,
): ArabicSectionSubjectConfig {
  return sectionConfig(
    paper,
    category,
    paper === "1st" ? ARABIC_1ST_68_SUBJECT : ARABIC_2ND_68_SUBJECT,
    paper === "1st" ? ARABIC_1ST_68_SECTIONS : ARABIC_2ND_68_SECTIONS,
  );
}
/** Class-8 configs (the imported stock's home); kept name for old callers. */
export const ARABIC_1ST_68_CONFIG = arabicSectionConfigFor(
  "1st",
  ARABIC_8_CATEGORY,
);
export const ARABIC_2ND_68_CONFIG = arabicSectionConfigFor(
  "2nd",
  ARABIC_8_CATEGORY,
);
export const ARABIC_SECTION_SUBJECTS: readonly ArabicSectionSubjectConfig[] =
  ARABIC_SECTION_CATEGORIES.flatMap((category) => [
    arabicSectionConfigFor("1st", category),
    arabicSectionConfigFor("2nd", category),
  ]);

export const ARABIC_1ST_68_TOTAL_MARKS = ARABIC_1ST_68_CONFIG.totalMarks;
export const ARABIC_1ST_68_MINUTES = ARABIC_1ST_68_CONFIG.minutes;
export const ARABIC_2ND_68_TOTAL_MARKS = ARABIC_2ND_68_CONFIG.totalMarks;
export const ARABIC_2ND_68_MINUTES = ARABIC_2ND_68_CONFIG.minutes;

/** Section-subject config for a category/subject pair, or null. */
export function arabicSectionSubjectConfig(
  category: string,
  subject: string,
): ArabicSectionSubjectConfig | null {
  return (
    ARABIC_SECTION_SUBJECTS.find(
      (config) => config.category === category && config.subject === subject,
    ) ?? null
  );
}

export function isArabicSectionSubject(
  category: string,
  subject: string,
): boolean {
  return arabicSectionSubjectConfig(category, subject) !== null;
}

export function isArabic1st68SectionSubject(
  category: string,
  subject: string,
): boolean {
  return category === ARABIC_8_CATEGORY && subject === ARABIC_1ST_68_SUBJECT;
}

export function isArabic2nd68SectionSubject(
  category: string,
  subject: string,
): boolean {
  return category === ARABIC_8_CATEGORY && subject === ARABIC_2ND_68_SUBJECT;
}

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
  return ARABIC_SECTION_SUBJECTS.some(
    (config) =>
      config.sections.some((s) => s.topic === item.topic) &&
      // Subject, when present, must be this paper's subject (both papers
      // share the category, so category alone cannot tell them apart).
      (item.subject
        ? item.subject === config.subject &&
          (!item.category ||
            item.category === config.category ||
            item.category === MADRASA_LEGACY_68_CATEGORY)
        : !item.category ||
          item.category === config.category ||
          item.category === MADRASA_LEGACY_68_CATEGORY),
  );
}

/**
 * Admin topic list for a section subject: ONLY its section topics.
 * Catalog topics are already just the sections, but DB scope topics from
 * older stock must not leak back into the list. Every other subject
 * keeps its merged catalog+DB topics unchanged.
 */
export function restrictArabicSectionTopics(
  category: string,
  subject: string,
  topics: string[],
): string[] {
  const config = arabicSectionSubjectConfig(category, subject);
  if (!config) return topics;
  return config.sections.map((s) => s.topic);
}

export const restrictArabic1st68Topics = restrictArabicSectionTopics;

/**
 * Preparation exemption for the section subjects: returns the section
 * topics to list (requested subset or all) when AI preparation must be
 * skipped entirely — no generation, no daily preparation-batch quota —
 * or null for every other subject, which keeps the existing flow.
 */
export function arabicSectionPreparationTopics(
  category: string,
  subject: string,
  requested: string[] = [],
): string[] | null {
  const config = arabicSectionSubjectConfig(category, subject);
  if (!config) return null;
  const sections = config.sections.map((s) => s.topic);
  const subset = [...new Set(requested)].filter((topic) =>
    sections.includes(topic),
  );
  return subset.length ? subset : sections;
}

/** Ready-JSON pool rule, excluding section-assembled written variants. */
export function isMadrasaArabicReadyJson(
  category: string,
  subject: string,
  variant: string,
): boolean {
  if (!isMadrasaArabicPaper(category, subject)) return false;
  return !(isArabicSectionSubject(category, subject) && variant === "CQ");
}

export type ArabicSectionRow = {
  id: string;
  topic: string;
  correct?: string | null;
  options?: unknown;
};

const ALL_SECTION_TOPICS = ARABIC_SECTION_SUBJECTS.flatMap((config) =>
  config.sections.map((s) => s.topic),
);

/**
 * A section item is a whole written set stored as ONE question-bank row
 * under the section topic: CQ (stimulus + sub-questions) or SHORT (the
 * full section text). MCQ rows are never section items.
 */
export function isArabicSectionItem(
  row: ArabicSectionRow,
  sections: readonly ArabicSection[] = [],
): boolean {
  const topics = sections.length
    ? sections.map((s) => s.topic)
    : ALL_SECTION_TOPICS;
  if (!topics.includes(row.topic)) return false;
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

/**
 * Pick one random item per section, preserving section order
 * (الف→ب→ج→د for ১ম পত্র, الف→ب→ج for ২য় পত্র).
 */
export function pickArabicSectionItems(
  rows: ArabicSectionRow[],
  random: () => number = Math.random,
  config: ArabicSectionSubjectConfig = ARABIC_1ST_68_CONFIG,
): ArabicSectionPick {
  const ids: string[] = [];
  const missing: string[] = [];
  for (const section of config.sections) {
    const pool = rows.filter(
      (row) =>
        row.topic === section.topic &&
        isArabicSectionItem(row, config.sections),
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
