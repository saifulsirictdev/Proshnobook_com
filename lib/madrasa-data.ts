/** Madrasa Arabic question-bank catalog.
 * Mirrors the NctbClass shape so the picker, admin bank builder and auto-model
 * flows can consume it uniformly. Arabic is the primary madrasa subject; the
 * chapters below are practical buckets for Arabic question authoring.
 * Add or trim chapters here as the syllabus is refined — no DB change needed,
 * topics are stored per-question in the Question.topic field.
 */
export type MadrasaSubject = {
  name: string;
  chapters?: string[];
  subCategories?: { category: string; topics: string[] }[];
};
export type MadrasaClass = { class: string; subjects: MadrasaSubject[] };

export const MADRASA_CLASSES: MadrasaClass[] = [
  {
    class: "Madrasa",
    subjects: [
      {
        name: "আরবি",
        subCategories: [
          {
            category: "নাহু (বাক্য গঠন বিধি)",
            topics: [
              "নাহুর পরিচয়",
              "ইসমাউ ও তামাম",
              "খবর ও ইসমার ব্যবহার",
              "বাক্যের অংশ (প্রথা ও বিশেষ)",
              "কারক ও কর্মকারক",
              "সর্বনাম ও ক্রিয়াপদ",
              "বাক্য গঠনের নিয়ম",
            ],
          },
          {
            category: "সরফ (শব্দ গঠন বিধি)",
            topics: [
              "সরফের পরিচয়",
              "ভূমি ও শব্দ গঠন",
              "ব্যঞ্জন ও ধাতু",
              "ক্রিয়াপদের রূপ",
              "শব্দ পরিবর্তনের নিয়ম",
            ],
          },
          {
            category: "ব্যাকরণ ও ব্যবহারিক আরবি",
            topics: [
              "বর্ণ ও ধ্বনি",
              "শব্দার্থ ও বিপরীত শব্দ",
              "বাক্য রচনা",
              "সংলাপ ও সারাংশ",
              "প্রবন্ধ ও রচনা",
            ],
          },
          {
            category: "কুরআন শিক্ষা",
            topics: [
              "কুরআনের পরিচয়",
              "তেলাওয়াত ও তাজবিদ",
              "সূরা ও আয়াতের অর্থ",
              "কুরআনের নির্দেশনা",
            ],
          },
          {
            category: "হাদিস শিক্ষা",
            topics: [
              "হাদিসের পরিচয়",
              "নবী ﷺ-এর জীবন ও আদর্শ",
              "হাদিসের অর্থ ও প্রয়োগ",
              "আখলাক ও আদর্শ জীবন",
            ],
          },
          {
            category: "ইসলামি শিক্ষা",
            topics: [
              "আকাইদ ও ইবাদত",
              "আখলাক ও মুহাব্বা",
              "ইসলামি জীবনচরিত",
              "বাংলাদেশের মুসলিম সমাজ",
            ],
          },
        ],
      },
    ],
  },
];

/** Look up the Arabic subject catalog entry for a Madrasa category. */
export function madrasaCatalog(category: string): MadrasaClass | undefined {
  return MADRASA_CLASSES.find((entry) => entry.class === category);
}

/** All Arabic chapter/topic names flattened (for seeding / filtering). */
export function madrasaArabicTopics(): string[] {
  const entry = MADRASA_CLASSES[0];
  return entry.subjects.flatMap((s) =>
    s.subCategories?.flatMap((g) => g.topics) ?? s.chapters ?? [],
  );
}
