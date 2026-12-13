import { z } from "zod";
import { settingsSchema, type PaperItem, type PaperSettings } from "./paper-builder";

/**
 * Admin-imported ready model tests (premade pool).
 *
 * Admin prepares a full model test as JSON (items + settings), imports it via
 * the admin panel, and the auto-model flow picks one randomly per
 * category/subject/variant instead of assembling from the database.
 * Works for every class and every subject — no hardcoded blueprint needed.
 */

export const PREMADE_MODEL_MAX_BYTES = 750000;

const premadeItemSchema = z.object({
  id: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(10000),
  options: z.record(z.string(), z.string()).optional(),
  correct: z.string().max(200).optional(),
  explanation: z.string().max(10000).optional(),
  category: z.string().max(100).optional(),
  subject: z.string().max(200).optional(),
  topic: z.string().max(500).optional(),
  source: z.string().max(200).optional(),
  type: z.string().max(20).optional(),
  stimulus: z.string().max(10000).optional(),
  subQuestions: z
    .object({
      k: z.string().max(10000),
      kh: z.string().max(10000),
      g: z.string().max(10000),
      gh: z.string().max(10000),
    })
    .optional(),
  marks: z.number().int().min(1).max(200).optional(),
  partMarks: z.record(z.string(), z.number().int().min(1).max(200)).optional(),
  answers: z.record(z.string(), z.string()).optional(),
  provenance: z.unknown().optional(),
  englishGroup: z.unknown().optional(),
}).passthrough();

export const premadeModelSchema = z
  .object({
    category: z.string().trim().min(1).max(100),
    subject: z.string().trim().min(1).max(200),
    variant: z.enum(["MCQ", "CQ"]),
    title: z.string().trim().min(1).max(300),
    minutes: z.number().int().min(1).max(360),
    totalMarks: z.number().int().min(1).max(1000),
    items: z.array(premadeItemSchema).min(1).max(200),
    settings: settingsSchema,
  })
  .strict();

export type PremadeModelInput = z.infer<typeof premadeModelSchema>;

/** Parse and validate an admin-provided premade model JSON string. */
export function parsePremadeModel(raw: string): PremadeModelInput {
  if (Buffer.byteLength(raw, "utf8") > PREMADE_MODEL_MAX_BYTES)
    throw Error("JSON ফাইল সর্বোচ্চ ৭৫০ KB হতে পারে।");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("JSON ফরম্যাট শুদ্ধ নয়। আবার চেষ্টা করুন।");
  }
  return premadeModelSchema.parse(parsed);
}

/** Normalize stored items to the editor's PaperItem shape. */
export function premadeItems(raw: unknown): PaperItem[] {
  const items = z.array(premadeItemSchema).parse(raw ?? []);
  return items.map((q) => ({ ...q })) as PaperItem[];
}

/** Normalize stored settings to the editor's PaperSettings shape. */
export function premadeSettings(raw: unknown): PaperSettings {
  return settingsSchema.parse(raw ?? {});
}

export { ensurePremadeTable } from "./premade-table";

export type PremadeModelRow = {
  id: string;
  category: string;
  subject: string;
  variant: string;
  title: string;
  minutes: number;
  totalMarks: number;
  items: unknown;
  settings: unknown;
  source: string;
  createdAt: Date;
};

/** Pick a random premade model from the pool for the given scope. */
export function pickPremadeModel(
  rows: PremadeModelRow[],
  random: () => number = Math.random,
): PremadeModelRow | null {
  if (!rows.length) return null;
  return rows[Math.floor(random() * rows.length)];
}
