import { z } from "zod";

export class OnlineExamError extends Error {}

export const examSetup = z
  .object({
    title: z.string().trim().min(3).max(120),
    category: z.string().trim().min(1).max(100),
    subjects: z.array(z.string().trim().min(1).max(150)).min(1).max(4),
    topics: z.array(z.string().trim().min(1).max(500)).min(1).max(60),
    count: z.number().int().min(1).max(100),
    minutes: z.number().int().min(1).max(180),
    negative: z.union([z.literal(0), z.literal(0.25), z.literal(0.5)]),
    startsAt: z.string().datetime().nullable().default(null),
    endsAt: z.string().datetime().nullable().default(null),
  })
  .refine(
    (s) =>
      !s.startsAt || !s.endsAt || Date.parse(s.endsAt) > Date.parse(s.startsAt),
    "শেষের সময় শুরুর পরে হতে হবে।",
  );
/** Only these fields may change on an owned draft. Published attempts stay immutable. */
export const draftExamSettings = z
  .object({
    title: z.string().trim().min(3).max(120),
    minutes: z.number().int().min(1).max(180),
    negative: z.union([z.literal(0), z.literal(0.25), z.literal(0.5)]),
    startsAt: z.string().datetime().nullable(),
    endsAt: z.string().datetime().nullable(),
  })
  .strict()
  .refine(
    (s) =>
      !s.startsAt || !s.endsAt || Date.parse(s.endsAt) > Date.parse(s.startsAt),
    "শেষের সময় শুরুর পরে হতে হবে।",
  );
export type DraftExamSettings = z.infer<typeof draftExamSettings>;

export type ExamSetup = z.infer<typeof examSetup>;
export type OnlineQuestion = {
  id: string;
  text: string;
  options: string[];
  correct: number;
  explanation: string;
  subject: string;
  topic: string;
};
export type OnlineExam = ExamSetup & {
  code: string;
  ownerId: string;
  status: "DRAFT" | "OPEN" | "CLOSED";
  createdAt: number;
  closedAt: number | null;
  version: string;
  questions: OnlineQuestion[];
  /** Absent on pre-billing exams. Never infer or back-charge legacy publications. */
  publication?: {
    charged: number;
    balanceAfter: number;
    packageCovered: boolean;
    admin: boolean;
    at: number;
  };
};
export type OnlineAttempt = {
  name: string;
  roll: string;
  phone: string;
  email: string;
  joinedAt: number;
  startedAt: number | null;
  submittedAt: number | null;
  answers: Record<string, number>;
  flags: number[];
  revision: number;
  leaves: number;
};
export type PublicQuestion = Omit<OnlineQuestion, "correct" | "explanation">;
export const codeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/);
export const identitySchema = z.object({
  name: z.string().trim().min(2).max(100),
  roll: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((s) =>
      s
        .normalize("NFKC")
        .replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c)))
        .toLowerCase(),
    ),
  phone: z.string().trim().max(30).default(""),
  email: z.union([z.literal(""), z.string().email().max(254)]).default(""),
});
export function publicQuestions(exam: OnlineExam): PublicQuestion[] {
  return exam.questions.map(({ id, text, options, subject, topic }) => ({
    id,
    text,
    options,
    subject,
    topic,
  }));
}
export function examClosed(exam: OnlineExam, now = Date.now()) {
  return (
    exam.status === "CLOSED" ||
    (exam.status === "OPEN" && !!exam.endsAt && now >= Date.parse(exam.endsAt))
  );
}
export function deadline(exam: OnlineExam, attempt: OnlineAttempt) {
  if (attempt.startedAt === null) return null;
  return Math.min(
    attempt.startedAt + exam.minutes * 60_000,
    exam.closedAt ?? Infinity,
    exam.endsAt ? Date.parse(exam.endsAt) : Infinity,
  );
}
export function finished(
  exam: OnlineExam,
  attempt: OnlineAttempt,
  now = Date.now(),
) {
  const end = deadline(exam, attempt);
  return (
    attempt.submittedAt !== null ||
    (end !== null && now >= end) ||
    examClosed(exam, now)
  );
}
export function scoreOnline(exam: OnlineExam, attempt: OnlineAttempt) {
  let correct = 0,
    wrong = 0;
  exam.questions.forEach((q, i) => {
    const a = attempt.answers[String(i)];
    if (Number.isInteger(a) && a >= 0 && a < 4) {
      if (a === q.correct) correct++;
      else wrong++;
    }
  });
  return {
    score: Math.round((correct - wrong * exam.negative) * 100) / 100,
    correct,
    wrong,
    blank: exam.questions.length - correct - wrong,
    total: exam.questions.length,
  };
}
/** Accept only complete standalone approved MCQ rows. Never expose authoring metadata. */
export function bankMCQ(row: {
  id: string;
  text: string;
  options: unknown;
  correct: string;
  explanation: string;
  subject: string;
  topic: string;
}): OnlineQuestion | null {
  const o = row.options;
  if (
    !o ||
    typeof o !== "object" ||
    Array.isArray(o) ||
    !row.text.trim() ||
    row.text.length > 12000
  )
    return null;
  const v = o as Record<string, unknown>;
  // Linked passage/task contracts cannot be flattened into standalone questions.
  if (
    Object.keys(v).some(
      (k) => !["A", "B", "C", "D", "_provenance", "_authoring"].includes(k),
    )
  )
    return null;
  const options = [v.A, v.B, v.C, v.D];
  if (
    !options.every(
      (x) => typeof x === "string" && x.trim() && x.length <= 6000,
    ) ||
    new Set(options.map((x) => String(x).trim())).size !== 4 ||
    !/^[ABCD]$/.test(row.correct)
  )
    return null;
  return {
    id: row.id,
    text: row.text,
    options: options as string[],
    correct: "ABCD".indexOf(row.correct),
    explanation: row.explanation,
    subject: row.subject,
    topic: row.topic,
  };
}
export function validateResponses(raw: unknown, count: number) {
  const parsed = z
    .object({
      revision: z.number().int().min(0),
      answers: z.record(z.string(), z.number().int().min(0).max(3)),
      flags: z.array(z.number().int().min(0)).max(100),
      leaves: z.number().int().min(0).max(100000).default(0),
    })
    .parse(raw);
  if (
    Object.keys(parsed.answers).length > count ||
    Object.keys(parsed.answers).some(
      (k) => !/^\d+$/.test(k) || String(Number(k)) !== k || Number(k) >= count,
    ) ||
    parsed.flags.some((i) => i >= count)
  )
    throw new OnlineExamError("উত্তরের তথ্য সঠিক নয়।");
  return { ...parsed, flags: [...new Set(parsed.flags)] };
}
