export const QUESTION_TYPE_OPTIONS = [
  { value: "ALL", label: "সকল প্রকার" },
  { value: "MCQ", label: "MCQ" },
  { value: "SHORT", label: "সংক্ষিপ্ত" },
  { value: "CQ", label: "সৃজনশীল" },
  { value: "MCQ_SHORT", label: "MCQ, সংক্ষিপ্ত" },
  { value: "MCQ_SHORT_CQ", label: "MCQ, সংক্ষিপ্ত, সৃজনশীল" },
] as const;
/** Written-only filter (সংক্ষিপ্ত + সৃজনশীল, no MCQ). Not a dropdown
 * option: subjects with no MCQ in the exam (Madrasah Arabic 1st/2nd
 * paper, owner decision 2026-12-16) hide the প্রশ্নের ধরন selector
 * entirely and always use this filter. */
export const WRITTEN_QUESTION_TYPE = "SHORT_CQ";
export function normalizeQuestionType(value: unknown) {
  if (value === WRITTEN_QUESTION_TYPE) return WRITTEN_QUESTION_TYPE;
  return QUESTION_TYPE_OPTIONS.some((o) => o.value === value)
    ? String(value)
    : "ALL";
}
/** প্রশ্নের ধরন dropdown options; empty for written-only subjects so
 * callers hide the selector instead of offering MCQ. */
export function questionTypeOptionsFor(writtenOnly: boolean) {
  return writtenOnly ? [] : QUESTION_TYPE_OPTIONS;
}
export const MODEL_VARIANT_OPTIONS = [
  { id: "MCQ", title: "MCQ", desc: "নৈর্ব্যক্তিক" },
  { id: "CQ", title: "CQ", desc: "সৃজনশীল / লিখিত" },
] as const;
/** Auto Model variant buttons; written-only subjects get CQ only. */
export function modelVariantOptionsFor(writtenOnly: boolean) {
  return writtenOnly
    ? MODEL_VARIANT_OPTIONS.filter((option) => option.id !== "MCQ")
    : MODEL_VARIANT_OPTIONS;
}
export function selectedQuestionTypes(value: unknown): string[] {
  const v = normalizeQuestionType(value);
  return v === "ALL" ? ["MCQ", "SHORT", "CQ"] : v.split("_");
}
