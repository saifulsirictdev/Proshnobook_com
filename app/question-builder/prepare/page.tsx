import { redirect } from "next/navigation";
import { englishSubjectRoute } from "@/lib/english/selection";
import { isArabic1st68SectionSubject } from "@/lib/madrasa-arabic-model";
import PaperPreparation from "@/components/paper-preparation";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export default async function PreparePage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    subject?: string;
    topic?: string | string[];
    append?: string;
    questionType?: string;
  }>;
}) {
  const p = await searchParams;
  const englishRoute = englishSubjectRoute(
    typeof p.category === "string" ? p.category : "",
    typeof p.subject === "string" ? p.subject : "",
  );
  if (englishRoute && p.append !== "1") redirect(englishRoute);
  // দাখিল ৬–৮ আরবি ১ম section items: plain DB selection like English items.
  // Never run AI preparation (or its daily batch quota) for this subject.
  if (
    isArabic1st68SectionSubject(
      typeof p.category === "string" ? p.category : "",
      typeof p.subject === "string" ? p.subject : "",
    )
  ) {
    const q = new URLSearchParams();
    if (typeof p.category === "string") q.set("category", p.category);
    if (typeof p.subject === "string") q.set("subject", p.subject);
    q.set(
      "questionType",
      typeof p.questionType === "string" ? p.questionType : "ALL",
    );
    const topics = Array.isArray(p.topic)
      ? p.topic
      : typeof p.topic === "string"
        ? [p.topic]
        : [];
    topics.forEach((topic) => q.append("topic", topic));
    if (p.append === "1") q.set("append", "1");
    redirect(`/question-builder/create?${q.toString()}`);
  }
  return (
    <PaperPreparation
      category={typeof p.category === "string" ? p.category : ""}
      subject={typeof p.subject === "string" ? p.subject : ""}
      topics={
        Array.isArray(p.topic)
          ? p.topic
          : typeof p.topic === "string"
            ? [p.topic]
            : []
      }
      questionType={p.category === "Job" ? "MCQ" : typeof p.questionType === "string" ? p.questionType : "ALL"}
      append={p.append === "1"}
    />
  );
}
