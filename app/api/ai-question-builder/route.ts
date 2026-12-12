import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { callDeepSeekJson } from "@/lib/deepseek";
import { z } from "zod";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const schema = z.object({ instruction: z.string().trim().min(8).max(4000) });
type Generated = { type?: string; question?: string; text?: string; stimulus?: string; options?: unknown; correctAnswer?: number; answer?: string; explanation?: string; subQuestions?: Record<string, string> };

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "প্রশ্ন তৈরি করতে শিক্ষক/ব্যবহারকারী হিসেবে লগইন করুন।" }, { status: 401 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "নির্দেশনাটি সঠিকভাবে লিখুন।" }, { status: 400 });

  try {
    const key = `ai-question-builder:${session.user.id}:${new Date().toISOString().slice(0, 13)}`;
    // Rate-limit is best-effort: a database hiccup must never block question
    // generation. Attach a catch so a late rejection cannot become an
    // unhandled rejection, and race the upsert against a short timeout.
    const upsertPromise = db.apiUsage
      .upsert({ where: { key }, create: { key }, update: { count: { increment: 1 } } })
      .catch(() => ({ count: 0 }) as { count: number });
    const usage = await Promise.race([
      upsertPromise,
      new Promise<{ count: number }>((resolve) =>
        setTimeout(() => resolve({ count: 0 }), 3000),
      ),
    ]);
    if (usage.count > 10) return NextResponse.json({ error: "প্রতি ঘণ্টায় সর্বোচ্চ ১০ বার প্রশ্ন তৈরির সুবিধা ব্যবহার করা যাবে। পরে আবার চেষ্টা করুন।" }, { status: 429 });

    const result = await callDeepSeekJson(
      `তুমি বাংলাদেশের NCTB পাঠ্যক্রম সম্পর্কে সচেতন একজন অভিজ্ঞ বাংলা শিক্ষক ও প্রশ্নপ্রণেতা। ব্যবহারকারীর নির্দেশনা অনুসারে পরীক্ষায় ব্যবহারযোগ্য প্রশ্ন তৈরি করো। নির্দেশনা: ${parsed.data.instruction}

শুধু JSON দাও, এই কাঠামোতে: {"questions":[{"type":"MCQ","question":"প্রশ্ন","options":["বিকল্প ক","বিকল্প খ","বিকল্প গ","বিকল্প ঘ"],"correctAnswer":0,"explanation":"ব্যাখ্যা"},{"type":"SHORT","question":"সংক্ষিপ্ত প্রশ্ন","answer":"নমুনা উত্তর"},{"type":"CQ","stimulus":"উদ্দীপক","subQuestions":{"k":"জ্ঞানমূলক প্রশ্ন","kh":"অনুধাবনমূলক প্রশ্ন","g":"প্রয়োগমূলক প্রশ্ন","gh":"উচ্চতর দক্ষতামূলক প্রশ্ন"}}]}. MCQ-তে ঠিক ৪টি বিকল্প দেবে। ব্যবহারকারী যতটি প্রশ্ন চান ঠিক ততটি তৈরি করবে; নির্দেশনায় সংখ্যা না থাকলে ১০টি। প্রতিটি প্রশ্ন বাংলায়, স্পষ্ট ও পুনরাবৃত্তিহীন হবে। অজানা তথ্য উদ্ভাবন করবে না।`,
      0.65,
      6000,
    );
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    const payload = result.data as { questions?: Generated[] };
    if (!Array.isArray(payload?.questions) || payload.questions.length === 0 || payload.questions.length > 50) {
      return NextResponse.json({ error: "ব্যবহারযোগ্য প্রশ্ন পাওয়া যায়নি। নির্দেশনা বদলে আবার চেষ্টা করুন।" }, { status: 502 });
    }

    const items = payload.questions.map((q, index) => {
      const type = String(q.type || "SHORT").toUpperCase();
      const text = String(q.question || q.text || (type === "CQ" ? q.stimulus || "" : "")).trim();
      const item: Record<string, unknown> = {
        id: `ai-${Date.now()}-${index}`,
        text: text || (type === "CQ" ? "সৃজনশীল প্রশ্ন" : ""),
        type: ["MCQ", "CQ", "SHORT"].includes(type) ? type : "SHORT",
        source: "AI generated draft",
      };
      if (type === "MCQ") {
        const options = Array.isArray(q.options) ? q.options : Object.values((q.options || {}) as Record<string, unknown>);
        if (options.length >= 2) {
          item.options = Object.fromEntries(options.slice(0, 4).map((value, i) => [["ক", "খ", "গ", "ঘ"][i], String(value)]));
          const correctIndex = Number.isInteger(q.correctAnswer) ? Number(q.correctAnswer) : -1;
          if (correctIndex >= 0 && correctIndex < options.length) item.correct = ["ক", "খ", "গ", "ঘ"][correctIndex];
        }
        if (q.explanation) item.explanation = String(q.explanation);
      }
      if (type === "CQ") {
        if (q.stimulus) item.stimulus = String(q.stimulus);
        if (q.subQuestions && typeof q.subQuestions === "object") {
          item.subQuestions = {
            k: String(q.subQuestions.k || ""),
            kh: String(q.subQuestions.kh || ""),
            g: String(q.subQuestions.g || ""),
            gh: String(q.subQuestions.gh || ""),
          };
        }
      }
      if (type === "SHORT" && q.answer) item.explanation = String(q.answer);
      return item;
    }).filter((item) => String(item.text || "").trim().length > 0);

    if (!items.length) return NextResponse.json({ error: "প্রশ্নের লেখা পাওয়া যায়নি। আবার চেষ্টা করুন।" }, { status: 502 });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("AI question builder error", error);
    return NextResponse.json({ error: "প্রশ্ন তৈরি করতে সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
