import { PublicPhotoEditor } from "@/components/social-profile-controls";
import "@/components/question-feed.css";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/wallet";
import AccountBalanceCard from "@/components/account-balance-card";
import { workspaceSummary } from "@/lib/workspace-summary";
import TeacherOnboarding from "@/components/teacher-onboarding";
import TeacherWorkspace, {
  WorkspaceCards,
} from "@/components/teacher-workspace";
import {
  Plus,
  ShoppingBag,
  ArrowUpRight,
  Database,
  FileText,
  Monitor,
  CheckCircle2,
} from "lucide-react";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "আমার ড্যাশবোর্ড",
  robots: { index: false },
};
function greeting() {
  const h =
    Number(
      new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        hour12: false,
        timeZone: "Asia/Dhaka",
      }).format(new Date()),
    ) % 24;
  return h >= 5 && h < 12
    ? "সুপ্রভাত"
    : h < 17 && h >= 12
      ? "শুভ দুপুর"
      : h < 20 && h >= 17
        ? "শুভ সন্ধ্যা"
        : "শুভ রাত্রি";
}
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; skip?: string }>;
}) {
  const s = await auth();
  if (!s?.user?.id) redirect("/login?next=/dashboard");
  const user = await db.user.findUnique({ where: { id: s.user.id } });
  if (!user) redirect("/login?next=/dashboard");
  if (user.role === "STUDENT") redirect("/model-test");
  const accountIdentity = await db.setting.findUnique({
    where: { key: "account-type:v1:" + user.id },
  });
  const sp = await searchParams;
  const profile = await db.teacherProfile
    .findUnique({ where: { userId: user.id } })
    .catch(() => null);
  if (sp.edit === "1" && (user.role === "TEACHER" || user.role === "ADMIN"))
    return (
      <TeacherOnboarding
        canSkip={!profile}
        defaults={{
          institution: profile?.institution ?? "",
          division: profile?.division ?? "",
          district: profile?.district ?? "",
          upazila: profile?.upazila ?? "",
          phone: profile?.phone ?? "",
          address: profile?.address ?? "",
        }}
      />
    );
  const data = await workspaceSummary(user.id),
    w = data.wallet;
  const balance = w
    ? w.admin
      ? "চার্জমুক্ত"
      : formatMoney(w.balance)
    : "লোড হয়নি";
  const packageLabel =
    data.packagePurchase === undefined
      ? "যাচাই হয়নি"
      : (data.packagePurchase?.package.title ?? "সক্রিয় প্যাকেজ নেই");
  return (
    <TeacherWorkspace
      name={user.name || "আপনি"}
      email={user.email || ""}
      balance={balance}
      admin={!!w?.admin}
    >
      <main className="tw-main tw-dashboard">
        {user.role === "ADMIN" && <PublicPhotoEditor tid="proshnobook" />}
        <section className="tw-hero tw-account-hero">
          <div className="tw-account-heading">
            <span className="tw-eyebrow">
              {accountIdentity?.value === "CONTRIBUTOR"
                ? "Contributor · আপনার প্রশ্ন তৈরির কর্মক্ষেত্র"
                : "আপনার প্রশ্ন তৈরির কর্মক্ষেত্র"}
            </span>
            <p>{greeting()},</p>
            <h1>{user.name || "স্বাগতম"}</h1>
            {user.role === "ADMIN" && (
              <Link className="tw-official-link" href="/teachers/proshnobook">
                অফিসিয়াল পাবলিক প্রোফাইল →
              </Link>
            )}
            <p>
              {profile?.institution ||
                "শিক্ষাদান ও প্রস্তুতি—সবকিছু এক জায়গায়।"}
            </p>
            <div className="tw-actions">
              <Link href="/question-builder" className="tw-primary">
                <Plus size={20} />
                প্রশ্ন তৈরি করুন
              </Link>
              <Link
                href="/packages"
                className="tw-secondary"
                title="প্রশ্ন তৈরির প্যাকেজ"
              >
                <ShoppingBag size={19} />
                প্যাকেজ দেখুন
              </Link>
            </div>
          </div>
          <AccountBalanceCard
            balance={balance}
            admin={user.role === "ADMIN"}
            available={!!w}
          />
          <div className="tw-stats">
            <div className="tw-stat">
              <small>সংরক্ষিত প্রশ্নপত্র</small>
              <strong>
                {data.saved === null ? "—" : data.saved.toLocaleString("bn-BD")}
              </strong>
              <span>
                English draft{" "}
                {data.english === null
                  ? "—"
                  : data.english.toLocaleString("bn-BD")}
                টি আলাদা
              </span>
            </div>
            <div className="tw-stat">
              <small>আমার সাবস্ক্রিপশন</small>
              <strong style={{ fontSize: "1.15rem" }}>{packageLabel}</strong>
              <span>
                {data.packagePurchase
                  ? `মেয়াদ: ${data.packagePurchase.expiresAt?.toLocaleDateString("bn-BD", { timeZone: "Asia/Dhaka" })}`
                  : "Balance দিয়েও প্রশ্ন কেনা যায়"}
              </span>
            </div>
            <div className="tw-stat">
              <small>প্রশ্নের ব্যবহারাধিকার</small>
              <strong>
                {data.purchased === null
                  ? "—"
                  : data.purchased.toLocaleString("bn-BD")}
              </strong>
              <span>আগের কেনা একই প্রশ্নে পুনরায় চার্জ নেই</span>
            </div>
          </div>
        </section>
        {!w && (
          <p role="alert" className="tw-warning">
            Balance লোড করা যায়নি। রিফ্রেশ করে আবার চেষ্টা করুন; শূন্য balance
            ধরে নেওয়া হয়নি।
          </p>
        )}
        <div className="tw-section-title">
          <h2>কী করতে চান?</h2>
          <Link href="/">
            হোম <ArrowUpRight size={15} style={{ display: "inline" }} />
          </Link>
        </div>
        <section
          className="tw-creation-options"
          aria-label="প্রশ্নপত্র তৈরির দুটি মাধ্যম"
        >
          <Link
            className="tw-create-card tw-create-database"
            href="/question-builder"
          >
            <span className="tw-create-top">
              <span className="tw-create-icon">
                <Database size={26} />
              </span>
              <span className="tw-create-tag">প্রশ্ন ব্যাংক</span>
            </span>
            <div>
              <h3>ডাটাবেজ থেকে প্রশ্নপত্র তৈরি করুন</h3>
              <p>বিষয় ও অধ্যায় অনুযায়ী প্রশ্ন বেছে সাজান।</p>
            </div>
            <span className="tw-create-cta">
              প্রশ্ন বাছাই করুন <ArrowUpRight size={18} />
            </span>
          </Link>
          <Link className="tw-create-card tw-create-pdf" href="/ready-papers">
            <span className="tw-create-top">
              <span className="tw-create-icon">
                <FileText size={26} />
              </span>
              <span className="tw-create-tag">PDF স্টুডিও</span>
            </span>
            <div>
              <h3>পিডিএফ থেকে প্রশ্নপত্র তৈরি করুন</h3>
              <p>বোর্ড ও স্কুলের PDF থেকে প্রশ্ন বেছে সাজান।</p>
            </div>
            <span className="tw-create-cta">
              PDF বাছাই করুন <ArrowUpRight size={18} />
            </span>
          </Link>
        </section>
        <Link href="/online-exams" className="tw-exam-card" aria-labelledby="dashboard-exam-title">
          <span className="tw-exam-icon" aria-hidden="true"><Monitor size={32} /></span>
          <div className="tw-exam-content">
            <span className="tw-exam-eyebrow">আপনার অনলাইন এক্সাম রুম</span>
            <h3 id="dashboard-exam-title">অনলাইনে ছাত্রছাত্রীদের পরীক্ষা নিন</h3>
            <p>MCQ পরীক্ষা তৈরি করুন, লিংক বা কোড শেয়ার করুন, ফলাফল দেখুন।</p>
            <span className="tw-exam-benefits">
              <span><CheckCircle2 size={15} /> লিংক / কোডে অংশগ্রহণ</span>
              <span><CheckCircle2 size={15} /> ফলাফল এক জায়গায়</span>
            </span>
          </div>
          <span className="tw-exam-cta">পরীক্ষা তৈরি করুন <ArrowUpRight size={19} /></span>
        </Link>
        <WorkspaceCards />
        <section className="tw-panel">
          <h2>আপনার অ্যাকাউন্ট, এক নজরে</h2>
          <p>
            আগে কেনা প্রশ্ন:{" "}
            <strong>
              {data.purchased === null
                ? "লোড হয়নি"
                : data.purchased.toLocaleString("bn-BD")}
            </strong>{" "}
            · একই প্রশ্নে পুনরায় চার্জ নেই।
          </p>
          <p className="tw-muted">
            MCQ ২০ পয়সা · সংক্ষিপ্ত ৩০ পয়সা · সৃজনশীল ৫০ পয়সা। সক্রিয় প্যাকেজে
            অন্তর্ভুক্ত প্রশ্নে balance কাটে না। প্রথম লগইনের ৳২০ ক্রেডিট প্রশ্ন
            তৈরিতে ব্যবহার করা যায়।
          </p>
          <Link className="tw-link qm-action-link" href="/wallet">
            ওয়ালেট ও লেনদেন দেখুন →
          </Link>
          {" · "}
          <Link className="tw-link qm-action-link" href="/dashboard/library">
            আগের সংগ্রহ করা কপি
          </Link>
          {(user.role === "TEACHER" || user.role === "ADMIN") && (
            <>
              {" "}
              ·{" "}
              <Link className="tw-link qm-action-link" href="/dashboard?edit=1">
                প্রতিষ্ঠানের তথ্য সম্পাদনা
              </Link>
            </>
          )}
          {user.role === "ADMIN" && (
            <>
              {" "}
              ·{" "}
              <Link className="tw-link qm-action-link" href="/admin">
                অ্যাডমিন প্যানেল
              </Link>
            </>
          )}
        </section>
      </main>
    </TeacherWorkspace>
  );
}
