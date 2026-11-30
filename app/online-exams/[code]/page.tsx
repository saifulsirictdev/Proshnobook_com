import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { codeSchema } from "@/lib/online-exam";
import TeacherExams from "@/components/online-exam/teacher";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!codeSchema.safeParse(code).success) notFound();
  const u = (await auth())?.user;
  if (!u?.id || !["TEACHER", "ADMIN"].includes(u.role ?? ""))
    redirect("/online-exams");
  return <TeacherExams code={code} />;
}
