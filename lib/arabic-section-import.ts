import {
  ARABIC_1ST_68_CATEGORY,
  ARABIC_1ST_68_SECTIONS,
  ARABIC_1ST_68_SUBJECT,
} from "./madrasa-arabic-model";

/**
 * Admin import of whole-section items for দাখিল ৬ষ্ঠ–৮ম আরবি ১ম পত্র
 * (owner request 2026-12-16 evening). SAIFUL authors one JSON file following
 * the 4 section templates; each item is one whole section set (question text
 * + full answer) and becomes an approved SQ question-bank row under that
 * section topic, so Auto Model can randomly assemble the 100-mark model.
 *
 * Format:
 * {
 *   "category": "Madrasa class_6_8",          // optional, validated if present
 *   "subject": "আরবি ১ম পত্র (...)",          // optional, validated if present
 *   "items": [
 *     { "section": "alif", "question": "...", "answer": "..." },
 *     { "section": "(ب) النص غير المدروس (১৮ নম্বর)", "question": "...", "answer": "..." }
 *   ]
 * }
 * Section may be the key (alif/ba/jim/dal), the catalog id, or the exact
 * topic string. Partial files (only some sections) and multiple items per
 * section are allowed.
 */
export const ARABIC_SECTION_KEYS = ["alif", "ba", "jim", "dal"] as const;
export type ArabicSectionKey = (typeof ARABIC_SECTION_KEYS)[number];

export const ARABIC_SECTION_IMPORT_MAX_ITEMS = 100;
export const ARABIC_SECTION_QUESTION_MAX = 12000;
export const ARABIC_SECTION_ANSWER_MAX = 20000;

export type ArabicSectionImportItem = {
  index: number;
  sectionKey: ArabicSectionKey;
  topic: string;
  marks: number;
  question: string;
  answer: string;
};

export type ArabicSectionImportParse = {
  items: ArabicSectionImportItem[];
  errors: string[];
  counts: Record<ArabicSectionKey, number>;
};

const SECTION_BY_KEY = new Map(
  ARABIC_1ST_68_SECTIONS.map((section, i) => [
    ARABIC_SECTION_KEYS[i],
    section,
  ]),
);

export function resolveArabicSection(
  value: unknown,
): { key: ArabicSectionKey; topic: string; marks: number } | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  const byKey = SECTION_BY_KEY.get(raw.toLowerCase() as ArabicSectionKey);
  if (byKey)
    return {
      key: raw.toLowerCase() as ArabicSectionKey,
      topic: byKey.topic,
      marks: byKey.marks,
    };
  const index = ARABIC_1ST_68_SECTIONS.findIndex(
    (section) => section.topic === raw || section.id === raw,
  );
  if (index < 0) return null;
  const section = ARABIC_1ST_68_SECTIONS[index];
  return { key: ARABIC_SECTION_KEYS[index], topic: section.topic, marks: section.marks };
}

