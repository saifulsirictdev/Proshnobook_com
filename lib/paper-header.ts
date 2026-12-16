import { z } from "zod";
import type { PaperSettings } from "@/lib/paper-builder";
export const headerFieldDefinitions = [
  ["institute", "Institute Name", "প্রতিষ্ঠানের নাম"],
  ["program", "Program", "পরীক্ষা / প্রোগ্রামের নাম"],
  ["class", "Class/Exam", "শ্রেণি / পরীক্ষা"],
  ["subject", "Subject/Syllabus", "বিষয় / সিলেবাস"],
  ["subjectCode", "Subject Code", "বিষয় কোড"],
  ["setCode", "Set Code", "সেট ক"],
  ["time", "Time", "৩০ মিনিট"],
  ["fullMarks", "Full Marks", "৫০"],
  ["questionType", "Question Type", "বহুনির্বাচনি"],
  ["note", "Note", "বিশেষ দ্রষ্টব্য: সঠিক উত্তরের বৃত্তটি ভরাট করো।"],
  [
    "extraInfo",
    "Extra Info",
    "প্রশ্নপত্রে কোনো প্রকার দাগ/চিহ্ন দেয়া যাবে না।",
  ],
  [
    "addNew",
    "Add New",
    "ব্যাচ, তারিখ, মোবাইল নম্বর, ঠিকানা, ব্র্যান্ডিং ইত্যাদি",
  ],
  [
    "studentName",
    "Student Name",
    "পরীক্ষার্থীর নাম: ................................",
  ],
  ["studentRoll", "Student Roll", "রোল: ................"],
] as const;
export type HeaderKey = (typeof headerFieldDefinitions)[number][0];
const entry = z.object({ enabled: z.boolean(), value: z.string().max(2000) });
const baseFields = Object.fromEntries(
  headerFieldDefinitions.map(([key, , hint]) => [
    key,
    {
      enabled: !["class", "addNew", "studentName", "studentRoll"].includes(key),
      value:
        key === "institute"
          ? "আপনার প্রতিষ্ঠানের নাম"
          : key === "program"
            ? "মডেল টেস্ট"
            : key === "subject"
              ? "বিষয় / সিলেবাস"
              : key === "subjectCode"
                ? "১০১"
                : key === "fullMarks"
                  ? "৫০"
                  : hint,
    },
  ]),
) as Record<HeaderKey, z.infer<typeof entry>>;
export const headerLanguages = ["bn", "en", "ar"] as const;
export type HeaderLanguage = (typeof headerLanguages)[number];
/** Default header label texts per format. User-entered values never change;
 * only these labels and untouched default placeholder texts translate. */
export const headerLabels: Record<
  HeaderLanguage,
  {
    class: string; subject: string; subjectCode: string; set: string;
    time: string; fullMarks: string; exam: string; date: string;
    roll: string; name: string; section: string; branch: string;
    obtainedMarks: string; notSet: string;
  }
> = {
  bn: {
    class: "শ্রেণি", subject: "বিষয়", subjectCode: "বিষয় কোড", set: "সেট",
    time: "সময়", fullMarks: "পূর্ণমান", exam: "পরীক্ষা", date: "তারিখ",
    roll: "রোল", name: "নাম", section: "বিভাগ", branch: "শাখা",
    obtainedMarks: "প্রাপ্ত নম্বর", notSet: "নির্ধারিত নয়",
  },
  en: {
    class: "Class", subject: "Subject", subjectCode: "Subject Code", set: "Set",
    time: "Time", fullMarks: "Full Marks", exam: "Exam", date: "Date",
    roll: "Roll", name: "Name", section: "Section", branch: "Branch",
    obtainedMarks: "Marks Obtained", notSet: "Not set",
  },
  ar: {
    class: "الصف", subject: "المادة", subjectCode: "رمز المادة", set: "المجموعة",
    time: "الوقت", fullMarks: "الدرجات الكاملة", exam: "الامتحان", date: "التاريخ",
    roll: "الرقم", name: "الاسم", section: "الشعبة", branch: "الفرع",
    obtainedMarks: "الدرجات المحصلة", notSet: "غير محدد",
  },
};
const defaultFieldTexts: Partial<
  Record<HeaderKey, Partial<Record<HeaderLanguage, string>>>
