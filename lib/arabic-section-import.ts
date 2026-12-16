import {
  ARABIC_1ST_68_SUBJECT,
  ARABIC_2ND_68_SUBJECT,
  ARABIC_8_CATEGORY,
  ARABIC_SECTION_CATEGORIES,
  arabicSectionConfigFor,
  type ArabicSectionSubjectConfig,
} from "./madrasa-arabic-model";
import { MADRASA_LEGACY_68_CATEGORY } from "./madrasa-data";

/**
 * Admin import of whole-section items for দাখিল ৬ষ্ঠ/৭ম/৮ম (separate
 * classes) আরবি ১ম ও ২য় পত্র
 * (owner request 2026-12-16 evening). SAIFUL authors one JSON file
 * following the section templates; each item is one whole section set
 * (question text + full answer) and becomes an approved SQ question-bank
 * row under that section topic, so Auto Model can randomly assemble the
 * 100-mark model.
 *
 * Format (১ম পত্র — existing files keep working unchanged):
 * {
 *   "category": "Madrasa class_8",            // optional; class_6/7/8,
 *                                             // must match the UI class.
 *                                             // Legacy "Madrasa class_6_8"
 *                                             // accepted only with UI
 *                                             // class 8 (its stock's home).
 *   "subject": "আরবি ১ম পত্র (...)",          // optional, validated if present
 *   "items": [
 *     { "section": "alif", "question": "...", "answer": "..." },
 *     { "section": "(ب) النص غير المدروس (১৮ নম্বর)", "question": "...", "answer": "..." }
 *   ]
 * }
 * Format (২য় পত্র): same shape with "paper": "2nd" and/or the ২য় পত্র
 * subject; section keys "qawaid" (الف القواعد ৩০), "ikhtibar"
 * (ب اختبار القواعد ৩০), "tarjama" (ج الترجمة والإنشاء ৪০).
 * Section may be the key, the catalog id, or the exact topic string.
 * The paper is taken from "paper"/"subject" when present, otherwise
 * inferred from the section keys/topics (default ১ম পত্র). Partial files
 * (only some sections) and multiple items per section are allowed.
 */
export const ARABIC_1ST_SECTION_KEYS = ["alif", "ba", "jim", "dal"] as const;
export const ARABIC_2ND_SECTION_KEYS = [
  "qawaid",
  "ikhtibar",
  "tarjama",
] as const;
export const ARABIC_SECTION_KEYS = [
  ...ARABIC_1ST_SECTION_KEYS,
  ...ARABIC_2ND_SECTION_KEYS,
] as const;
export type ArabicSectionKey = (typeof ARABIC_SECTION_KEYS)[number];
export type ArabicImportPaper = "1st" | "2nd";

export const ARABIC_SECTION_IMPORT_MAX_ITEMS = 100;
export const ARABIC_SECTION_QUESTION_MAX = 12000;
export const ARABIC_SECTION_ANSWER_MAX = 20000;

export const ARABIC_IMPORT_CATEGORIES = ARABIC_SECTION_CATEGORIES;
export type ArabicImportCategory =
  (typeof ARABIC_SECTION_CATEGORIES)[number];
const PAPER_KEYS: Record<ArabicImportPaper, readonly ArabicSectionKey[]> = {
  "1st": ARABIC_1ST_SECTION_KEYS,
  "2nd": ARABIC_2ND_SECTION_KEYS,
};

export function arabicImportPaperConfig(
  paper: ArabicImportPaper,
  category: string = ARABIC_8_CATEGORY,
): ArabicSectionSubjectConfig {
  return arabicSectionConfigFor(paper, category);
}
export function arabicImportPaperKeys(
  paper: ArabicImportPaper,
): readonly ArabicSectionKey[] {
  return PAPER_KEYS[paper];
}

export type ArabicSectionImportItem = {
  index: number;
  paper: ArabicImportPaper;
  category: string;
  subject: string;
  sectionKey: ArabicSectionKey;
  topic: string;
  marks: number;
  question: string;
  answer: string;
};

