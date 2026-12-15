"use server";
import {
  requirePaidQuestions,
  requirePaidSelection,
} from "@/lib/wallet";
import { ensurePremadeTable } from "@/lib/premade-table";
import { visibleQuestions } from "@/lib/paper-generation";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const PREFIX = "qbpaper:";

async function paperUser() {
  const s = await auth();
  return s?.user?.id && s.user.role !== "STUDENT" ? s.user : null;
}

const Save = z.object({
  name: z.string().trim().min(1).max(120),
  ids: z.array(z.string()).min(1).max(300),
  settings: z.unknown(),
  premadeModelId: z.string().max(200).optional(),
  premadeIds: z.array(z.string().min(1).max(200)).max(300).optional(),
});

export type SavedPaper = {
  key: string;
  name: string;
  count: number;
  createdAt: string;
  ids: string[];
  settings: unknown;
  categories: string[];
  subjects: string[];
  chapters: string[];
  typeCounts: Record<string, number>;
  updatedAt: string;
  premadeModelId?: string;
  premadeItems?: Record<string, unknown>[];
};

export async function savePaper(
  raw: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await paperUser();
  if (!user) return { ok: false, error: "লগইন করুন।" };
  const p = Save.safeParse(raw);
  if (!p.success)
    return { ok: false, error: "নাম দিন এবং কমপক্ষে একটি প্রশ্ন রাখুন।" };
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    const premadeIds = (p.data.premadeIds ?? []).filter((itemId) =>
      p.data.ids.includes(itemId),
    );
    let premadeModelId = "";
    let premadeItems: Record<string, unknown>[] = [];
    if (premadeIds.length) {
      await ensurePremadeTable(db);
      const quote = await requirePaidSelection(user.id!, {
        dbIds: p.data.ids.filter((itemId) => !premadeIds.includes(itemId)),
        premadeModelId: p.data.premadeModelId ?? "",
        premadeIds,
      });
      premadeModelId = quote.premadeModelId;
      // Snapshot the paid premade items from the pool model so the saved
      // paper still opens if the pool model is later edited or removed.
      const model = await db.premadeModel.findUnique({
        where: { id: premadeModelId },
        select: { items: true },
      });
      const stored = Array.isArray(model?.items) ? model.items : [];
      premadeItems = stored.filter(
        (item: unknown): item is Record<string, unknown> =>
          !!item &&
          typeof item === "object" &&
          premadeIds.includes(
            String((item as Record<string, unknown>).id ?? ""),
          ),
      ) as Record<string, unknown>[];
    } else {
      await requirePaidQuestions(user.id!, p.data.ids);
    }
    await db.setting.create({
      data: {
        key: `${PREFIX}${user.id}:${id}`,
        value: JSON.stringify({
          ownerId: user.id,
          name: p.data.name,
          ids: p.data.ids,
          settings: p.data.settings ?? null,
          ...(premadeItems.length
            ? { premadeModelId, premadeItems }
            : {}),
          createdAt: new Date().toISOString(),
        }),
      },
    });
  } catch (e) {
    console.error("savePaper failed:", e);
    return { ok: false, error: "সেভ হয়নি। আবার চেষ্টা করুন।" };
  }
  revalidatePath("/question-builder/saved");
  return { ok: true };
}

export async function listPapers(): Promise<SavedPaper[]> {
  const user = await paperUser();
  if (!user) return [];
  const rows = await db.setting.findMany({
    where: { key: { startsWith: PREFIX } },
  });
  const out: SavedPaper[] = [];
  for (const r of rows) {
    try {
      const o = JSON.parse(r.value) as {
        ownerId?: string;
        updatedAt?: string;
        name?: string;
        ids?: string[];
        settings?: unknown;
        createdAt?: string;
        premadeModelId?: string;
        premadeItems?: Record<string, unknown>[];
      };
      if (
        !o.name ||
        !Array.isArray(o.ids) ||
        !o.ids.every((id) => typeof id === "string")
      )
        continue;
      if (o.ownerId ? o.ownerId !== user.id : user.role !== "ADMIN") continue;
      out.push({
        key: r.key,
        name: o.name,
        count: o.ids.length,
        createdAt: o.createdAt ?? "",
        ids: o.ids,
        settings: o.settings ?? null,
        updatedAt: o.updatedAt ?? o.createdAt ?? "",
        categories: [],
        subjects: [],
        chapters: [],
        typeCounts: {},
        premadeModelId: o.premadeModelId ?? "",
        premadeItems: Array.isArray(o.premadeItems) ? o.premadeItems : [],
      });
    } catch {}
  }
  const ids = [...new Set(out.flatMap((p) => p.ids))];
  if (ids.length) {
    const questions = await db.question.findMany({
      where: { id: { in: ids }, ...visibleQuestions(user.id) },
      select: {
        id: true,
        category: true,
        subject: true,
        topic: true,
        correct: true,
        options: true,
      },
    });
    const map = new Map(questions.map((q) => [q.id, q]));
    for (const paper of out) {
      const found = paper.ids
        .map((id) => map.get(id))
        .filter((q) => q !== undefined);
      paper.categories = [
        ...new Set(found.map((q) => q.category).filter(Boolean)),
      ];
      paper.subjects = [
        ...new Set(found.map((q) => q.subject).filter(Boolean)),
      ];
      paper.chapters = [...new Set(found.map((q) => q.topic).filter(Boolean))];
      found.forEach((q) => {
        const o = q.options as Record<string, unknown> | null;
        const type = q.correct
          ? "MCQ"
          : o && (o.stimulus || o.subQuestions || o.k || o.ক)
            ? "CQ"
            : "SHORT";
        paper.typeCounts[type] = (paper.typeCounts[type] || 0) + 1;
      });
      for (const item of paper.premadeItems ?? []) {
        const declared =
          typeof item.type === "string"
            ? item.type.trim().toUpperCase()
            : "";
        const type =
          declared === "MCQ" || declared === "CQ"
            ? declared
            : declared === "SHORT" || declared === "SQ"
              ? "SHORT"
              : item.correct
                ? "MCQ"
                : item.stimulus || item.subQuestions
                  ? "CQ"
                  : "SHORT";
        paper.typeCounts[type] = (paper.typeCounts[type] || 0) + 1;
        for (const [field, list] of [
          ["category", paper.categories],
          ["subject", paper.subjects],
          ["topic", paper.chapters],
        ] as const) {
          const value = item[field];
          if (typeof value === "string" && value && !list.includes(value))
            list.push(value);
        }
      }
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deletePaper(
  key: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await paperUser();
  if (!user || !key.startsWith(PREFIX))
    return { ok: false, error: "অনুমতি নেই।" };
  try {
    const row = await db.setting.findUnique({ where: { key } });
    if (!row) return { ok: false, error: "প্রশ্নপত্র পাওয়া যায়নি।" };
    const paper = JSON.parse(row.value);
    if (paper.ownerId ? paper.ownerId !== user.id : user.role !== "ADMIN")
      return { ok: false, error: "অনুমতি নেই।" };
    await db.setting.delete({ where: { key } });
  } catch {
    return { ok: false, error: "মুছে ফেলা যায়নি। আবার চেষ্টা করুন।" };
  }
  revalidatePath("/question-builder/saved");
  return { ok: true };
}
