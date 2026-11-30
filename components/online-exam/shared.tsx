"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Radio, ShieldCheck } from "lucide-react";
import type {
  guestExamRead,
  teacherExamDetail,
  teacherExamList,
  teacherCatalog,
} from "@/lib/online-exam-store";
export type GuestView = Awaited<ReturnType<typeof guestExamRead>>;
export type TeacherDetail = Awaited<ReturnType<typeof teacherExamDetail>>;
export type TeacherList = Awaited<ReturnType<typeof teacherExamList>>;
export type Catalog = Awaited<ReturnType<typeof teacherCatalog>>;
export const bn = (n: number) => n.toLocaleString("bn-BD");
export const statusName = (s: string) =>
  s === "DRAFT" ? "খসড়া" : s === "OPEN" ? "চলমান" : "সম্পন্ন";
export const timeText = (seconds: number) =>
  `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, "0")}:${String(Math.max(0, seconds) % 60).padStart(2, "0")}`;
export async function examAPI<T>(query: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/online-exams${query}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(
      "সার্ভারের উত্তর পাওয়া যায়নি। রিফ্রেশ করে অবস্থা যাচাই করুন।",
    );
  }
  if (!response.ok) throw new Error(result.error ?? "অনুরোধ সম্পন্ন হয়নি।");
  return result;
}
export function ExamHeading({
  back = "/",
  title,
  subtitle,
  children,
}: {
  back?: string;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="oe-heading">
      <div>
        <Link className="oe-back" href={back}>
          <ArrowLeft size={16} /> ফিরে যান
        </Link>
        <span className="oe-eyebrow">
          <Radio size={15} /> প্রশ্নবুক • অনলাইন পরীক্ষা
        </span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  );
}
export function JoinBox() {
  return (
    <form
      className="oe-join-box"
      onSubmit={(e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") ?? "")
          .toUpperCase()
          .replace(/\s/g, "");
        if (/^[A-HJ-NP-Z2-9]{8}$/.test(code)) location.assign(`/join/${code}`);
        else
          (
            e.currentTarget.elements.namedItem("code") as HTMLInputElement
          ).reportValidity();
      }}
    >
      <div>
        <strong>পরীক্ষার কোড পেয়েছেন?</strong>
        <p>শিক্ষার্থীদের জন্য আলাদা অ্যাকাউন্ট প্রয়োজন নেই।</p>
      </div>
      <label>
        <span className="sr-only">৮ অক্ষরের পরীক্ষার কোড</span>
        <input
          name="code"
          required
          pattern="[A-HJ-NP-Za-hj-np-z2-9]{8}"
          minLength={8}
          maxLength={8}
          placeholder="পরীক্ষার কোড"
          autoCapitalize="characters"
        />
      </label>
      <button className="oe-btn oe-primary">
        যোগ দিন <ArrowUpRight size={16} />
      </button>
    </form>
  );
}
export function ExamWelcome() {
  return (
    <main className="oe-root">
      <ExamHeading
        title="শেখার মূল্যায়ন, আরও সহজে"
        subtitle="অনুমোদিত প্রশ্নে পরীক্ষা তৈরি করুন। একটি লিংকেই পৌঁছে যান আপনার শিক্ষার্থীদের কাছে।"
      />
      <section className="oe-welcome">
        <div className="oe-welcome-copy">
          <span className="oe-pill">
            শিক্ষকের নিয়ন্ত্রণে • শিক্ষার্থীর সুবিধায়
          </span>
          <h2>
            আপনার ক্লাস।
            <br />
            আপনার অনলাইন পরীক্ষা।
          </h2>
          <p>
            প্রশ্ন বাছাই থেকে ফলাফলের রিপোর্ট—সব এক জায়গায়। সহজ, পরিচ্ছন্ন ও
            মোবাইল-বান্ধব।
          </p>
          <Link
            className="oe-btn oe-primary"
            href="/login?next=%2Fonline-exams"
          >
            শিক্ষক হিসেবে লগইন করুন <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="oe-feature-list">
          {[
            [
              "০১",
              "প্রশ্ন বাছুন",
              "শ্রেণি, বিষয় ও অধ্যায় অনুযায়ী অনুমোদিত MCQ।",
            ],
            ["০২", "লিংক শেয়ার করুন", "কোড বা QR দিয়ে শিক্ষার্থীরা যোগ দেবে।"],
            [
              "০৩",
              "ফলাফল দেখুন",
              "সার্ভার-নিয়ন্ত্রিত সময় ও স্বয়ংক্রিয় মূল্যায়ন।",
            ],
          ].map(([n, t, d]) => (
            <div key={n}>
              <b>{n}</b>
              <div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <JoinBox />
      <p className="oe-security">
        <ShieldCheck size={17} /> উত্তরসূচি পরীক্ষা বন্ধ হওয়ার আগে প্রকাশ করা হয়
        না।
      </p>
    </main>
  );
}

export function ExamDialog({
  titleId,
  onClose,
  disabled = false,
  children,
}: {
  titleId: string;
  onClose: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="oe-dialog"
      aria-labelledby={titleId}
      onCancel={(ev) => {
        ev.preventDefault();
        if (!disabled) onClose();
      }}
    >
      <section className="oe-modal oe-panel">{children}</section>
    </dialog>
  );
}