export type ArabicSectionImportParse = {
  paper: ArabicImportPaper;
  category: string;
  subject: string;
  items: ArabicSectionImportItem[];
  errors: string[];
  counts: Partial<Record<ArabicSectionKey, number>>;
};

type ResolvedSection = {
  paper: ArabicImportPaper;
  key: ArabicSectionKey;
  topic: string;
  marks: number;
};

function resolveInPaper(
  paper: ArabicImportPaper,
  raw: string,
): ResolvedSection | null {
  const config = arabicSectionConfigFor(paper, ARABIC_8_CATEGORY);
  const keys = PAPER_KEYS[paper];
  const keyIndex = keys.indexOf(raw.toLowerCase() as ArabicSectionKey);
  const index =
    keyIndex >= 0
      ? keyIndex
      : config.sections.findIndex(
          (section) => section.topic === raw || section.id === raw,
        );
  if (index < 0) return null;
  const section = config.sections[index];
  return { paper, key: keys[index], topic: section.topic, marks: section.marks };
}

export function resolveArabicSection(
  value: unknown,
  paper?: ArabicImportPaper,
): ResolvedSection | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (paper) return resolveInPaper(paper, raw);
  return resolveInPaper("1st", raw) ?? resolveInPaper("2nd", raw);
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

function parsePaperField(value: unknown): ArabicImportPaper | "invalid" | null {
  if (value === undefined || value === null || value === "") return null;
  const raw = String(value).trim().toLowerCase();
  if (["1st", "1", "first", "১ম", "১ম পত্র"].includes(raw)) return "1st";
  if (["2nd", "2", "second", "২য়", "২য়", "২য় পত্র", "২য় পত্র"].includes(raw))
    return "2nd";
  return "invalid";
}

function paperFromSubject(subject: unknown): ArabicImportPaper | null {
  if (subject === ARABIC_1ST_68_SUBJECT || subject === "আরবি ১ম পত্র")
    return "1st";
  if (
    subject === ARABIC_2ND_68_SUBJECT ||
    subject === "আরবি ২য় পত্র" || subject === "আরবি ২য় পত্র"
  )
    return "2nd";
  return null;
}

