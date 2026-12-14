/** Madrasa (দাখিল/আলিম) Arabic question-bank catalog — fully separate from
 * the NCTB academic catalog, but the same shape so every consumer (home
 * picker, question-builder, admin bank/import, auto-model) works unchanged.
 *
 * Categories are namespaced as "Madrasa <class_id>" so Madrasa data never
 * collides with regular Class N categories. Data is sourced from
 * lib/madrasah-curriculum.json (teacher-provided class → subject → topic list).
 * The "topic" for each subject is its question_items[].name — these are the
 * topic-wise question areas shown after a subject is selected.
 */
import madrasahData from "./madrasah-curriculum.json";

export type MadrasaSubject = {
  name: string;
  chapters?: string[];
  subCategories?: { category: string; topics: string[] }[];
};
export type MadrasaClass = {
  /** Canonical category key stored in the DB, e.g. "Madrasa class_6_8". */
  class: string;
  /** Source class_id from the JSON, e.g. "class_6_8". */
  classId: string;
  /** Bangla display label, e.g. "দাখিল ৬ষ্ঠ - ২ম শ্রেণি". */
  label: string;
  subjects: MadrasaSubject[];
};

interface MadrasahCurriculumSubject {
  id: string;
  slug: string;
  subject_bn: string;
  subject_ar: string;
  question_items: { id: string; name: string }[];
}
interface MadrasahCurriculumClass {
  class_id: string;
  class_name_bn: string;
  class_name_en: string;
  subjects: MadrasahCurriculumSubject[];
}

const curriculum = (
  madrasahData as { madrasah_curriculum: MadrasahCurriculumClass[] }
).madrasah_curriculum;

export const MADRASA_CLASSES: MadrasaClass[] = curriculum.map((entry) => ({
  class: `Madrasa ${entry.class_id}`,
  classId: entry.class_id,
  label: entry.class_name_bn,
  subjects: entry.subjects.map((subject) => ({
    name: subject.subject_bn,
    chapters: subject.question_items.map((item) => item.name),
  })),
}));

/** All Madrasa class category keys (e.g. "Madrasa class_6_8"). */
export const MADRASA_CLASS_KEYS = MADRASA_CLASSES.map((c) => c.class);

/** Look up a Madrasa class catalog entry by category key. */
export function madrasaCatalog(category: string): MadrasaClass | undefined {
  return MADRASA_CLASSES.find((entry) => entry.class === category);
}

/** Bangla display label for a Madrasa category key. */
export function madrasaClassLabel(category: string): string {
  return MADRASA_CLASSES.find((c) => c.class === category)?.label ?? category;
}

/** Normalise a Madrasa selector (e.g. "class_6_8", "Madrasa class_6_8",
 * "6-8") to its canonical "Madrasa <class_id>" category key. */
export function madrasaCategoryKey(selector: string): string | undefined {
  if (!selector) return undefined;
  const s = selector.toLowerCase();
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  const sNorm = norm(s).replace(/madrasa/g, "");
  return MADRASA_CLASSES.find((c) => {
    const id = c.classId.toLowerCase();
    return (
      s === id ||
      s === c.class.toLowerCase() ||
      sNorm === norm(id) ||
      s.includes(id) ||
      s.includes(id.replace(/_/g, "-"))
    );
  })?.class;
}

/** Is this category key part of the Madrasa namespace? */
export function isMadrasaCategory(category: string): boolean {
  return MADRASA_CLASS_KEYS.includes(category);
}

/** All Madrasa topic names flattened (for seeding / filtering). */
export function madrasaArabicTopics(): string[] {
  return MADRASA_CLASSES.flatMap((entry) =>
    entry.subjects.flatMap((s) => s.chapters ?? []),
  );
}
