import { admin } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Template JSON for a premade model — download and fill in. */
export async function GET() {
  try {
    await admin();
  } catch {
    return Response.json({ error: "শুধু Admin template পাবেন।" }, { status: 403 });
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

  return new Response(JSON.stringify(template, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
