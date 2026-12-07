import Link from "next/link";
import { admin } from "@/lib/guard";
import { db } from "@/lib/db";
import PremadeModelManager from "./manager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "প্রস্তুত মডেল পুল · মডেল টেস্ট",
  robots: { index: false, follow: false },
};

export default async function PremadeModelPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; subject?: string; variant?: string }>;
}) {
  await admin();
  const p = await searchParams;
  const scope = {
    category: p.category ?? "",
    subject: p.subject ?? "",
    variant: p.variant ?? "",
  };

  const rows = await db.premadeModel.findMany({
    where: {
      ...(scope.category ? { category: scope.category } : {}),
      ...(scope.subject ? { subject: scope.subject } : {}),
      ...(scope.variant ? { variant: scope.variant } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      category: true,
      subject: true,
      variant: true,
      title: true,
      minutes: true,
      totalMarks: true,
      source: true,
      createdAt: true,
    },
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">প্রস্তুত মডেল পুল</h1>
          <p className="mt-1 text-sm text-slate-600">
            Admin থেকে JSON দিয়ে তৈরি মডেল টেস্ট। Auto Model চালালে এখান থেকে র্যান্ডম একটি বেছে editor-এ ঠিক রায় দেওয়া হবে।
          </p>
        </div>
        <Link
          href="/admin/model-test/premade-import"
          className="inline-flex items-center gap-2 rounded-xl bg-royal px-4 py-2.5 font-semibold text-white hover:opacity-90"
        >
          + JSON import
        </Link>
      </div>

      <PremadeModelManager initial={rows} />
    </main>
  );
}
