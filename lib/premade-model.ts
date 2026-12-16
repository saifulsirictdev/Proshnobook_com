import { z } from "zod";
import { settingsSchema, type PaperItem, type PaperSettings } from "./paper-builder";
import { NCTB_CLASSES } from "./nctb-data";
import { MADRASA_CLASSES, madrasaClassLabel } from "./madrasa-data";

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
    // Optional on import: defaults are filled server-side so a hand-written
    // JSON only needs category/subject/variant/title/minutes/totalMarks/items.
    settings: settingsSchema.optional(),
  })
  .strict();

export type PremadeModelInput = Omit<
  z.infer<typeof premadeModelSchema>,
  "settings"
> & { settings: PaperSettings };

type PremadeItemInput = z.infer<typeof premadeItemSchema>;

/** Subject names valid for a builder category, or null for unknown category. */
function catalogSubjects(category: string): string[] | null {
  const madrasa = MADRASA_CLASSES.find((c) => c.class === category);
  if (madrasa) return madrasa.subjects.map((s) => s.name);
  const key =
    category === "SSC"
      ? "Class 9"
      : category === "HSC"
        ? "Class 11-12"
        : /^\d+$/.test(category)
          ? `Class ${category}`
          : category;
  const nctb = NCTB_CLASSES.find((c) => c.class === key);
  return nctb ? nctb.subjects.map((s) => s.name) : null;
}

export type PremadeItemKind = "MCQ" | "SHORT" | "CQ";

/** Item kind, mirroring wallet pricing inference; null = unrecognisable. */
export function premadeItemKind(item: PremadeItemInput): PremadeItemKind | null {
  const declared =
    typeof item.type === "string" ? item.type.trim().toUpperCase() : "";
  if (declared === "MCQ" || declared === "SHORT" || declared === "CQ")
    return declared;
  if (declared === "SQ") return "SHORT";
  if (declared) return null;
  if (item.correct?.trim() && item.options) return "MCQ";
  if (item.subQuestions || item.stimulus?.trim()) return "CQ";
  return "SHORT";
}

export function premadeItemCounts(items: PremadeItemInput[]) {
  const counts = { MCQ: 0, SHORT: 0, CQ: 0 };
  for (const item of items) {
    const kind = premadeItemKind(item);
    if (kind) counts[kind]++;
  }
  return counts;
}

function validatePremadeModel(
  model: z.infer<typeof premadeModelSchema>,
): void {
  const subjects = catalogSubjects(model.category);
  if (!subjects)
    throw Error(
      `শ্রেণি "${model.category}" ক্যাটালগে নেই। শ্রেণির নাম হুবহু ক্যাটালগ অনুযায়ী লিখুন (যেমন "Madrasa class_11_12", "SSC")।`,
    );
  if (!subjects.includes(model.subject))
    throw Error(
      `বিষয় "${model.subject}" এই শ্রেণির (${model.category}) ক্যাটালগে নেই। বিষয়ের নাম হুবহু মিলিয়ে লিখুন, নইলে model কখনোই Auto Model-এ আসবে না।`,
    );
  const seen = new Set<string>();
  model.items.forEach((item, index) => {
    const at = `${index + 1} নম্বর প্রশ্ন (id: ${item.id})`;
    if (seen.has(item.id)) throw Error(`${at}: একই id একাধিকবার আছে।`);
    seen.add(item.id);
    if (item.category && item.category !== model.category)
      throw Error(`${at}: প্রশ্নের category model-এর শ্রেণির সঙ্গে মিলছে না।`);
    if (item.subject && item.subject !== model.subject)
      throw Error(`${at}: প্রশ্নের subject model-এর বিষয়ের সঙ্গে মিলছে না।`);
    const kind = premadeItemKind(item);
    if (!kind)
      throw Error(`${at}: type বোঝা যাচ্ছে না। type দিন MCQ, SHORT অথবা CQ।`);
    if (model.variant === "MCQ" && kind !== "MCQ")
      throw Error(`${at}: MCQ model-এ শুধু MCQ প্রশ্ন থাকবে।`);
    if (model.variant === "CQ" && kind === "MCQ")
      throw Error(`${at}: লিখিত model-এ MCQ প্রশ্ন থাকবে না।`);
    if (kind === "MCQ") {
      const options = item.options ?? {};
      const values = ["A", "B", "C", "D"].map((k) => options[k]?.trim());
      if (values.some((v) => !v))
        throw Error(`${at}: MCQ-তে A, B, C, D — চারটি option-ই লাগবে।`);
      if (new Set(values).size !== 4)
        throw Error(`${at}: MCQ-র চারটি option আলাদা হতে হবে।`);
      if (!item.correct || !["A", "B", "C", "D"].includes(item.correct.trim()))
        throw Error(`${at}: correct-এ সঠিক option-এর অক্ষর দিন (A/B/C/D)।`);
    }
    if (kind === "CQ" && item.subQuestions) {
      const parts = item.subQuestions;
      if (![parts.k, parts.kh, parts.g, parts.gh].every((p) => p.trim()))
        throw Error(`${at}: সৃজনশীল প্রশ্নে ক, খ, গ, ঘ — চারটি অংশই লাগবে।`);
    }
  });
  const counts = premadeItemCounts(model.items);
  if (model.variant === "CQ" && counts.CQ + counts.SHORT === 0)
    throw Error("লিখিত model-এ অন্তত একটি সৃজনশীল বা সংক্ষিপ্ত প্রশ্ন লাগবে।");
}

