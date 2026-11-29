"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { loadEnglishPaper, saveEnglishPaper } from "./english-paper";
import { loadEnglishStock } from "@/lib/english/stock";
import { englishExchangeCandidates } from "@/lib/english/exchange";
import { englishLegacyPaper } from "@/lib/english/legacy-builder";

const request = z.object({ key: z.string().min(1).max(400), groupId: z.string().regex(/^english-item:v1:[a-f0-9]{64}$/) });
async function candidates(key: string, groupId: string) {
  request.parse({ key, groupId });
  // Ownership/teacher permission is checked before any stock reads.
  const draft = await loadEnglishPaper(key);
  if (!draft) throw Error("এই খসড়ায় প্রবেশাধিকার নেই।");
  const stock = await loadEnglishStock(draft.selection.grade, (prefix, cursor) => db.setting.findMany({
    where: { key: { startsWith: prefix, ...(cursor ? { gt: cursor } : {}) } },
    orderBy: { key: "asc" }, take: 100,
  }), draft.selection.paper);
  return { draft, options: englishExchangeCandidates(draft, groupId, stock) };
}
export async function listEnglishExchanges(key: string, groupId: string) {
  try {
    const { draft, options } = await candidates(key, groupId);
    return { ok: true as const, updatedAt: draft.updatedAt, choices: options.map(({ draft: _draft, ...choice }) => choice) };
  } catch {
    return { ok: false as const, error: "বিকল্প প্রশ্ন আনা যায়নি। খসড়ার অনুমতি ও সংযোগ যাচাই করুন।" };
  }
}
export async function applyEnglishExchange(key: string, groupId: string, candidateId: string, updatedAt: string) {
  try {
    z.string().regex(/^[a-f0-9]{64}$/).parse(candidateId);
    z.string().datetime().parse(updatedAt);
    // Re-read approved stock; never trust content/grade/tasks submitted by the client.
    const { draft, options } = await candidates(key, groupId);
    if (draft.updatedAt !== updatedAt) return { ok: false as const, error: "অন্য tab/session থেকে খসড়া বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।" };
    const choice = options.find(option => option.id === candidateId);
    if (!choice) return { ok: false as const, error: "এই বিকল্প এখন আর পাওয়া যাচ্ছে না। আবার বিকল্প দেখুন।" };
    const paper = englishLegacyPaper(choice.draft);
    const result = await saveEnglishPaper(key, choice.draft);
    if (!result.ok || !result.updatedAt) return { ok: false as const, error: result.error ?? "পরিবর্তন সেভ হয়নি।" };
    const saved = { ...choice.draft, updatedAt: result.updatedAt };
    return { ok: true as const, draft: saved, paper };
  } catch {
    return { ok: false as const, error: "পরিবর্তন নিশ্চিত হয়নি। খসড়া রিফ্রেশ করে যাচাই করুন।" };
  }
}
