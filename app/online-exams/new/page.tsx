import { auth } from "@/auth";
import { redirect } from "next/navigation";
import TeacherExams from "@/components/online-exam/teacher";
export const dynamic = "force-dynamic";
export default async function Page() {
  const u = (await auth())?.user;
  if (!u?.id || !["TEACHER", "ADMIN"].includes(u.role ?? ""))
    redirect("/online-exams");
  return <TeacherExams create />;
}
