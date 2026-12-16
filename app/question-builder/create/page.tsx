import { questionTypeWhere } from "@/lib/question-types";
import {
  normalizeQuestionType,
  questionTypeOptionsFor,
  selectedQuestionTypes,
  WRITTEN_QUESTION_TYPE,
} from "@/lib/question-type-options";
import { auth } from "@/auth";
import { visibleQuestions } from "@/lib/paper-generation";
import ChapterSelector from "@/components/chapter-selector";
import "@/components/chapter-selector.css";
import { normalizeTopics, appendFilterParams } from "@/lib/chapter-filter";
import { madrasaCategoryKey } from "@/lib/madrasa-data";
import {
  arabicSectionSubjectConfig,
  isMadrasaArabicPaper,
} from "@/lib/madrasa-arabic-model";
import { paperClassLabel } from "@/lib/default-paper-header";
import Link from "next/link";
import { db } from "@/lib/db";
import QbPicker from "@/components/qb-picker";
import {
  isChemistrySubject,
  cleanChemistryText,
  cleanChemistryOptionsValue,
  cleanChemistrySubQuestions,
  chemistryScenarioSignature,
  interleaveByChemistryScenario,
} from "@/lib/chemistry-text-clean";

export const dynamic = "force-dynamic";
export const metadata = { title: "প্রশ্ন নির্বাচন" };

type SP = {
  append?: string;
  questionType?: string;
  category?: string;
  subject?: string;
  topic?: string | string[];
  q?: string;
  page?: string;
};
const PER_PAGE = 50;

