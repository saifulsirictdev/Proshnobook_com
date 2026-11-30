import { notFound } from "next/navigation";
import { codeSchema } from "@/lib/online-exam";
import StudentExam from "@/components/online-exam/student";
export default async function Page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!codeSchema.safeParse(code).success) notFound();
  return <StudentExam code={code} />;
}
