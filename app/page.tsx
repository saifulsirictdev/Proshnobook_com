import { landingMetadata } from "@/lib/seo";
import { readyLibrary } from "@/lib/ready-paper-data";
import { libraryFilters } from "@/lib/ready-library-search";
import { readyPaperCatalog, readyGrade } from "@/lib/ready-paper-catalog";
import PdfLibraryHome from "@/components/home/pdf-library-home";
import { getShowAds } from "@/lib/ads";
import "@/components/ready-papers/ready.css";
import "@/components/home/pdf-library-home.css";

export const dynamic = "force-dynamic";
export const metadata = landingMetadata(
  "PDF থেকে প্রশ্নপত্র তৈরি ও প্রশ্নপত্র লাইব্রেরি | প্রশ্নবুক.কম",
  "বোর্ড ও স্কুলের PDF প্রশ্নপত্র খুঁজুন, পৃষ্ঠা বেছে নিজের প্রশ্নপত্র সাজান। অথবা ডাটাবেজ থেকে প্রশ্ন তৈরি করুন।",
  "/",
);
export default async function Home({ searchParams }: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const initial = libraryFilters((await searchParams) ?? {});
  if (initial.grade) initial.grade = readyGrade(initial.grade);
  const [records, showAds] = await Promise.all([
    readyLibrary().catch(() => null),
    getShowAds(),
  ]);
  // Pass public card metadata only; never serialize PDFs, answers or paid snapshots.
  const papers = records?.map((r) => ({ ...r, grade: readyGrade(r.grade) }))
    .filter((r) => readyPaperCatalog.some((c) => c.grade === r.grade))
    .map(({ id, title, kind, grade, subject, year, source, groupId, groupTitle, partIndex, pageStart, pageEnd }) => ({
      id, title, kind, grade, subject, year, source, groupId, groupTitle, partIndex, pageStart, pageEnd,
    })) ?? null;
  return <PdfLibraryHome papers={papers} catalog={readyPaperCatalog} initial={initial} showAds={showAds} />;
}
