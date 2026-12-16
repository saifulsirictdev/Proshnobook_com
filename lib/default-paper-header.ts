import {
  convertHeaderDigits,
  defaultPaperHeaderSchema,
  headerLabels,
  translateHeaderText,
  type HeaderLanguage,
} from "./paper-header";
import type { z } from "zod";
import type { PaperItem, PaperSettings } from "./paper-builder";

export const defaultHeaderKeys = [
  "institute",
  "exam",
  "className",
  "subject",
  "time",
  "fullMarks",
] as const;
export type DefaultHeaderKey = (typeof defaultHeaderKeys)[number];
export type DefaultHeaderValues = Record<DefaultHeaderKey, string>;
export { defaultPaperHeaderSchema };
export type DefaultPaperHeader = z.infer<typeof defaultPaperHeaderSchema>;
const grades = ["ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ"];
/** Bangla display labels for Madrasa category keys stored in the DB. */
const madrasaClassLabels: Record<string, Record<HeaderLanguage, string>> = {
  "Madrasa class_6": {
    bn: "দাখিল ৬ষ্ঠ শ্রেণি",
    en: "Dakhil Class 6",
    ar: "الداخل: الصف السادس",
  },
  "Madrasa class_7": {
    bn: "দাখিল ৭ম শ্রেণি",
    en: "Dakhil Class 7",
    ar: "الداخل: الصف السابع",
  },
  "Madrasa class_8": {
    bn: "দাখিল ৮ম শ্রেণি",
    en: "Dakhil Class 8",
    ar: "الداخل: الصف الثامن",
  },
  // Legacy grouped key (pre-split papers/rows): label unchanged.
  "Madrasa class_6_8": {
    bn: "দাখিল ৬ষ্ঠ - ৮ম শ্রেণি",
    en: "Dakhil Class 6–8",
    ar: "الداخل: الصفوف ٦–٨",
  },
  "Madrasa class_9_10": {
    bn: "দাখিল ৯ম - ১০ম শ্রেণি",
    en: "Dakhil Class 9–10",
    ar: "الداخل: الصفوف ٩–١٠",
  },
  "Madrasa class_11_12": {
    bn: "আলিম ১১শ - ১২শ শ্রেণি",
    en: "Alim Class 11–12",
    ar: "العالم: الصفوف ١١–١٢",
  },
};
/** Paper-header class label: never print a raw category code. */
export function paperClassLabel(
  text: string,
  language: HeaderLanguage = "bn",
) {
  const trimmed = text.trim();
  const madrasa = madrasaClassLabels[trimmed];
  if (madrasa) return madrasa[language];
  const match = /^(?:class|grade)\s*(6|7|8|9|10|11|12)$/i.exec(trimmed);
  if (!match) return text;
  return language === "en"
    ? `Class ${match[1]}`
    : language === "ar"
      ? `الصف ${match[1].replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)])}`
      : `${grades[Number(match[1]) - 6]} শ্রেণি`;
}
function subjectLabel(text: string, language: HeaderLanguage = "bn") {
  return translateHeaderText(text, language);
}
const defaultHeaderTexts: Record<
  HeaderLanguage,
  { institute: string; exam: string; className: string; subject: string }
> = {
  bn: {
    institute: "প্রশ্নবুক.কম উচ্চ বিদ্যালয় ও কলেজ",
    exam: "অর্ধ বার্ষিক/বার্ষিক পরীক্ষা -২০২৭",
    className: "শ্রেণি নির্ধারিত নয়",
    subject: "বিষয় নির্ধারিত নয়",
  },
  en: {
    institute: "Proshnobook.com High School and College",
    exam: "Half-Yearly/Annual Examination -2027",
    className: "Class not set",
    subject: "Subject not set",
  },
  ar: {
    institute: "مدرسة وكلية برشنوبوك.كوم الثانوية",
    exam: "امتحان نصف السنة/السنوي -٢٠٢٧",
    className: "الصف غير محدد",
    subject: "المادة غير محددة",
  },
};
const unique = (items: PaperItem[], key: "category" | "subject") => [
  ...new Set(items.map((q) => q[key]?.trim()).filter((x): x is string => !!x)),
];
/** Derive from the WHOLE selected paper, never a page fragment or one MCQ/CQ section.
 * Time is the user's Page Setup duration; do not invent an official exam duration.
 * Explicit full marks win. Otherwise use the existing renderer's 1/10/1 scoring.
 */