> = {
  institute: { en: "Your Institution Name", ar: "اسم مؤسستك" },
  program: { en: "Model Test", ar: "اختبار نموذجي" },
  class: { en: "Class / Exam", ar: "الصف / الامتحان" },
  subject: { en: "Subject / Syllabus", ar: "المادة / المنهج" },
  setCode: { en: "Set Ka", ar: "المجموعة ك" },
  time: { en: "30 minutes", ar: "٣٠ دقيقة" },
  questionType: { en: "Multiple Choice", ar: "اختيار من متعدد" },
  note: {
    en: "Note: Fill in the circle for the correct answer.",
    ar: "ملاحظة: املأ دائرة الإجابة الصحيحة.",
  },
  extraInfo: {
    en: "Do not make any mark or sign on the question paper.",
    ar: "لا تضع أي علامة على ورقة الأسئلة.",
  },
  addNew: {
    en: "Batch, date, mobile number, address, branding, etc.",
    ar: "الدفعة، التاريخ، رقم الجوال، العنوان، العلامة التجارية، إلخ",
  },
  studentName: {
    en: "Student Name: ................................",
    ar: "اسم الطالب: ................................",
  },
  studentRoll: { en: "Roll: ................", ar: "الرقم: ................" },
};
const defaultBrandingTexts: Partial<Record<HeaderLanguage, string>> = {
  en: "Accurate questions for the best preparation",
  ar: "أسئلة دقيقة لأفضل استعداد",
};
/** Translate a field value only while it is still the untouched default. */
export function translateDefaultHeaderValue(
  key: HeaderKey,
  value: string,
  language: HeaderLanguage,
) {
  if (language === "bn") return value;
  const field = baseFields[key];
  return value === field.value
    ? (defaultFieldTexts[key]?.[language] ?? value)
    : value;
}
export function translateDefaultBranding(
  value: string,
  language: HeaderLanguage,
) {
  if (language === "bn" || value !== "নির্ভুল প্রশ্নে হোক শ্রেষ্ঠ প্রস্তুতি")
    return value;
  return defaultBrandingTexts[language] ?? value;
}
export const paperHeaderSchema = z.object({
  enabled: z.boolean().default(false),
  // Header format; old saved headers without it stay Bangla.
  language: z.enum(headerLanguages).default("bn"),
  mode: z.enum(["smart", "dynamic"]).default("smart"),
  layout: z.enum(["header", "branded"]).default("header"),
  name: z.string().trim().max(120).default(""),
  templateId: z.string().max(200).default(""),
  branding: z
    .string()
    .max(300)
    .default("নির্ভুল প্রশ্নে হোক শ্রেষ্ঠ প্রস্তুতি"),
  fields: z
    .object(
      Object.fromEntries(
        headerFieldDefinitions.map(([key]) => [key, entry]),
      ) as Record<HeaderKey, typeof entry>,
    )
    // Zod defaults are shallow: never share mutable field entries between
    // independently prepared papers (or let one grade rewrite another header).
    .default(() => structuredClone(baseFields)),
});
// Optional default-header presentation data; old header schema and stock stay unchanged.
const defaultHeaderText = z.string().max(2000);
export const defaultPaperHeaderSchema = z.object({
  enabled:z.boolean(),
  language:z.enum(headerLanguages).optional(),
  // Missing means automatic; an explicit empty string is an intentional edit.
  overrides:z.object({institute:defaultHeaderText.optional(),exam:defaultHeaderText.optional(),className:defaultHeaderText.optional(),subject:defaultHeaderText.optional(),time:defaultHeaderText.optional(),fullMarks:defaultHeaderText.optional()}).strict(),
}).strict();
export type PaperHeaderConfig = z.infer<typeof paperHeaderSchema>;
export const newHeader = () => paperHeaderSchema.parse({});
const maps = {
  institute: ["inst", "title"],
  program: ["exam", "exam"],
  class: ["cls", "cls"],
  subject: ["subject", "subject"],
  subjectCode: ["code", "subjCode"],
  setCode: [null, "setCode"],
  time: ["minutes", null],
  fullMarks: ["marks", null],
  questionType: ["section", null],
  extraInfo: ["instr", "instr"],
} as const;
// Reflect changes made in the existing Page Setup and visibility switches.
export function currentHeader(s: PaperSettings): PaperHeaderConfig {
  const header = structuredClone(s.header);
  if (!header.enabled) return header;
  for (const [key, [info, show]] of Object.entries(maps)) {
    const field = header.fields[key as HeaderKey];
    if (info) field.value = s.info[info];
    if (show) field.enabled = s.show[show];
  }
  return header;
}
export function applyHeader(
  s: PaperSettings,
  header: PaperHeaderConfig,
): PaperSettings {
  const next = {
    ...s,
    info: { ...s.info },
    show: { ...s.show },
    header: { ...header, enabled: true },
    // Keep the shared format selector in sync with the applied template's
    // language (old templates without one default to Bangla via schema).
    ...(s.defaultHeader ? {defaultHeader:{...s.defaultHeader,enabled:false,language:header.language ?? "bn"}} : {}),
  };
  for (const [key, [info, show]] of Object.entries(maps)) {
    const field = header.fields[key as HeaderKey];
    if (info) next.info[info] = field.value;
    if (show) next.show[show] = field.enabled;
  }
  return next;
}