export function parseArabicSectionImport(
  input: unknown,
  options?: { category?: string },
): ArabicSectionImportParse {
  const errors: string[] = [];
  const items: ArabicSectionImportItem[] = [];
  let paper: ArabicImportPaper = "1st";
  // UI-selected class wins; default class 8 (the imported stock's home).
  let category: string =
    options?.category &&
    (ARABIC_SECTION_CATEGORIES as readonly string[]).includes(
      options.category,
    )
      ? options.category
      : ARABIC_8_CATEGORY;
  if (
    options?.category &&
    !(ARABIC_SECTION_CATEGORIES as readonly string[]).includes(
      options.category,
    )
  )
    errors.push(
      "শ্রেণি বাছাই ঠিক নেই: দাখিল ৬ষ্ঠ, ৭ম অথবা ৮ম শ্রেণি বাছুন।",
    );
  const finish = (): ArabicSectionImportParse => {
    const counts: Partial<Record<ArabicSectionKey, number>> = {};
    for (const key of PAPER_KEYS[paper]) counts[key] = 0;
    for (const item of items) counts[item.sectionKey] = (counts[item.sectionKey] ?? 0) + 1;
    const config = arabicSectionConfigFor(paper, category);
    return {
      paper,
      category,
      subject: config.subject,
      items,
      errors,
      counts,
    };
  };

  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch {
      errors.push("JSON ফরম্যাট ঠিক নেই। Template অনুযায়ী JSON সাজিয়ে আবার দিন।");
      return finish();
    }
  }

  let rawItems: unknown;
  let declaredPaper: ArabicImportPaper | null = null;
  if (Array.isArray(value)) {
    rawItems = value;
  } else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (obj.category !== undefined) {
      if (obj.category === MADRASA_LEGACY_68_CATEGORY) {
        // Explicit rule: legacy grouped files are class-8 stock only.
        if (category !== ARABIC_8_CATEGORY)
          errors.push(
            "এই ফাইলের শ্রেণি পুরোনো যৌথ (Madrasa class_6_8) — এগুলো অষ্টম শ্রেণির প্রশ্ন। উপরে দাখিল ৮ম শ্রেণি বেছে import করুন, অথবা ফাইলে সঠিক শ্রেণি (Madrasa class_6 / class_7 / class_8) লিখুন।",
          );
      } else if (
        (ARABIC_SECTION_CATEGORIES as readonly string[]).includes(
          String(obj.category),
        )
      ) {
        if (options?.category && obj.category !== category)
          errors.push(
            `শ্রেণি মিলছে না: ফাইলে "${String(obj.category)}" আছে, কিন্তু উপরে অন্য শ্রেণি বাছা হয়েছে। একই শ্রেণি বাছুন।`,
          );
        else category = String(obj.category);
      } else
        errors.push(
          `শ্রেণি মিলছে না: এই import শুধু দাখিল ৬ষ্ঠ/৭ম/৮ম (${ARABIC_SECTION_CATEGORIES.join(", ")})-এর জন্য।`,
        );
    }
    const paperField = parsePaperField(obj.paper);
    if (paperField === "invalid")
      errors.push('paper ঘরে "1st" (১ম পত্র) অথবা "2nd" (২য় পত্র) দিন।');
    else declaredPaper = paperField;
    if (obj.subject !== undefined) {
      const subjectPaper = paperFromSubject(obj.subject);
      if (!subjectPaper)
        errors.push(
          `বিষয় মিলছে না: এই import শুধু "${ARABIC_1ST_68_SUBJECT}" অথবা "${ARABIC_2ND_68_SUBJECT}"-এর জন্য।`,
        );
      else if (declaredPaper && declaredPaper !== subjectPaper)
        errors.push("paper আর subject মিলছে না — একই পত্রের তথ্য দিন।");
      else declaredPaper = subjectPaper;
    }
    rawItems = obj.items;
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    errors.push(
      'JSON-এ "items" তালিকায় অন্তত ১টা প্রশ্ন দিন। Template download করে সেই কাঠামো অনুসরণ করুন।',
    );
    if (declaredPaper) paper = declaredPaper;
    return finish();
  }
  if (rawItems.length > ARABIC_SECTION_IMPORT_MAX_ITEMS) {
    errors.push(
      `একবারে সর্বোচ্চ ${ARABIC_SECTION_IMPORT_MAX_ITEMS}টা item import করা যাবে।`,
    );
    if (declaredPaper) paper = declaredPaper;
    return finish();
  }

  // Paper: declared wins; otherwise infer from the first recognisable
  // section (default ১ম পত্র, so old files without subject/paper work).
  if (declaredPaper) paper = declaredPaper;
  else {
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as Record<string, unknown>;
      const resolved = resolveArabicSection(obj.section ?? obj.topic);
      if (resolved) {
        paper = resolved.paper;
        break;
      }
    }
  }
  const config = arabicSectionConfigFor(paper, category);
  const keyList = PAPER_KEYS[paper].join('", "');

  const seen = new Set<string>();
  rawItems.forEach((raw, i) => {
    const label = `${i + 1} নম্বর item`;
    if (!raw || typeof raw !== "object") {
      errors.push(`${label}: সঠিক item নয়।`);
      return;
    }
    const obj = raw as Record<string, unknown>;
    const section = resolveArabicSection(obj.section ?? obj.topic, paper);
    if (!section) {
      const other = resolveArabicSection(obj.section ?? obj.topic);
      errors.push(
        other
          ? `${label}: এই section ${other.paper === "1st" ? "১ম" : "২য়"} পত্রের, কিন্তু ফাইলটি ${paper === "1st" ? "১ম" : "২য়"} পত্রের। এক ফাইলে এক পত্রের item দিন।`
          : `${label}: section চেনা যাচ্ছে না। "${keyList}" অথবা হুবহু topic নাম দিন।`,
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
    const dupKey = `${section.topic}\n${sectionBodyKey(question)}`;
    if (seen.has(dupKey)) {
      errors.push(
        `${label} (${section.topic}): একই প্রশ্ন এই ফাইলে আগেই আছে।`,
      );
      return;
    }
    seen.add(dupKey);
    items.push({
      index: i,
      paper,
      category: config.category,
      subject: config.subject,
      sectionKey: section.key,
      topic: section.topic,
      marks: section.marks,
      question,
      answer,
    });
  });

  return finish();
}

/** Downloadable example following the 4 section templates. Placeholder text
 * is rejected by the parser, so the template itself can never go live. */
function arabic1stSectionImportTemplate(category: string): string {
  const example = {
    category,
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

/** ২য় পত্র template: الف القواعد ৩০ · ب اختبار القواعد ৩০ ·
 * ج الترجمة والإنشاء ৪০. Placeholder text is rejected by the parser. */
function arabic2ndSectionImportTemplate(category: string): string {
  const example = {
    category,
    subject: ARABIC_2ND_68_SUBJECT,
    paper: "2nd",
    items: [
      {
        section: "qawaid",
        question:
          "(الف) القواعد\nالدرجات: ٣٠\nقسم الصرف\n١- [এখানে صرف-এর প্রশ্নগুলো লিখুন]\n\nقسم النحو\n٢- [এখানে نحو-এর প্রশ্নগুলো লিখুন]",
        answer: "١- [উত্তর]\n٢- [উত্তর]",
      },
      {
        section: "ikhtibar",
        question:
          "(ب) اختبار القواعد\nالدرجات: ٣٠\n٣- [এখানে اختبار القواعد-এর প্রশ্নগুলো লিখুন]",
        answer: "٣- [উত্তর]",
      },
      {
        section: "tarjama",
        question:
          "(ج) الترجمة والإنشاء\nالدرجات: ٤٠\n٤- ترجم إلى اللغة البنغالية: [বাক্য]\n\n٥- ترجم إلى اللغة العربية: [বাক্য]\n\n٦- [এখানে ৬ নম্বর প্রশ্ন লিখুন]\n\n٧- اكتب إنشاء أو رسالة: [বাক্য]",
        answer: "٤- [উত্তর]\n٥- [উত্তর]\n٦- [উত্তর]\n٧- [উত্তর]",
      },
    ],
  };
  return JSON.stringify(example, null, 2);
}

/** Downloadable template for the chosen paper (default ১ম পত্র). */
export function arabicSectionImportTemplate(
  paper: ArabicImportPaper = "1st",
  category: string = ARABIC_8_CATEGORY,
): string {
  const chosen = (ARABIC_SECTION_CATEGORIES as readonly string[]).includes(
    category,
  )
    ? category
    : ARABIC_8_CATEGORY;
  return paper === "2nd"
    ? arabic2ndSectionImportTemplate(chosen)
    : arabic1stSectionImportTemplate(chosen);
}

/**
 * Body identity of a section item, ignoring heading lines. Re-importing
 * the same item with a cleaned heading (embedded paper header removed,
 * section heading restored) or under the class-8 category (migrating a
 * legacy grouped row) must UPDATE the existing row in place, never
 * duplicate it. Matching is deterministic: same subject + topic and
 * identical normalized body after stripping ONLY these heading lines:
 * paper header (মডেল টেস্ট-*, দাখিল … শ্রেণি, আরবি … পত্র, সময়/পূর্ণমান),
 * section heading + الدرجات line (leading), standalone قسم الانشاء.
 */
const PAPER_HEADER_LINE =
  /^(?:মডেল\s*টেস্ট|model\s*test|দাখিল\s+.*শ্রেণি|অষ্টম\s+শ্রেণি|ষষ্ঠ\s+শ্রেণি|সপ্তম\s+শ্রেণি|আরবি\s+(?:প্রথম|দ্বিতীয়|দ্বিতীয়|১ম|২য়|২য়)\s+পত্র|বিষয়\s*[:：]|সময়\s*[:：]|পূর্ণমান\s*[:：])/i;
// Legacy rows carry the marks on the SAME heading line, e.g.
// "(الف) القواعد (الدرجات-٣٠)", "(ب) اختبار القواعد (الدرجات : ٣٠)",
// "(ج) الترجمة والانشاء (الدرجات- ৪০)" (Bangla digits, no hamza), or
// "(الف) النص المدروس / الدرجات: ٣٢" — all must strip like the cleaned
// two-line heading, or body matching fails and re-import duplicates.
const SECTION_HEADING_LINE =
  /^\(?(?:الف|ب|ج|د)\)?\s+(?:القواعد|اختبار\s+القواعد|الترجمة\s+(?:والإنشاء|والانشاء)|النص\s+المدروس|النص\s+غير\s+المدروس|النظم|اختبار\s+المفردات\s+والكتابة)(?:\s*[/\-–]?\s*\(?\s*(?:الدرجات|الدرجة)\s*[:：\-–]?\s*[٠-٩0-9০-৯]+\s*\)?)?\s*$/;
const MARKS_LINE =
  /^\(?\s*(?:الدرجات|الدرجة)\s*[:：\-–]?\s*[٠-٩0-9০-৯]+\s*\)?\s*$/;
const INSHAA_LINE = /^قسم\s+(?:الانشاء|الإنشاء)\s*$/;

export function sectionBodyKey(text: string): string {
  const lines = text.normalize("NFKC").split(/\r?\n/);
  const kept: string[] = [];
  let leading = true;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (PAPER_HEADER_LINE.test(line) || INSHAA_LINE.test(line)) continue;
    if (leading && (SECTION_HEADING_LINE.test(line) || MARKS_LINE.test(line)))
      continue;
    leading = false;
    kept.push(line);
  }
  return normalizeSectionQuestion(kept.join("\n"));
}

export type ArabicImportExistingRow = {
  id: string;
  category: string;
  subject: string;
  topic: string;
  text: string;
  approved: boolean;
  source: string;
};

export type ArabicImportAction = "new" | "update" | "skip" | "approve";

export type ArabicImportClassified = {
  item: ArabicSectionImportItem;
  action: ArabicImportAction;
  row?: ArabicImportExistingRow;
};

/**
 * Decide per item: insert new, update in place (cleaned heading and/or
 * legacy→class-8 migration), approve an unapproved import row in place,
 * or skip an exact approved duplicate. Legacy grouped rows match ONLY
 * class-8 items — never assigned to ৬ষ্ঠ/৭ম.
 */
export function classifyArabicSectionImport(
  items: ArabicSectionImportItem[],
  rows: ArabicImportExistingRow[],
): ArabicImportClassified[] {
  return items.map((item) => {
    const categories =
      item.category === ARABIC_8_CATEGORY
        ? [item.category, MADRASA_LEGACY_68_CATEGORY]
        : [item.category];
    const candidates = rows.filter(
      (row) =>
        categories.includes(row.category) &&
        row.subject === item.subject &&
        row.topic === item.topic,
    );
    const exact = candidates.filter(
      (row) =>
        normalizeSectionQuestion(row.text) ===
        normalizeSectionQuestion(item.question),
    );
    const body =
      exact.length > 0
        ? exact
        : candidates.filter(
            (row) => sectionBodyKey(row.text) === sectionBodyKey(item.question),
          );
    if (!body.length) return { item, action: "new" as const };
    // Prefer same-category, then approved, then deterministic id order.
    const row = [...body].sort((a, b) => {
      const rank = (r: ArabicImportExistingRow) =>
        (r.category === item.category ? 0 : 2) + (r.approved ? 0 : 1);
      return rank(a) - rank(b) || a.id.localeCompare(b.id);
    })[0];
    const sameText =
      normalizeSectionQuestion(row.text) ===
      normalizeSectionQuestion(item.question);
    if (sameText && row.category === item.category) {
      if (row.approved) return { item, action: "skip" as const, row };
      if (row.source === "ADMIN_ARABIC_SECTION_IMPORT")
        return { item, action: "approve" as const, row };
      return { item, action: "skip" as const, row };
    }
    // Cleaned heading and/or category migration: update in place.
    // Unapproved rows from other sources are not overwritten.
    if (!row.approved && row.source !== "ADMIN_ARABIC_SECTION_IMPORT")
      return { item, action: "skip" as const, row };
    return { item, action: "update" as const, row };
  });
}
