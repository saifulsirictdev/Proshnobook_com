/** Madrasa Arabic question-bank catalog — fully separate from the NCTB
 * academic catalog, but the same shape so every consumer (home picker,
 * question-builder, admin bank/import, auto-model) works unchanged.
 *
 * Categories are namespaced as "Madrasa Class N" so Madrasa data never
 * collides with the regular Class N categories. The home-page Madrasa entry
 * shows these as Class 6..12.
 *
 * Each class lists its Arabic subjects; subjects carry chapters / subCategories
 * (grouped topics). Replace the placeholder topic lists below with the
 * teacher-provided class-wise subject + chapter list — no other code changes
 * are needed; topics are stored per-question in the Question.topic field.
 */
export type MadrasaSubject = {
  name: string;
  chapters?: string[];
  subCategories?: { category: string; topics: string[] }[];
};
export type MadrasaClass = { class: string; subjects: MadrasaSubject[] };

function arabic(chapters: string[]): MadrasaSubject {
  return { name: "আরবি", chapters };
}

export const MADRASA_CLASSES: MadrasaClass[] = [
  { class: "Madrasa Class 6", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 7", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 8", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 9", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 10", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 11", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
  { class: "Madrasa Class 12", subjects: [arabic(["অধ্যায় ১", "অধ্যায় ২", "অধ্যায় ৩"])] },
];

/** All Madrasa class category keys (e.g. "Madrasa Class 6"). */
export const MADRASA_CLASS_KEYS = MADRASA_CLASSES.map((c) => c.class);

/** Look up a Madrasa class catalog entry by category key. */
export function madrasaCatalog(category: string): MadrasaClass | undefined {
  return MADRASA_CLASSES.find((entry) => entry.class === category);
}

/** Normalise a Madrasa selector (e.g. "6", "Class 6", "Madrasa Class 6")
 * to its canonical "Madrasa Class N" category key. */
export function madrasaCategoryKey(selector: string): string | undefined {
  if (!selector) return undefined;
  const m = selector.match(/(\d+)/);
  const n = m ? m[1] : "";
  if (!n) return undefined;
  return MADRASA_CLASS_KEYS.find((k) => k.endsWith(` ${n}`));
}

/** Is this category key part of the Madrasa namespace? */
export function isMadrasaCategory(category: string): boolean {
  return MADRASA_CLASS_KEYS.includes(category);
}

/** All Arabic chapter/topic names flattened (for seeding / filtering). */
export function madrasaArabicTopics(): string[] {
  return MADRASA_CLASSES.flatMap((entry) =>
    entry.subjects.flatMap((s) => s.chapters ?? []),
  );
}
