"use client";

import { useEffect, useState } from "react";
import QbBuilder from "@/components/qb-builder";
import type { PaperItem } from "@/lib/paper-builder";

export default function VoiceQuestionBuildPage() {
  const [items, setItems] = useState<PaperItem[] | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("qb:ai-generated-items");
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length) setItems(parsed as PaperItem[]);
    } catch {
      setItems([]);
    }
  }, []);

  if (items === null) return <p className="py-16 text-center">আপনার প্রশ্নপত্র প্রস্তুত হচ্ছে…</p>;
  if (!items.length) return <main className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">প্রশ্ন পাওয়া যায়নি</h1><p className="my-3 text-sm text-slate-600">আবার প্রশ্ন তৈরি করে Editor-এ পাঠান।</p><a className="text-emerald-700 underline" href="/question-builder/voice">প্রশ্ন তৈরি করতে ফিরুন</a></main>;

  return <main className="mx-auto max-w-[1440px] px-4 py-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><a href="/question-builder/voice" className="text-sm font-semibold text-emerald-700">← প্রশ্নের Preview-তে ফিরুন</a><span className="text-sm text-slate-500">AI থেকে তৈরি {items.length}টি প্রশ্ন</span></div><QbBuilder initialItems={items} skipSelectionLoad /></main>;
}