function withSettingsDefaults(
  model: z.infer<typeof premadeModelSchema>,
): PremadeModelInput {
  const settings = settingsSchema.parse(model.settings ?? {});
  const counts = premadeItemCounts(model.items);
  if (!settings.info.cls.trim())
    settings.info.cls = model.category.startsWith("Madrasa ")
      ? madrasaClassLabel(model.category)
      : model.category;
  if (!settings.info.subject.trim()) settings.info.subject = model.subject;
  if (!settings.info.exam.trim()) settings.info.exam = model.title;
  if (!settings.info.minutes.trim())
    settings.info.minutes = String(model.minutes);
  if (!settings.info.marks.trim())
    settings.info.marks = String(model.totalMarks);
  if (!settings.info.section.trim() || settings.info.section === "বহুনির্বাচনি অংশ")
    settings.info.section =
      model.variant === "MCQ" ? "বহুনির্বাচনি অংশ" : "সৃজনশীল ও সংক্ষিপ্ত প্রশ্ন";
  if (!settings.cfg.expectedMCQ) settings.cfg.expectedMCQ = counts.MCQ;
  if (!settings.cfg.expectedCQ) settings.cfg.expectedCQ = counts.CQ;
  if (!settings.cfg.expectedSHORT) settings.cfg.expectedSHORT = counts.SHORT;
  if (!settings.cfg.mcqAnswer) settings.cfg.mcqAnswer = counts.MCQ;
  if (!settings.cfg.cqAnswer) settings.cfg.cqAnswer = counts.CQ;
  if (!settings.cfg.shortAnswer) settings.cfg.shortAnswer = counts.SHORT;
  return { ...model, settings };
}

const FIELD_LABELS: Record<string, string> = {
  category: "category (শ্রেণি)",
  subject: "subject (বিষয়)",
  variant: 'variant ("MCQ" অথবা "CQ")',
  title: "title (শিরোনাম)",
  minutes: "minutes (সময়, মিনিটে সংখ্যা)",
  totalMarks: "totalMarks (পূর্ণমান, সংখ্যা)",
  items: "items (প্রশ্নের তালিকা)",
  settings: "settings",
  id: "id",
  text: "text (প্রশ্ন)",
};

/** Parse and validate an admin-provided premade model JSON string. */
export function parsePremadeModel(raw: string): PremadeModelInput {
  if (Buffer.byteLength(raw, "utf8") > PREMADE_MODEL_MAX_BYTES)
    throw Error("JSON ফাইল সর্বোচ্চ ৭৫০ KB হতে পারে।");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("JSON ফরম্যাট শুদ্ধ নয়। আবার চেষ্টা করুন।");
  }
  let model: z.infer<typeof premadeModelSchema>;
  try {
    model = premadeModelSchema.parse(parsed);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const issue = e.issues[0];
      const path = issue?.path.join(".") ?? "";
      const field = FIELD_LABELS[String(issue?.path[0] ?? "")] ?? path;
      throw Error(
        `JSON-এ ${field || "কোনো একটি ঘর"} ঠিকমতো দেওয়া হয়নি${path ? ` (${path})` : ""}। ঘরটি যাচাই করে আবার চেষ্টা করুন।`,
      );
    }
    throw e;
  }
  validatePremadeModel(model);
  return withSettingsDefaults(model);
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

/**
 * Auto-provision the PremadeModel table on first use.
 *
 * The project ships no migration folder; the production database (Neon) is
 * migrated with additive, idempotent SQL. Calling this from the admin API
 * routes and the server action means the table exists the moment an admin
 * first touches the import/manage flow — no manual migration step needed.
 * Repeat calls are free: the guard keeps a single in-flight promise.
 */
let ensurePromise: Promise<void> | null = null;

export function ensurePremadeTable(client: {
  $executeRawUnsafe: (sql: string, ...values: unknown[]) => Promise<unknown>;
}): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await client.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "PremadeModel" (
          "id" TEXT NOT NULL,
          "category" TEXT NOT NULL,
          "subject" TEXT NOT NULL,
          "variant" TEXT NOT NULL,
          "title" TEXT NOT NULL,
          "minutes" INTEGER NOT NULL,
          "totalMarks" INTEGER NOT NULL,
          "items" JSONB NOT NULL,
          "settings" JSONB NOT NULL,
          "source" TEXT NOT NULL DEFAULT 'admin-import',
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "PremadeModel_pkey" PRIMARY KEY ("id")
        );
      `);
      await client.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "PremadeModel_category_subject_variant_idx"
          ON "PremadeModel"("category", "subject", "variant");
      `);
    })().catch((e) => {
      // Allow a later request to try again.
      ensurePromise = null;
      throw e;
    });
  }
  return ensurePromise;
}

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
