/**
 * ModelTest প্রশ্ন JSON এর সাথে রাখা হেডার টেক্সটের সাধারণ হেলপার।
 *
 * এই ফাইলে "use server" নেই — এখানে সাধারণ (sync) export করা যায়,
 * কারণ app/actions/model-test.ts এর মতো "use server" ফাইলে কেবল
 * async server action আপোর্ট করা যায়।
 *
 * হেডারের এডিটেবল লেখা (institute/exam/className/subject/time/fullMarks)
 * প্রশ্নগুলোর সাথেই একই JSON-এ রাখা হয় — কোনো নতুন DB কলাম প্রয়োজন নেই।
 * আগের প্লেইন অ্যারে ফরম্যাটের টেস্টগুলো ঠিক কাজ করবে।
 */

export const HEADER_TEXT_KEYS = [
  "institute",
  "exam",
  "className",
  "subject",
  "time",
  "fullMarks",
] as const;

export type HeaderText = Partial<
  Record<(typeof HEADER_TEXT_KEYS)[number], string>
>;

/** প্রশ্ন অ্যারে + হেডার টেক্সট একটি ওয়্যার করে স্টোর করার ফরম্যাটে পাকানো। */
export function withHeaderText(questions: unknown, header: HeaderText): unknown {
  const anyHeader = Object.values(header).some((v) => v.length > 0);
  if (!anyHeader) return questions;
  return { questions, headerText: header };
}

/** ওয়্যার করা ফরম্যাট থেকে প্রশ্ন অ্যারে ফিরিয়ে দেয় (আগের ফরম্যাটও সামর্থ্য করে)。 */
export function extractQuestions(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { questions?: unknown }).questions)
  ) {
    return (raw as { questions: unknown[] }).questions;
  }
  return [];
}

/** ওয়্যার করা ফরম্যাট থেকে হেডার টেক্সট ফিরিয়ে দেয়। */
export function extractHeaderText(raw: unknown): HeaderText {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const header = (raw as { headerText?: unknown }).headerText;
    if (header && typeof header === "object") return header as HeaderText;
  }
  return {};
}
