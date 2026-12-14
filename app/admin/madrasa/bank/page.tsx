import Link from "next/link";
import { admin } from "@/lib/guard";
import { db } from "@/lib/db";
import { loadBank } from "@/lib/admin-question-bank";
import { bankFiltersSchema } from "@/lib/admin-question-bank-schema";
import { isMadrasaCategory } from "@/lib/madrasa-data";
import QuestionBankWorkspace from "./workspace";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "মাদরাসা প্রশ্নব্যাংক · Admin",
  robots: { index: false, follow: false },
};
export default async function MadrasaBankPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await admin();
  const parsed = bankFiltersSchema.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : bankFiltersSchema.parse({});
  const [initial, allScopes] = await Promise.all([
    loadBank(filters),
    db.question.findMany({
      distinct: ["category", "subject", "topic"],
      select: { category: true, subject: true, topic: true },
      take: 5000,
      orderBy: [{ category: "asc" }, { subject: "asc" }, { topic: "asc" }],
    }),
  ]);
  // Madrasa-only: keep only Madrasa categories in scope options.
  const scopes = allScopes.filter((s) => isMadrasaCategory(s.category));
  return (
    <main className="mx-auto max-w-screen-2xl space-y-6 p-3 md:p-6">
      <nav className="flex flex-wrap gap-3 text-sm text-slate-500">
        <Link href="/admin" className="hover:text-blue-700">
          Admin dashboard
        </Link>
        <span>/</span>
        <span>মাদরাসা প্রশ্নব্যাংক</span>
      </nav>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        এটি মাদরাসা (আরবি) প্রশ্নব্যাংকের আলাদা অঞ্চল। এখানে শুধু মাদরাসার
        শ্রেণি দেখা যাবে — NCTB সিস্টেমের প্রশ্ন আলাদা "প্রশ্নব্যাংক স্টুডিও" এ
        আছে।
      </div>
      <QuestionBankWorkspace
        initial={initial}
        initialFilters={filters}
        scopes={scopes}
        draftOwner={actor.id}
        madrasaOnly
      />
    </main>
  );
}
