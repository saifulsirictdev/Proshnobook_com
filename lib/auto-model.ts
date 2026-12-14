import { subjectModelPolicy, subjectModelChapter, type SubjectModelPolicy } from "./subject-model-policy";
import { isMadrasaCategory } from "./madrasa-data";
import { questionBlocks } from "./question-tables";
import { questionProvenance } from "./question-provenance";
import { NCTB_CLASSES } from "./nctb-data";

function scenarioSignature(item: AutoModelRow): string {
  const rawOpts = item.options && typeof item.options === "object" && !Array.isArray(item.options)
    ? (item.options as Record<string, unknown>)
    : null;
  const authoring = rawOpts?._authoring && typeof rawOpts._authoring === "object"
    ? (rawOpts._authoring as Record<string, unknown>)
    : null;
  if (authoring && typeof authoring.family === "string" && authoring.family.trim()) {
    return `family:${authoring.family.trim()}`;
  }
  const raw = String((rawOpts && (rawOpts.stimulus || rawOpts["উদ্দীপক"])) || item.text || "");
  if (!raw.trim()) return "";
  return raw
    .normalize("NFC")
    .replace(/!\[[^\]]*\]\(([^)]*)\)/g, (_, url) => `[IMG:${String(url).split("/").pop()?.replace(/[0-9]+/g, "#") || "img"}]`)
    .replace(/^\s*\|.*\|\s*$/gm, "[TBL]")
    .replace(/(?:\[TBL\]\s*)+/g, "[TBL] ")
    .replace(/[0-9০-৯₀-₉⁰-⁹]+(?:\.[0-9০-৯]+)?/g, "#")
    .replace(/\b[A-Z][A-Za-z0-9₀-₉⁰-⁹⁺⁻()]*\b/g, "SYM")
    .replace(/['"‘’“”]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);
}

export type AutoModelVariant = "MCQ" | "CQ";
export const AUTO_MODEL_NOTICE =
  "আপনার দেওয়া নমুনার ভিত্তিতে practice কাঠামো; সরকারি পরীক্ষার সর্বশেষ সিলেবাস/মানবণ্টনের স্বীকৃতি নয়।";
export const MATH_DIVISIONS = [
  {
    id: "algebra",
    title: "ক-বিভাগ: বীজগণিত",
    chapters: [1, 2, 3, 4, 5, 11, 12, 13],
  },
  { id: "geometry", title: "খ-বিভাগ: জ্যামিতি", chapters: [6, 7, 8, 14, 15] },
  {
    id: "trigonometry",
    title: "গ-বিভাগ: ত্রিকোণমিতি ও পরিমিতি",
    chapters: [9, 10, 16],
  },
  { id: "statistics", title: "ঘ-বিভাগ: পরিসংখ্যান", chapters: [17] },
] as const;
// Owner-supplied SSC 2027 distribution, printed p14 (subject 109).
// Owner refinement: the final five are 2 trigonometry + 1 mensuration + 2 statistics.
export const MATH_MCQ_QUOTAS = {
  algebra: { min: 12, max: 15 },
  geometry: { min: 10, max: 13 },
  combined: 5,
  trigonometry: 2,
  mensuration: 1,
  statistics: 2,
  total: 30,
  maxDiagramQuestions: 5,
} as const;
export const MATH_MCQ_DISTRIBUTION =
  "বীজগণিত ১২–১৫টি · জ্যামিতি ১০–১৩টি · ত্রিকোণমিতি ২টি · পরিমিতি ১টি · পরিসংখ্যান ২টি";
const mathChapters =
  NCTB_CLASSES.find(
    (c) => c.class === "Class 9" || c.class === "Class 10",
  )?.subjects.find((s) => s.name === "গণিত")?.chapters ?? [];
export function isAcademicCategory(category: string) {
  return (
    /^(?:Class\s*)?(?:[1-9]|1[012]|9-10|11-12)$|^SSC$|^HSC$/i.test(
      category.trim(),
    ) || isMadrasaCategory(category.trim())
  );
}
export function autoModelBlueprint(
  category: string,
  subject: string,
  variant: string,
) {
  const policy = subjectModelPolicy(category, subject);
  if (policy && (variant === "MCQ" || variant === "CQ")) {
    const sections = policy.variants[variant].sections;
    const label = (kind: string) => kind === "MCQ" ? "MCQ" : kind === "CQ" ? "সৃজনশীল" : "সংক্ষিপ্ত";
    return {
      id: policy.variants[variant].id,
      title: `${subject} — ${variant === "CQ" ? "সৃজনশীল ও সংক্ষিপ্ত" : "নৈর্ব্যক্তিক"} মডেল`,
      totalMarks: sections.reduce((n,s)=>n+s.answer*s.marksEach,0),
      minutes: `তত্ত্বীয় দুই অংশ মিলিয়ে ${policy.totalTheoryMinutes} মিনিট`,
      offered: sections.map(s=>`${s.offered}টি ${label(s.kind)} থেকে ${s.answer}টি × ${s.marksEach} নম্বর। অধ্যায় ${s.requiredChapters.join(", ")} থেকে অন্তত ১টি করে; প্রতি অধ্যায় সর্বোচ্চ ${s.maxPerChapter}টি; অবশিষ্ট ${s.offered-s.requiredChapters.length}টি ${s.maxPerChapter===1 ? "অন্য অধ্যায়" : "অধ্যায়ভিত্তিক ভারসাম্যপূর্ণ ঘূর্ণন"} থেকে।`).join(" "),
      instructions: sections.map(s=>`${label(s.kind)}: ${s.answer === s.offered ? "সকল" : `যেকোনো ${s.answer}টি`} প্রশ্নের উত্তর দাও; প্রতিটি ${s.marksEach} নম্বর${s.kind === "CQ" ? ` (ক–খ–গ–ঘ: ${policy.cqPartMarks.join("–")})` : ""}।`).join(" ") + ` MCQ ও লিখিত মিলে তত্ত্বীয় ${policy.theoryMarks} নম্বরের মোট সময় ${policy.totalTheoryMinutes} মিনিট; আলাদা অংশের সময় নির্ধারিত নয়। ব্যবহারিক ${policy.practicalMarks} নম্বর এখানে অন্তর্ভুক্ত নয়।`,
      variant: variant as AutoModelVariant,
    };
  }
  // Madrasa Arabic 1st paper — full model premade (admin-imported).
  // No subject-model policy; the marking scheme is fixed by the premade pool.
  if (isMadrasaCategory(category.trim()) && variant === "CQ" && /আরবি ১ম পত্র/i.test(subject)) {
    return {
      id: "madrasa-arabic-1st-cq-v1" as const,
      title: `${subject} — পূর্ণ মডেল পত্র`,
      totalMarks: 100,
      minutes: "৩ ঘণ্টা",
      offered:
        "পাঠ্য অংশ (৩২) · অপাঠ্য অংশ (১৮) · নজম/কবিতা (১০) · শব্দভাণ্ডার ও লেখা (৩০) — মোট ২১টি প্রশ্ন",
      instructions:
        "প্রতিটি অংশের প্রশ্ন সেই অংশের নিচেই থাকবে; পাঠ্য অংশে আগে পাঠ্য দেওয়া হবে। প্রতিটি অংশের প্রশ্ন সেই অংশের মানের সাথেই থাকবে।",
      variant: "CQ" as const,
    };
  }
  if (
    !/^(?:SSC|(?:Class\s*)?(?:9|10|9-10))$/i.test(category.trim()) ||
    subject !== "গণিত" ||
    !["MCQ", "CQ"].includes(variant)
  )
    return null;
  return variant === "MCQ"
    ? {
        id: "ssc-math-mcq-v1" as const,
        title: "SSC গণিত — নৈর্ব্যক্তিক মডেল",
        totalMarks: 30,
        minutes: "৩০ মিনিট",
        offered: `৩০টি MCQ · প্রতিটি ১ নম্বর। ${MATH_MCQ_DISTRIBUTION} · চিত্রযুক্ত প্রশ্ন সর্বোচ্চ ৫টি`,
        instructions: "সকল ৩০টি প্রশ্নের উত্তর দাও। প্রতিটি প্রশ্নের মান ১।",
        variant: "MCQ" as const,
      }
    : {
        id: "ssc-math-written-v1" as const,
        title: "SSC গণিত — সৃজনশীল ও সংক্ষিপ্ত মডেল",
        totalMarks: 70,
        minutes: "২ ঘণ্টা ৩০ মিনিট",
        offered: "আগে ১৫টি সংক্ষিপ্ত থেকে ১০টি (২০), তারপর ৮টি CQ থেকে ৫টি (৫০)। জ্যামিতিতে চিত্রবিহীন ১টি সম্পাদ্য ও ১টি উপপাদ্য।",
        instructions:
          "সংক্ষিপ্ত: যেকোনো ১০টির উত্তর দাও; প্রতিটি ২ নম্বর। সৃজনশীল: প্রতিটি বিভাগ থেকে ন্যূনতম ১টি করে মোট ৫টি প্রশ্নের উত্তর দাও। প্রতিটি প্রশ্নের মান ১০ (ক–খ–গ: ২–৪–৪)।",
        variant: "CQ" as const,
      };
}
export function mathDivision(topic: string) {
  // Match the existing catalog exactly; unknown/ambiguous chapter strings are not guessed.
  const index = mathChapters.indexOf(topic);
  return index < 0
    ? undefined
    : MATH_DIVISIONS.find((d) =>
        (d.chapters as readonly number[]).includes(index + 1),
      );
}
/** MCQ-only split of the written trigonometry/mensuration division.
 * Exact catalog chapters: 9–10 trigonometry, 16 mensuration, 17 statistics.
 * Written division classification deliberately remains unchanged. */
export function mathMcqGroup(topic: string) {
  const division = mathDivision(topic)?.id;
  return division === "trigonometry"
    ? (mathChapters.indexOf(topic) === 15 ? "mensuration" : "trigonometry")
    : division;
}
export const MATH_MCQ_FIXED_GROUPS = [
  { id: "trigonometry", title: "ত্রিকোণমিতি", count: MATH_MCQ_QUOTAS.trigonometry },
  { id: "mensuration", title: "পরিমিতি", count: MATH_MCQ_QUOTAS.mensuration },
  { id: "statistics", title: "পরিসংখ্যান", count: MATH_MCQ_QUOTAS.statistics },
] as const;
export type AutoModelRow = {
  id: string;
  text: string;
  topic: string;
  correct: string;
  explanation: string;
  options: unknown;
};
function object(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}
/** Count question-side figures, not answer/explanation figures. Multiple figures
 * in one question consume one slot. Used by assembly and editor validation. */
export function autoModelHasDiagram(q: { text: string; stimulus?: string; options?: unknown }): boolean {
  const o = object(q.options);
  return [q.text, q.stimulus, o.stimulus].some(value => typeof value === "string" && value.includes("!["));
}
type MathQuestionSide = { text: string; topic: string; stimulus?: string; subQuestions?: unknown; options?: unknown };
/** Question-side dependencies only. A learner being asked to draw a construction is
 * allowed; an existing figure or a reference to a supplied/missing figure is not. */
export function mathWrittenHasFigure(q: MathQuestionSide): boolean {
  const o = object(q.options);
  if (["image", "diagram", "imageUrl", "attachments"].some(k => o[k])) return true;
  const sub = object(q.subQuestions ?? o.subQuestions ?? o);
  return [q.text, q.stimulus, o.stimulus, ...Object.entries(sub).filter(([k]) => ["k","kh","g","gh","ক","খ","গ","ঘ"].includes(k)).map(([,v]) => v)]
    .some(value => typeof value === "string" && /!\[|<\s*(?:img|svg|picture)\b|https?:\/\/\S+\.(?:png|jpe?g|webp|svg|gif)\b|চিত্রে|চিত্রের|(?:প্রদত্ত|নিচের|উপরের|নিম্নের)\s*চিত্র|চিত্র\s*(?:অনুযা[য়য়]ী|অনুসারে|দেখে)|(?:given|following|above|below)\s+(?:figure|diagram)|as shown/i.test(value));
}
/** Do not infer theorem/construction from solution text, filenames or chapter alone.
 * A construction normally includes a proof of correctness; it fills only its own slot. */
export function mathGeometryKind(q: MathQuestionSide): "construction" | "theorem" | null {
  if (mathDivision(q.topic)?.id !== "geometry") return null;
  const o = object(q.options), sub = object(q.subQuestions ?? o.subQuestions ?? o);
  const text = [q.text, q.stimulus, o.stimulus, ...["k","kh","g","ক","খ","গ"].map(k => sub[k])].filter(v => typeof v === "string").join(" ");
  if (/সম্পাদ্য|নির্মাণ\s*কর|নির্মাণের\s*(?:ধাপ|পদ্ধতি)|অঙ্কন\s*কর|আঁক(?:ো|ুন)|রুলার[–-]?কম্পাস|construct(?:ion)?\b/i.test(text)) return "construction";
  if (/প্রমাণ\s*(?:কর|দাও|দেখাও)|প্রমাণসহ|prove\b|show that/i.test(text)) return "theorem";
  return null;
}
export function mathQuestionPriority(q: AutoModelRow, recent: ReadonlySet<string>) {
  // Only structured, validated provenance counts. "বোর্ড-ধাঁচের" is not board evidence.
  return (questionProvenance(q).some(p => p.kind === "board") ? 0 : 2) + Number(recent.has(q.id));
}
export function autoModelRowKind(
  q: AutoModelRow,
  policy?: SubjectModelPolicy,
): "MCQ" | "CQ" | "SHORT" | null {
  if (!q.text.trim() || !q.explanation.trim() || !(policy ? subjectModelChapter(policy, q.topic) : mathDivision(q.topic)))
    return null;
  const o = object(q.options);
  const stem = String(o.stimulus || q.text);
  if (policy && [q.text, stem, q.explanation].some(text => {
    const tokens = text.match(/!\[[^\]\n]*\]\([^)]*\)/g) ?? [];
    return (text.match(/!\[/g)?.length ?? 0) !== tokens.length || tokens.length !== questionBlocks(text).filter(b=>"src" in b && (b.src.startsWith(`https://proshnobook.com/question-bank/${policy.diagramPathPrefix}`) || b.src.startsWith(`/question-bank/${policy.diagramPathPrefix}`))).length;
  })) return null;
  const diagramTokens = stem.match(/!\[[^\]\n]*\]\([^)]*\)/g) ?? [];
  if (stem.includes("![") && !diagramTokens.length) return null;
  for (const token of diagramTokens) {
    const url = token.match(/\(([^)]*)\)$/)?.[1] ?? "";
    try {
      if (new URL(url).protocol !== "https:" || /[\s)]/.test(url)) return null;
    } catch {
      return null;
    }
  }

  // An image dependency must not disappear from an auto-assembled paper.
  if (
    o.image ||
    o.diagram ||
    o.imageUrl ||
    o.attachments ||
    o.groupId ||
    o.stimulusId ||
    o.sharedStimulus
  )
    return null;
  // Cross-row stimuli/figures cannot safely be sampled individually. Inline diagrams and
  // self-contained CQ stimuli remain inside their original question text/record.
  if (
    /(?:উপরের|নিচের|নিম্নের|নিচের দেওয়া|প্রদত্ত) (?:উদ্দীপক|চিত্র)|উদ্দীপকের আলোকে|(?:চিত্র|উদ্দীপক) অনুসারে|following (?:stimulus|figure)|above (?:passage|figure)/i.test(
      q.text,
    ) &&
    !q.text.includes("![") &&
    !o.stimulus
  )
    return null;
  if (
    typeof o.stimulus === "string" &&
    q.text.includes("![") &&
    !o.stimulus.includes("![")
  )
    return null;
  if (q.correct.trim()) {
    // Audit metadata is not an answer choice or a SHORT attachment.
    const choices = Object.entries(o).filter(([k]) => k !== "_provenance" && k !== "_authoring");
    return (!policy || ["A", "B", "C", "D"].every(key=>typeof o[key] === "string")) && choices.length === 4 &&
      choices.every(
        ([, v]) => typeof v === "string" && v.trim() && !v.includes("!["),
      ) &&
      choices.some(([k]) => k === q.correct) &&
      new Set(choices.map(([, v]) => String(v).trim())).size === 4
      ? "MCQ"
      : null;
  }
  const sub = object(o.subQuestions ?? o);
  const parts = [sub.k ?? sub.ক, sub.kh ?? sub.খ, sub.g ?? sub.গ];
  const cq =
    o.stimulus || o.subQuestions || sub.k || sub.ক || q.text.includes("(ক)");
  if (!cq) {
    if (!policy && mathWrittenHasFigure(q)) return null;
    return policy && Object.keys(o).some(k=>k!=="_provenance"&&k!=="_authoring") ? null : "SHORT";
  }
  if (policy && (typeof o.stimulus!=="string" || !o.stimulus.trim())) return null;
  if (policy) parts.push(sub.gh ?? sub.ঘ);
  if (!parts.every((v) => typeof v === "string" && v.trim()) || (!policy && (sub.gh || sub.ঘ)))
    return null;
  const marks = object(o.marks);
  if (
    Object.keys(marks).length &&
    (policy ? ["k", "kh", "g", "gh"] : ["k", "kh", "g"]).some((k, i) => marks[k] !== (policy?.cqPartMarks ?? [2, 4, 4])[i])
  )
    return null;
  if (!policy && mathDivision(q.topic)?.id === "geometry" && (mathWrittenHasFigure(q) || !mathGeometryKind(q))) return null;
  return "CQ";
}
const fingerprint = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
/** Balanced topic rotation, with injected randomness for reproducible isolated tests. */
export function assembleAutoModel(
  rows: AutoModelRow[],
  variant: AutoModelVariant,
  random: () => number = Math.random,
  recent: ReadonlySet<string> = new Set(),
) {
  const mixed = [...rows];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  const priority = new Map(mixed.map(q => [q, mathQuestionPriority(q, recent)]));
  const comparePriority = (a: AutoModelRow, b: AutoModelRow) => priority.get(a)! - priority.get(b)!;
  mixed.sort(comparePriority);
  const seenIds = new Set<string>(),
    seenStems = new Set<string>();
  const eligible = mixed.filter((q) => {
    const kind = autoModelRowKind(q);
    const key = fingerprint(String(object(q.options).stimulus || q.text));
    if (
      seenIds.has(q.id) ||
      seenStems.has(key) ||
      !kind ||
      (variant === "MCQ" ? kind !== "MCQ" : kind === "MCQ")
    )
      return false;
    seenIds.add(q.id);
    seenStems.add(key);
    return true;
  });
  const ids: string[] = [],
    divisions: Record<string, string> = {},
    gaps: { section: string; required: number; available: number }[] = [];
  const used = new Set<string>();
  function take(pool: AutoModelRow[], count: number, section: string, diagramLimit = Infinity) {
    const buckets = new Map<string, AutoModelRow[]>();
    for (const q of pool)
      if (!used.has(q.id))
        buckets.set(q.topic, [...(buckets.get(q.topic) ?? []), q]);
    const ordered: AutoModelRow[] = [];
    while ([...buckets.values()].some((b) => b.length))
      for (const b of buckets.values()) if (b.length) ordered.push(b.shift()!);
    ordered.sort(comparePriority);
    let diagrams = 0;
    const selected = ordered.filter(q => {
      if (!autoModelHasDiagram(q)) return true;
      if (diagrams >= diagramLimit) return false;
      diagrams++;
      return true;
    }).slice(0, count);
    if (selected.length < count)
      gaps.push({ section, required: count, available: selected.length });
    for (const q of selected) {
      ids.push(q.id);
      used.add(q.id);
      divisions[q.id] = mathDivision(q.topic)!.title;
    }
  }
  if (variant === "MCQ") {
    const algebra = eligible.filter(q => mathDivision(q.topic)?.id === "algebra");
    const geometry = eligible.filter(q => mathDivision(q.topic)?.id === "geometry");
    const fixedPools = MATH_MCQ_FIXED_GROUPS.map(group => eligible.filter(q => mathMcqGroup(q.topic) === group.id));
    const quota = MATH_MCQ_QUOTAS;
    const minimumDiagrams = (pool: AutoModelRow[], count: number) =>
      Math.max(0, count - pool.filter(q => !autoModelHasDiagram(q)).length);
    const splits = Array.from({ length: quota.algebra.max - quota.algebra.min + 1 }, (_, i) => quota.algebra.min + i)
      .map(a => ({ algebra: a, geometry: quota.total - quota.combined - a }))
      .filter(s => s.geometry >= quota.geometry.min && s.geometry <= quota.geometry.max && s.algebra <= algebra.length && s.geometry <= geometry.length);
    if (!splits.length) {
      if (algebra.length < quota.algebra.min)
        gaps.push({ section: MATH_DIVISIONS[0].title, required: quota.algebra.min, available: algebra.length });
      if (geometry.length < quota.geometry.min)
        gaps.push({ section: MATH_DIVISIONS[1].title, required: quota.geometry.min, available: geometry.length });
      if (!gaps.length)
        gaps.push({ section: "বীজগণিত ও জ্যামিতি (বিভাগীয় সীমার মধ্যে)", required: 25, available: Math.min(algebra.length, quota.algebra.max) + Math.min(geometry.length, quota.geometry.max) });
    }
    MATH_MCQ_FIXED_GROUPS.forEach((group, i) => {
      if (fixedPools[i].length < group.count)
        gaps.push({ section: group.title, required: group.count, available: fixedPools[i].length });
    });
    if (gaps.length) return { ok: false as const, gaps };
    // Reserve mandatory figure slots across ALL pools before sampling. A greedy
    // cap per division can exhaust the budget and falsely reject a feasible paper.
    const neededDiagrams = (s: typeof splits[number]) =>
      minimumDiagrams(algebra, s.algebra) + minimumDiagrams(geometry, s.geometry) + fixedPools.reduce((n, pool, i) => n + minimumDiagrams(pool, MATH_MCQ_FIXED_GROUPS[i].count), 0);
    const feasible = splits.filter(s => neededDiagrams(s) <= quota.maxDiagramQuestions);
    if (!feasible.length) return { ok: false as const, gaps: [{
      section: "সর্বোচ্চ ৫টি চিত্রযুক্ত প্রশ্ন রেখে পূর্ণ MCQ (চিত্রবিহীন প্রশ্নের ঘাটতি)",
      required: quota.total - quota.maxDiagramQuestions,
      available: Math.max(...splits.map(s => quota.total - neededDiagrams(s))),
    }] };
    const split = feasible[Math.min(feasible.length - 1, Math.max(0, Math.floor(random() * feasible.length)))];
    const pools = [algebra, geometry, ...fixedPools];
    const counts = [split.algebra, split.geometry, ...MATH_MCQ_FIXED_GROUPS.map(group => group.count)];
    const labels = [MATH_DIVISIONS[0].title, MATH_DIVISIONS[1].title, ...MATH_MCQ_FIXED_GROUPS.map(group => group.title)];
    let remaining = quota.maxDiagramQuestions;
    for (let i = 0; i < pools.length; i++) {
      const reserve = pools.slice(i + 1).reduce((n, pool, j) => n + minimumDiagrams(pool, counts[i + j + 1]), 0);
      const start = ids.length;
      take(pools[i], counts[i], labels[i], remaining - reserve);
      const selectedIds = new Set(ids.slice(start));
      remaining -= pools[i].filter(q => selectedIds.has(q.id) && autoModelHasDiagram(q)).length;
    }
  } else {
    take(eligible.filter(q => autoModelRowKind(q) === "SHORT"), 15, "সংক্ষিপ্ত উত্তর প্রশ্ন");
    for (const d of MATH_DIVISIONS) {
      const pool = eligible.filter(q => autoModelRowKind(q) === "CQ" && mathDivision(q.topic)?.id === d.id);
      if (d.id === "geometry") {
        take(pool.filter(q => mathGeometryKind(q) === "construction"), 1, "জ্যামিতি: চিত্রবিহীন সম্পাদ্য");
        take(pool.filter(q => mathGeometryKind(q) === "theorem"), 1, "জ্যামিতি: চিত্রবিহীন উপপাদ্য");
      } else take(pool, 2, d.title);
    }
  }
  return gaps.length
    ? { ok: false as const, gaps }
    : { ok: true as const, ids, divisions };
}