export function normalizeSectionQuestion(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const PLACEHOLDER = /\[এখানে|\[প্রশ্ন|\[উত্তর|\[বাক্য|\[শব্দ|\[গদ্যাংশ/;

export function parseArabicSectionImport(
  input: unknown,
): ArabicSectionImportParse {
  const counts: Record<ArabicSectionKey, number> = {
    alif: 0,
    ba: 0,
    jim: 0,
    dal: 0,
  };
  const errors: string[] = [];
  const items: ArabicSectionImportItem[] = [];

  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch {
      return {
        items,
        counts,
        errors: ["JSON ফরম্যাট ঠিক নেই। Template অনুযায়ী JSON সাজিয়ে আবার দিন।"],
      };
    }
  }

  let rawItems: unknown;
  if (Array.isArray(value)) {
    rawItems = value;
  } else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (
      obj.category !== undefined &&
      obj.category !== ARABIC_1ST_68_CATEGORY
    )
      errors.push(
        `শ্রেণি মিলছে না: এই import শুধু দাখিল ৬ষ্ঠ–৮ম (${ARABIC_1ST_68_CATEGORY})-এর জন্য।`,
      );
    if (
      obj.subject !== undefined &&
      obj.subject !== ARABIC_1ST_68_SUBJECT &&
      obj.subject !== "আরবি ১ম পত্র"
    )
      errors.push(
        `বিষয় মিলছে না: এই import শুধু "${ARABIC_1ST_68_SUBJECT}"-এর জন্য।`,
      );
    rawItems = obj.items;
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    errors.push(
      'JSON-এ "items" তালিকায় অন্তত ১টা প্রশ্ন দিন। Template download করে সেই কাঠামো অনুসরণ করুন।',
    );
    return { items, counts, errors };
  }
  if (rawItems.length > ARABIC_SECTION_IMPORT_MAX_ITEMS) {
    errors.push(
      `একবারে সর্বোচ্চ ${ARABIC_SECTION_IMPORT_MAX_ITEMS}টা item import করা যাবে।`,
    );
    return { items, counts, errors };
  }

  const seen = new Set<string>();
  rawItems.forEach((raw, i) => {
    const label = `${i + 1} নম্বর item`;
    if (!raw || typeof raw !== "object") {
      errors.push(`${label}: সঠিক item নয়।`);
      return;
    }
    const obj = raw as Record<string, unknown>;
    const section = resolveArabicSection(obj.section ?? obj.topic);
    if (!section) {
      errors.push(
        `${label}: section চেনা যাচ্ছে না। "alif", "ba", "jim", "dal" অথবা হুবহু topic নাম দিন।`,
      );
      return;
    }
    const question =
      typeof obj.question === "string" ? obj.question.trim() : "";
    const answer = typeof obj.answer === "string" ? obj.answer.trim() : "";
    if (!question) {
      errors.push(`${label} (${section.topic}): "question" ঘর খালি।`);
      return;
    }
    if (!answer) {
      errors.push(
        `${label} (${section.topic}): "answer" ঘর খালি — পুরো উত্তর দিন।`,
      );
      return;
    }
    if (question.length > ARABIC_SECTION_QUESTION_MAX) {
      errors.push(
        `${label} (${section.topic}): প্রশ্ন অতিরিক্ত বড় (সর্বোচ্চ ${ARABIC_SECTION_QUESTION_MAX} অক্ষর)।`,
      );
      return;
    }
    if (answer.length > ARABIC_SECTION_ANSWER_MAX) {
      errors.push(
        `${label} (${section.topic}): উত্তর অতিরিক্ত বড় (সর্বোচ্চ ${ARABIC_SECTION_ANSWER_MAX} অক্ষর)।`,
      );
      return;
    }
    if (PLACEHOLDER.test(question) || PLACEHOLDER.test(answer)) {
      errors.push(
        `${label} (${section.topic}): template-এর উদাহরণ লেখা রয়ে গেছে — নিজের প্রশ্ন-উত্তর বসান।`,
      );
      return;
    }
    const dupKey = `${section.topic}\n${normalizeSectionQuestion(question)}`;
    if (seen.has(dupKey)) {
      errors.push(
        `${label} (${section.topic}): একই প্রশ্ন এই ফাইলে আগেই আছে।`,
      );
      return;
    }
    seen.add(dupKey);
    counts[section.key] += 1;
    items.push({
      index: i,
      sectionKey: section.key,
      topic: section.topic,
      marks: section.marks,
      question,
      answer,
    });
  });

  return { items, counts, errors };
}

/** Downloadable example following the 4 section templates. Placeholder text
 * is rejected by the parser, so the template itself can never go live. */
export function arabicSectionImportTemplate(): string {
  const example = {
    category: ARABIC_1ST_68_CATEGORY,
    subject: ARABIC_1ST_68_SUBJECT,
    items: [
      {
        section: "alif",
        question:
          "(الف) النص المدروس\nالدرجات: ٣٢\nاقرأ النص التالي ثم أجب عن الأسئلة الملحقة:\n[এখানে গদ্যাংশটি লিখুন]\n\n١- أجب عن الأسئلة التالية (ثلاثا فقط): ٤×٣=١٢\n(الف) [প্রশ্ন ১]؟\n(ب) [প্রশ্ন ২]؟\n(ج) [প্রশ্ন ৩]؟\n(د) [প্রশ্ন ৪]؟\n(ه) [প্রশ্ন ৫]؟\n\n٢- أجب عن الأسئلة المتعلقة بالنص (خمسا فقط): ٤×٥=٢٠\n(الف) اكتب (صحيح) إذا كانت العبارة صحيحة أو (خطأ) إذا كانت العبارة خاطئة مع تصحيح الخطأ:\n(١) [বাক্য]\n(ب) املأ الفراغات بالكلمات المناسبة:\n(١) ...............\n(ج) اذكر مفردا من الجمع: [শব্দ] - [শব্দ]\n(د) حقق الكلمات التالية (اثنين فقط): [শব্দ]، [শব্দ]\n(ه) استخرج الأسماء المرفوعة من النص (أربعة فقط)\n(و) هات الألفاظ المرادفة: [শব্দ] - [শব্দ]\n(ز) صرف الفعل \"[শব্দ]\" حسب الضمير المرفوعة\n(ح) استخرج الأفعال من النص وعين النوع من حيث البحث (أربعة فقط)",
        answer:
          "١- (الف) [উত্তর] (ب) [উত্তর] (ج) [উত্তর]\n٢- (الف) (١) [উত্তর] (ب) (١) [উত্তর] (ج) [উত্তর] (د) [উত্তর] (ه) [উত্তর] (و) [উত্তর] (ز) [উত্তর] (ح) [উত্তর]",
      },
      {
        section: "ba",
        question:
          "(ب) النص غير المدروس\nالدرجات: ١٨\nاقرأ النص التالي ثم أجب عن الأسئلة الملحقة:\n[এখানে অদেখা গদ্যাংশটি লিখুন]\n\n٣- أجب عن الأسئلة التالية (ثلاثا فقط): ٢×٣=٦\n(الف) [প্রশ্ন ১]؟\n(ب) [প্রশ্ন ২]؟\n(ج) [প্রশ্ন ৩]؟\n\n٤- أجب عن الأسئلة المتعلقة بالنص (ثلاثا فقط): ٤×٣=١٢\n(الف) استخرج الأسماء من النص (أربعة فقط)\n(ب) استبدل العدد: [শব্দ] - [শব্দ]\n(ج) شكل العبارة التالية: [বাক্য]\n(ه) صل بين المجموعتين (الف) و(ب):\n| (الف) | (ب) |\n|---|---|\n| [বাক্য] | [বাক্য] |",
        answer:
          "٣- (الف) [উত্তর] (ب) [উত্তর] (ج) [উত্তর]\n٤- (الف) [উত্তর] (ب) [উত্তর] (ج) [উত্তর] (ه) [উত্তর]",
      },
      {
        section: "jim",
        question:
          "(ج) النظم\nالدرجات: ٢٠\n٥- اكتب قصيدة من حفظك (واحدة فقط): ٨×١=٨\n(الف) [বাক্য]\n(ب) [বাক্য]\n\n٦- أجب عن الأسئلة التالية (اثنين فقط): ٣×٢=٦\n(الف) [প্রশ্ন ১]؟\n(ب) [প্রশ্ন ২]؟\n\n٧- اشرح باللغة العربية (واحدة فقط): ٦×١=٦\n(الف) [বাক্য]\n(ب) [বাক্য]",
        answer:
          "٥- [উত্তর]\n٦- (الف) [উত্তর] (ب) [উত্তর]\n٧- (الف) [উত্তর] (ب) [উত্তর]",
      },
      {
        section: "dal",
        question:
          "(د) اختبار المفردات والكتابة\nالدرجات: ٣٠\n٨- املأ الفراغات في الجمل الآتية بالكلمات المناسبة من الصندوق: ٢×٥=١٠\n| [শব্দ] | [শব্দ] | [শব্দ] | [শব্দ] | [শব্দ] | [শব্দ] |\n(الف) ............... [বাক্য]\n(ب) ............... [বাক্য]\n\n٩- اكتب حوارا واحدا بست جمل على الأقل من الموضوع التالي: ١٠×١=١٠\n(الف) [বাক্য]\n(ب) [বাক্য]\n\n١٠- رتب الكلمات التالية لتكون جملا مفيدة: ٢×٥=١٠\n(الف) [শব্দ, শব্দ, শব্দ]\n(ب) [শব্দ, শব্দ, শব্দ]",
        answer:
          "٨- (الف) [উত্তর] (ب) [উত্তর]\n٩- [উত্তর]\n١٠- (الف) [উত্তর] (ب) [উত্তর]",
      },
    ],
  };
  return JSON.stringify(example, null, 2);
}
