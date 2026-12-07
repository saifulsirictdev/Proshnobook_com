import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { admin } from "@/lib/guard";
import PremadeModelImport from "./import-workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "প্রস্তুত মডেল JSON import · মডেল টেস্ট",
  robots: { index: false, follow: false },
};

export default async function PremadeModelImportPage() {
  await admin();
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/model-test/premade"
            className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-blue-600"
          >
            <ArrowLeft size={16} /> পুলে ফিরে যান
          </Link>
          <h1 className="text-xl font-bold text-slate-900">প্রস্তুত মডেল JSON import</h1>
        </div>
      </div>
      <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        Auto Model টেস্ট এর প্রশ্নগুলো JSON ফরম্যাটে তৈরি করে এখানে import করুন। সংরক্ষণের পর Auto Model চালালে এই পুল থেকে র্যান্ডম একটি মডেল editor-এ ঠিক রায় দেওয়া হবে। সব ক্লাস ও সব বিষয়ের জন্য কাজ করবে।
      </p>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <PremadeModelImport />
      </div>
    </main>
  );
}