/** Shared subject-policy engine. Math's specialised quotas remain untouched.
 * A new subject is opt-in via explicit policy/evidence, never a Math fallback.
 */
export function assembleSubjectAutoModel(
  rows: AutoModelRow[], category: string, subject: string, variant: AutoModelVariant,
  random: () => number = Math.random,
  recent: ReadonlySet<string> = new Set(),
) {
  if (!autoModelBlueprint(category, subject, variant)) return {ok:false as const,gaps:[{section:"বিষয়ভিত্তিক সিলেবাস/মানবণ্টন প্রস্তুত নয়",required:1,available:0}]};
  const policy = subjectModelPolicy(category, subject);
  if (!policy) return assembleAutoModel(rows, variant, random, recent);
  const mixed = [...rows];
  for (let i=mixed.length-1;i>0;i--) {
    const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
    [mixed[i],mixed[j]]=[mixed[j],mixed[i]];
  }
  const sections=policy.variants[variant].sections;
  const eligible: {row:AutoModelRow;kind: "MCQ"|"CQ"|"SHORT";chapter:number}[]=[];
  const seenIds=new Set<string>(),seenStems=new Set<string>();
  for (const row of mixed) {
    const kind=autoModelRowKind(row,policy),chapter=subjectModelChapter(policy,row.topic);
    const key=fingerprint(String(object(row.options).stimulus||row.text));
    if (!kind||!chapter||!sections.some(s=>s.kind===kind)||seenIds.has(row.id)||seenStems.has(key)) continue;
    seenIds.add(row.id);seenStems.add(key);eligible.push({row,kind,chapter});
  }
  const ids:string[]=[],divisions:Record<string,string>={},gaps:{section:string;required:number;available:number}[]=[];
  for (const section of sections) {
    const buckets=new Map<number,AutoModelRow[]>();
    for(const q of eligible.filter(q=>q.kind===section.kind)) buckets.set(q.chapter,[...(buckets.get(q.chapter)||[]),q.row]);
    const counts=new Map<number,number>();
    const seenFamilies=new Set<string>();
    let selected=0;
    const take=(ch:number)=>{
      const bucket=buckets.get(ch);
      if(!bucket?.length)return false;
      const idx=bucket.findIndex(r=>!seenFamilies.has(scenarioSignature(r)));
      const q=idx>=0?bucket.splice(idx,1)[0]:bucket.shift()!;
      const sig=scenarioSignature(q);
      if(sig)seenFamilies.add(sig);
      ids.push(q.id);divisions[q.id]=q.topic;counts.set(ch,(counts.get(ch)||0)+1);selected++;return true;
    };
    for(const ch of section.requiredChapters) if(!take(ch))gaps.push({section:`${section.kind}: ${policy.chapters[ch-1]}`,required:1,available:0});
    // Rotation gives balanced chapter coverage without guessing a subject-wide quota.
    while(selected<section.offered){let progress=false;for(const ch of buckets.keys()){
      if(selected>=section.offered)break;
      if((counts.get(ch)||0)<section.maxPerChapter&&take(ch))progress=true;
    }if(!progress)break;}
    if(selected<section.offered)gaps.push({section:`${section.kind}: পূর্ণ অধ্যায়-কোটা`,required:section.offered,available:selected});
  }
  return gaps.length ? {ok:false as const,gaps} : {ok:true as const,ids,divisions};
}
