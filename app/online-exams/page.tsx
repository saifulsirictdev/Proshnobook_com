import { auth } from "@/auth";
import TeacherExams from "@/components/online-exam/teacher";
import { ExamWelcome } from "@/components/online-exam/shared";
export const dynamic = "force-dynamic";
export default async function Page() {
  const u = (await auth())?.user;
  return u?.id && ["TEACHER", "ADMIN"].includes(u.role ?? "") ? (
    <TeacherExams />
  ) : (
    <ExamWelcome />
  );
}