export function automaticDefaultHeader(
  s: PaperSettings,
  items: PaperItem[],
  language: HeaderLanguage = s.defaultHeader?.language ??
    s.header.language ??
    "bn",
): DefaultHeaderValues {
  const types = { MCQ: 0, CQ: 0, SHORT: 0 };
  let marks = 0;
  const division = s.cfg.divisionFilter;
  const hasDivision = items.some(
    (q) =>
      (s.attachments[q.id]?.division || q.topic || "সাধারণ বিভাগ") === division,
  );
  for (const q of items) {
    if (q.englishGroup) {
      marks += q.englishGroup.tasks.reduce((sum, t) => sum + t.marks, 0);
      continue;
    }
    const type = q.type || (q.stimulus ? "CQ" : q.correct ? "MCQ" : "SHORT");
    if (
      type === "CQ" &&
      s.show.divisions &&
      division &&
      hasDivision &&
      (s.attachments[q.id]?.division || q.topic || "সাধারণ বিভাগ") !== division
    )
      continue;
    if (type in types) types[type as keyof typeof types]++;
  }
  for (const type of ["MCQ", "CQ", "SHORT"] as const) {
    const requested =
      type === "MCQ"
        ? s.cfg.mcqAnswer
        : type === "CQ"
          ? s.cfg.cqAnswer
          : s.cfg.shortAnswer;
    marks +=
      Math.min(types[type], requested || types[type]) *
      (type === "CQ" ? 10 : 1);
  }
  const defaults = defaultHeaderTexts[language];
  return {
    institute: translateHeaderText(s.info.inst.trim() || defaults.institute, language),
    exam: translateHeaderText(s.info.exam.trim() || defaults.exam, language),
    className:
      unique(items, "category")
        .map((v) => paperClassLabel(v, language))
        .join(" / ") ||
      translateHeaderText(paperClassLabel(s.info.cls.trim(), language), language) ||
      defaults.className,
    subject:
      unique(items, "subject")
        .map((v) => subjectLabel(v, language))
        .join(" / ") ||
      translateHeaderText(s.info.subject.trim(), language) ||
      defaults.subject,
    time: s.info.minutes.trim()
      ? translateHeaderText(s.info.minutes.trim(), language)
      : headerLabels[language].notSet,
    fullMarks: s.info.marks.trim()
      ? translateHeaderText(s.info.marks.trim(), language)
      : marks
        ? convertHeaderDigits(String(marks), language)
        : headerLabels[language].notSet,
  };
}
export function resolveDefaultHeader(s: PaperSettings, items: PaperItem[]) {
  const language =
    s.defaultHeader?.language ?? s.header.language ?? "bn";
  const overrides = Object.fromEntries(
    Object.entries(s.defaultHeader?.overrides ?? {}).map(([key, value]) => [
      key,
      value === undefined ? value : translateHeaderText(value, language),
    ]),
  );
  return { ...automaticDefaultHeader(s, items), ...overrides };
}
export function usesDefaultHeader(s: PaperSettings) {
  return !s.header.enabled && s.defaultHeader?.enabled === true;
}
/** UI opt-in only: schema/default restoration never rewrites historical papers,
 * prepared-stock digests, bought papers or marketplace previews. */
export function withDefaultHeader(
  s: PaperSettings,
  explicit = false,
): PaperSettings {
  if (!explicit && (s.defaultHeader || s.header.enabled)) return s;
  return {
    ...s,
    header: { ...s.header, enabled: false },
    defaultHeader: {
      enabled: true,
      language: s.defaultHeader?.language ?? s.header.language ?? "bn",
      overrides: { ...s.defaultHeader?.overrides },
    },
  };
}