// 🎯 ক্লাসের সব সম্ভাব্য নাম একসঙ্গে মেলানো (যেমন "8" আর "Class 8" দুটোই)
// ডাটাবেসের কিছু বদলায় না, শুধু খোঁজার সময় কাজ করে
function categoryAliases(key: string): string[] {
  if (!key) return [];
  const set = new Set<string>([key]);

  if (/^[1-9]$|^1[0-2]$/.test(key)) {
    set.add(`Class ${key}`);
  }

  const m = key.match(/^Class\s*(\d+)$/i);
  if (m) {
    set.add(m[1]);
    set.add(`Class ${m[1]}`);
  }

  if (key === "SSC") {
    ["Class 9", "Class 10", "Class 9-10", "9", "10"].forEach((v) => set.add(v));
  }
  if (key === "HSC") {
    ["Class 11-12", "Class 11", "Class 12", "11", "12"].forEach((v) =>
      set.add(v),
    );
  }
  if (key === "Class 9" || key === "Class 10" || key === "Class 9-10") {
    set.add("SSC");
  }
  if (key === "Class 11-12" || key === "Class 11" || key === "Class 12") {
    set.add("HSC");
  }
  const madrasaKey = madrasaCategoryKey(key);
  if (madrasaKey) set.add(madrasaKey);
  // Legacy grouped Madrasah stock is class-8 stock (read-only alias).
  if (key === "Madrasa class_8" || key === "Madrasa class_6_8")
    set.add("Madrasa class_6_8");

  return Array.from(set);
}

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const sp = await searchParams;
  const user = (await auth())?.user;
  const category = sp.category ?? "";
  const subject = sp.subject ?? "";
  const selectedTopics = normalizeTopics(sp.topic);
  // Arabic 1st/2nd paper: written only — no প্রশ্নের ধরন selector, no
  // MCQ items, whatever the URL says.
  const arabicPaper = isMadrasaArabicPaper(category, subject);
  const questionType = arabicPaper
    ? WRITTEN_QUESTION_TYPE
    : normalizeQuestionType(sp.questionType);
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);

  const cats = categoryAliases(category);
  // দাখিল ৬ষ্ঠ/৭ম/৮ম আরবি ১ম/২য়: only the paper-section items are listed for
  // selection (like English question items). Older rows under removed
  // generic topics stay in the DB but are not shown/selectable here.
  const arabicSectionConfig = arabicSectionSubjectConfig(category, subject);
  const arabicSections = !!arabicSectionConfig;
  const sectionTopics = arabicSectionConfig
    ? arabicSectionConfig.sections.map((s) => s.topic)
    : [];
  const effectiveTopics = arabicSections
    ? selectedTopics.filter((topic) =>
        sectionTopics.includes(topic as (typeof sectionTopics)[number]),
      )
    : selectedTopics;

  const where = {
    AND: [questionTypeWhere(questionType)],
    ...visibleQuestions(user?.id),
    ...(category ? { category: { in: cats } } : {}),
    ...(subject ? { subject } : {}),
    ...(arabicSections
      ? { topic: { in: effectiveTopics.length ? effectiveTopics : sectionTopics } }
      : selectedTopics.length
        ? { topic: { in: selectedTopics } }
        : {}),
    ...(q ? { text: { contains: q, mode: "insensitive" as const } } : {}),
  };

  // Page each requested kind independently. A global newest-50 slice can
  // contain only written questions and hide every MCQ in mixed selections.
  const types = selectedQuestionTypes(questionType);
  const groupsPromise = Promise.all(types.map(async type => {
    const typedWhere = { AND: [where, questionTypeWhere(type)] };
    const count = await db.question.count({ where: typedWhere });
    const typePages = Math.max(1, Math.ceil(count / PER_PAGE));
    // Keep a shorter kind available while paging a longer kind.
    const typePage = Math.min(page, typePages);
    const rows = await db.question.findMany({
      where: typedWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (typePage - 1) * PER_PAGE,
      take: PER_PAGE,
    });
    return { type, count, typePage, typePages, rows };
  }));
  const [groups, topicRows] = await Promise.all([
    groupsPromise,
    db.question.findMany({
      where: {
        ...visibleQuestions(user?.id),
        ...(category ? { category: { in: cats } } : {}),
        ...(subject ? { subject } : {}),
      },
      select: { topic: true },
      distinct: ["topic"],
    }),
  ]);

  const topics = arabicSections
    ? sectionTopics
    : topicRows.map((t) => t.topic).filter(Boolean);
  const rows = groups.flatMap((group) =>
    group.rows.some((r) => isChemistrySubject(r.subject))
      ? interleaveByChemistryScenario(group.rows, (r: any) =>
          isChemistrySubject(r.subject) ? chemistryScenarioSignature(r) : r.id,
        )
      : group.rows,
  );
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const pages = Math.max(1, ...groups.map(group => group.typePages));

  const href = (o: Partial<SP>) => {
    const m: SP = {
      category,
      subject,
      questionType,
      topic: selectedTopics,
      q,
      append: sp.append === "1" ? "1" : undefined,
      ...o,
    };
    const p = new URLSearchParams();
    appendFilterParams(p, m);
    return `?${p.toString()}`;
  };

  const items = rows.map((r) => {
    // 🎯 সঠিকভাবে MCQ, SHORT এবং CQ ডিটেক্ট করার লজিক
    let itemType = "MCQ";
    const { _provenance, _authoring, ...opts } = (r.options as any) || {};
    const isChem = isChemistrySubject(r.subject);
    const cleanedOpts = isChem ? cleanChemistryOptionsValue(opts) : opts;

    if (!r.correct) {
      // যদি অপশনে উদ্দীপক বা ক/খ/গ/ঘ থাকে, তবেই সেটি CQ, অন্যথায় SHORT
      const isCq =
        cleanedOpts.stimulus ||
        cleanedOpts.k ||
        cleanedOpts.ক ||
        cleanedOpts.subQuestions ||
        (r.text && r.text.includes("(ক)"));
      itemType = isCq ? "CQ" : "SHORT";
    }

    const rawSub = cleanedOpts.subQuestions ?? cleanedOpts;

    return {
      id: r.id,
      text: isChem && r.text ? cleanChemistryText(r.text) : r.text,
      options: cleanedOpts,
      correct: r.correct,
      explanation:
        isChem && r.explanation
          ? cleanChemistryText(r.explanation)
          : r.explanation,
      category: r.category,
      subject: r.subject,
      topic: r.topic,
      source: r.source.startsWith("AI_PENDING:")
        ? r.approved
          ? "AI"
          : "AI — অনুমোদনের অপেক্ষায়"
        : r.source,
      type: itemType, // 🎯 এখানে টাইপটি পাস করা হলো
      stimulus: cleanedOpts.stimulus || "",
      subQuestions:
        itemType === "CQ"
          ? isChem
            ? cleanChemistrySubQuestions(rawSub)
            : rawSub
          : undefined,
    };
  });

  const input =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Link href="/question-builder" className="text-sm text-blue-700">
        ‹ Back
      </Link>
      <h1 className="mt-2 text-xl font-bold">
        {[paperClassLabel(category), subject].filter(Boolean).join(" · ") ||
          "সব প্রশ্ন"}
      </h1>
      {arabicSections && (
        <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {arabicSectionConfig?.sectionSummary} — প্রতিটি অংশের item দেখে
          বেছে নিন। উত্তর প্রশ্নপত্রে দেখা যাবে না।
        </p>
      )}

      <form method="get" className="mt-4 grid gap-2">
        {sp.append === "1" && <input type="hidden" name="append" value="1" />}
        {questionTypeOptionsFor(arabicPaper).length > 0 && (
          <label>
            প্রশ্নের ধরন
            <select name="questionType" defaultValue={questionType}>
              {questionTypeOptionsFor(arabicPaper).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <input type="hidden" name="category" value={category} />
        <input type="hidden" name="subject" value={subject} />
        <ChapterSelector
          key={selectedTopics.join("\u0000")}
          topics={topics}
          defaultValue={selectedTopics}
        />
        <div className="flex gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="এখানে খুঁজুন"
            className={input}
          />
          <button className="rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white">
            খুঁজুন
          </button>
        </div>
      </form>

      <p className="mt-4 text-sm font-bold">
        এই পাতায় {rows.length}টি প্রশ্ন · সর্বমোট {total}টি প্রশ্ন
      </p>

      <ul className="mt-2 text-sm text-slate-600">
        {groups.map(group => <li key={group.type}>
          {group.type === "SHORT" ? "সংক্ষিপ্ত" : group.type === "CQ" ? "সৃজনশীল" : "MCQ"}: মোট {group.count}টি · এই পাতায় {group.rows.length}টি · পাতা {group.typePage}/{group.typePages}
          {group.count === 0 && " — নির্বাচিত শ্রেণি/বিষয়/অধ্যায়ে আপনার জন্য দৃশ্যমান প্রশ্ন নেই।"}
        </li>)}
      </ul>
      <QbPicker key={JSON.stringify([category,subject,selectedTopics,questionType,q,page])} items={items} append={sp.append === "1"} />

      <nav
        aria-label="Pagination"
        className="my-8 flex items-center justify-center gap-4 text-sm"
      >
        {page > 1 && (
          <Link
            href={href({ page: String(page - 1) })}
            className="rounded-lg border px-3 py-2"
          >
            ‹ Prev
          </Link>
        )}
        <span>
          {page} / {pages}
        </span>
        {page < pages && (
          <Link
            href={href({ page: String(page + 1) })}
            className="rounded-lg border px-3 py-2"
          >
            Next ›
          </Link>
        )}
      </nav>
    </main>
  );
}
// ===== ফাইল শেষ =====
