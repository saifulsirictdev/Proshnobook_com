import Link from "next/link";
import { admin } from "@/lib/guard";
import { db } from "@/lib/db";
import { isMadrasaCategory } from "@/lib/madrasa-data";
import BankImportWorkspace from "./workspace";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "মাদরাসা প্রশ্ন import · Admin",
  robots: { index: false, follow: false },
};
export default async function MadrasaImportPage() {
  await admin();
  const allScopes = await db.question.findMany({
    distinct: ["category", "subject", "topic"],
    select: { category: true, subject: true, topic: true },
    take: 5000,
    orderBy: [{ category: "asc" }, { subject: "asc" }, { topic: "asc" }],
  });
  // Madrasa-only scope options.
  const scopes = allScopes.filter((s) => isMadrasaCategory(s.category));
  return (
    <main className="mx-auto max-w-7xl p-3 md:p-6">
      <nav className="mb-4 flex flex-wrap gap-3 text-sm text-slate-500">
        <Link href="/admin" className="hover:text-blue-700">
          Admin dashboard
        </Link>
        <span>/</span>
        <Link href="/admin/madrasa/bank" className="hover:text-blue-700">
          মাদরাসা প্রশ্নব্যাংক
        </Link>
        <span>/</span>
        <span>Import</span>
      </nav>
      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        মাদরাসা (আরবি) প্রশ্ন import — শুধু মাদরাসার শ্রেণি বাছতে পারবেন।
      </div>
      <BankImportWorkspace scopes={scopes} madrasaOnly />
    </main>
  );
}
