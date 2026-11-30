import { loadEnglishPaper } from "@/app/actions/english-paper";
import EnglishLegacyBuilder from "@/components/english-legacy-builder";
import { englishLegacyPaper } from "@/lib/english/legacy-builder";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function EnglishEditPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { key } = await searchParams;
  if (!key || key.length > 250) notFound();
  const draft = await loadEnglishPaper(key);
  if (!draft) notFound();
  return <EnglishLegacyBuilder draftKey={key} initial={draft} paper={englishLegacyPaper(draft)} />;
}
