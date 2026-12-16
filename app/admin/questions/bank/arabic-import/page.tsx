import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { admin } from "@/lib/guard";
import ArabicSectionImportWorkspace from "./workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "আরবি ১ম ও ২য় পত্র section JSON import · প্রশ্নব্যাংক",
  robots: { index: false, follow: false },
};

export default async function ArabicSectionImportPage() {
  await admin();
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Link
          href="/admin/questions/bank"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft size={16} /> প্রশ্নব্যাংকে ফিরে যান
        </Link>
        <h1 className="text-xl font-bold text-slate-900">
          আরবি section প্রশ্ন import (দাখিল ৬ষ্ঠ/৭ম/৮ম ১ম ও ২য় পত্র · দাখিল ৯ম-১০ম ১ম পত্র)
        </h1>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <ArabicSectionImportWorkspace />
      </div>
    </main>
  );
}
