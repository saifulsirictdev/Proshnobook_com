import { admin } from "@/lib/guard";
import {
  isMadrasaArabicPaper,
  MADRASA_ARABIC_PAPERS,
} from "@/lib/madrasa-arabic-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonTemplate(template: unknown) {
  return new Response(JSON.stringify(template, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Template JSON for a premade model — download and fill in.
 * Default: SSC গণিত লিখিত example.
 * ?kind=arabic-mcq / arabic-written with optional category+subject params
 * (must be a madrasa Arabic 1st/2nd paper) for Arabic ready models.
 * Examples are placeholder text only and are never auto-imported.
 */
export async function GET(req: Request) {
  try {
    await admin();
  } catch {
    return Response.json({ error: "শুধু Admin template পাবেন।" }, { status: 403 });
  }

  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  if (kind === "arabic-mcq" || kind === "arabic-written") {
    const fallback = MADRASA_ARABIC_PAPERS[MADRASA_ARABIC_PAPERS.length - 2];
    const category = url.searchParams.get("category") ?? fallback.category;
    const subject = url.searchParams.get("subject") ?? fallback.subject;
    if (!isMadrasaArabicPaper(category, subject))
      return Response.json(
        { error: "শ্রেণি–বিষয় মাদরাসা আরবি ১ম/২য় পত্রের তালিকায় নেই।" },
        { status: 400 },
      );
    if (kind === "arabic-mcq") {
      return jsonTemplate({
        category,
        subject,
        variant: "MCQ",
        title: "আরবি MCQ মডেল টেস্ট — উদাহরণ (নিজের প্রশ্ন বসান)",
        minutes: 25,
        totalMarks: 25,
        items: [
          {
            id: "ar-mcq-1",
            type: "MCQ",
            text: "مَا مَعْنَى كَلِمَةِ «الْعِلْم»؟ (উদাহরণ প্রশ্ন — বদলে নিজের প্রশ্ন লিখুন)",
            options: { A: "জ্ঞান", B: "ধন", C: "শক্তি", D: "সময়" },
            correct: "A",
            explanation: "العلم অর্থ জ্ঞান।",
          },
          {
            id: "ar-mcq-2",
            type: "MCQ",
            text: "উদাহরণ MCQ ২ — নিজের প্রশ্ন, চারটি option ও সঠিক উত্তর বসান।",
            options: { A: "option ক", B: "option খ", C: "option গ", D: "option ঘ" },
            correct: "B",
            explanation: "ব্যাখ্যা লিখুন।",
          },
        ],
      });
    }
    return jsonTemplate({
      category,
      subject,
      variant: "CQ",
      title: "আরবি লিখিত মডেল টেস্ট — উদাহরণ (নিজের প্রশ্ন বসান)",
      minutes: 150,
      totalMarks: 50,
      items: [
        {
          id: "ar-sq-1",
          type: "SHORT",
          text: "সংক্ষিপ্ত প্রশ্নের উদাহরণ — নিজের প্রশ্ন বসান।",
          marks: 2,
          explanation: "সম্পূর্ণ উত্তর লিখুন।",
        },
        {
          id: "ar-cq-1",
          type: "CQ",
          text: "সৃজনশীল প্রশ্নের উদাহরণ — নিজের প্রশ্ন বসান।",
          stimulus: "উদ্দীপক (আরবি নস) এখানে লিখুন।",
          subQuestions: {
            k: "ক অংশের প্রশ্ন",
            kh: "খ অংশের প্রশ্ন",
            g: "গ অংশের প্রশ্ন",
            gh: "ঘ অংশের প্রশ্ন",
          },
          marks: 10,
          partMarks: { k: 1, kh: 2, g: 3, gh: 4 },
          explanation: "সম্পূর্ণ ব্যাখ্যা লিখুন।",
        },
      ],
    });
  }

  const template = {
    category: "SSC",
    subject: "গণিত",
    variant: "CQ",
    title: "SSC গণিত — লিখিত মডেল টেস্ট",
    minutes: 150,
    totalMarks: 70,
    items: [
      {
        id: "pm-item-1",
        text: "সংক্ষিপ্ত প্রশ্নের উদাহরণ।",
        type: "SHORT",
        explanation: "ব্যাখ্যা।",
      },
      {
        id: "pm-item-2",
        text: "সৃজনশীল প্রশ্নের উদাহরণ।",
        type: "CQ",
        stimulus: "স্টিমুলাস (যদি থাকে)।",
        subQuestions: {
          k: "ক-ংশ",
          kh: "খ-ংশ",
          g: "গ-ংশ",
          gh: "ঘ-ংশ",
        },
        marks: 10,
        partMarks: { k: 2, kh: 4, g: 4 },
        explanation: "সম্পূর্ণ ব্যাখ্যা।",
      },
    ],
    settings: {
      version: 2,
      autoModel: "ssc-math-written-v1",
      defaultHeader: { enabled: true, overrides: {} },
      header: {},
      show: {},
      info: {
        cls: "SSC",
        subject: "গণিত",
        exam: "মডেল টেস্ট — অনুশীলন",
        minutes: "150",
        marks: "70",
        instr: "নির্দেশনা।",
        section: "সৃজনশীল ও সংক্ষিপ্ত প্রশ্ন",
      },
      cfg: {
        expectedMCQ: 0,
        expectedCQ: 5,
        expectedSHORT: 10,
        mcqAnswer: 0,
        cqAnswer: 5,
        shortAnswer: 10,
        cols: 3,
        cqColumns: 2,
        optCols: 2,
        fontSize: 14,
      },
      excludedIds: [],
      edits: {},
      attachments: {},
      seed: 0,
      setName: "ক",
    },
  };

  return jsonTemplate(template);
}
