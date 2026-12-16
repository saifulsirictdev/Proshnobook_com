import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  bankPostActor,
  bankReply,
  bankRequestBytes,
} from "@/lib/question-bank-http";
import { mutateBank } from "@/lib/admin-question-bank";
import {
  arabicImportPaperConfig,
  normalizeSectionQuestion,
  parseArabicSectionImport,
  type ArabicSectionImportItem,
  type ArabicSectionImportParse,
} from "@/lib/arabic-section-import";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
export const maxDuration = 120;

const inputSchema = z
  .object({
    action: z.enum(["check", "import"]),
    json: z.string().min(1).max(2_000_000),
  })
  .strict();

async function existingKeys(
  parsed: ArabicSectionImportParse,
): Promise<Set<string>> {
  const config = arabicImportPaperConfig(parsed.paper);
  const rows = await db.question.findMany({
    where: {
      category: parsed.category,
      subject: parsed.subject,
      topic: { in: config.sections.map((s) => s.topic) },
    },
    select: { topic: true, text: true },
    take: 20001,
  });
  return new Set(
    rows.map(
      (r: { topic: string; text: string }) =>
        `${parsed.subject}\n${r.topic}\n${normalizeSectionQuestion(r.text)}`,
    ),
  );
}

function itemKey(item: ArabicSectionImportItem): string {
  return `${item.subject}\n${item.topic}\n${normalizeSectionQuestion(item.question)}`;
}

export async function POST(req: Request) {
  let actor;
  try {
    actor = await bankPostActor(req, "application/json");
  } catch {
    return bankReply(
      { error: "শুধু একই origin-এর Admin অনুরোধ গ্রহণ করা হয়।" },
      403,
    );
  }
  try {
    const input = inputSchema.parse(
      JSON.parse((await bankRequestBytes(req, 2_100_000)).toString("utf8")),
    );
    const parsed = parseArabicSectionImport(input.json);
    const existing = await existingKeys(parsed);
    const duplicates = parsed.items.filter((item) =>
      existing.has(itemKey(item)),
    );
    const fresh = parsed.items.filter(
      (item) => !existing.has(itemKey(item)),
    );

    if (input.action === "check") {
      return bankReply({
        paper: parsed.paper,
        subject: parsed.subject,
        counts: parsed.counts,
        total: parsed.items.length,
        importable: fresh.length,
        duplicates: duplicates.map((item) => ({
          index: item.index,
          topic: item.topic,
        })),
        errors: parsed.errors,
      });
    }

    if (parsed.errors.length > 0)
      return bankReply(
        {
          error:
            "যাচাইয়ে ভুল আছে, আগে ঠিক করুন: " + parsed.errors.join(" "),
          errors: parsed.errors,
        },
        400,
      );
    if (fresh.length === 0)
      return bankReply(
        {
          error:
            duplicates.length > 0
              ? "সব item আগেই আছে, নতুন কিছু import হয়নি।"
              : "Import করার মতো item নেই।",
        },
        400,
      );

    const results: {
      index: number;
      topic: string;
      status: "imported" | "skipped" | "failed";
      error?: string;
    }[] = duplicates.map((item) => ({
      index: item.index,
      topic: item.topic,
      status: "skipped" as const,
      error: "একই প্রশ্ন আগেই আছে।",
    }));

    for (const item of fresh) {
      try {
        // Deterministic id: re-importing the same section text is idempotent.
        const id =
          "arabicsec_" +
          createHash("sha256").update(itemKey(item)).digest("hex");
        const created = await mutateBank(
          actor.id,
          {
            operation: "create",
            draft: {
              category: item.category,
              subject: item.subject,
              topic: item.topic,
              type: "SQ",
              lang: "Arabic",
              difficulty: "MEDIUM",
              text: item.question,
              explanation: item.answer,
              options: {},
              correct: "",
            },
          },
          {
            id,
            source: "ADMIN_ARABIC_SECTION_IMPORT",
            provenance: {
              kind: "ARABIC_SECTION_IMPORT",
              paper: item.paper,
              section: item.sectionKey,
              importedAt: new Date().toISOString(),
              providedByAdmin: true,
              independentlyVerified: false,
            },
          },
        );
        // Owner import = live (decision 2026-12-16): approve immediately so
        // Auto Model can pick the item. Answer stays in explanation, hidden
        // from the student paper by existing format behavior.
        await mutateBank(actor.id, {
          operation: "approve",
          id: created.id,
          revision: created.revision,
        });
        results.push({
          index: item.index,
          topic: item.topic,
          status: "imported",
        });
      } catch (e) {
        results.push({
          index: item.index,
          topic: item.topic,
          status: "failed",
          error:
            e instanceof Error && /^[\u0980-\u09ff]/.test(e.message)
              ? e.message
              : "সেভ হয়নি; duplicate বা সমস্যা হতে পারে। আবার যাচাই করুন।",
        });
      }
    }

    revalidatePath("/admin/questions/bank");
    const imported = results.filter((r) => r.status === "imported").length;
    return bankReply({
      paper: parsed.paper,
      subject: parsed.subject,
      imported,
      skipped: results.filter((r) => r.status === "skipped").length,
      failed: results.filter((r) => r.status === "failed").length,
      results: results.sort((a, b) => a.index - b.index),
      status: "APPROVED_LIVE",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    return bankReply(
      {
        error: /^[\u0980-\u09ff]/.test(message)
          ? message
          : "Import যাচাই হয়নি। JSON template অনুযায়ী আছে কি না দেখুন।",
      },
      400,
    );
  }
}
