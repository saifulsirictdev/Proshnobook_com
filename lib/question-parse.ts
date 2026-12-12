// পাবলিক প্রশ্ন পার্সার — টেক্সট (পেস্ট বা docx থেকে আনা) থেকে MCQ / সংক্ষিপ্ত / সৃজনশীল
// প্রশ্ন আলাদা করার প্রায়নিক ইঞ্জিন। QbExtract (admin extract পেজ) আর docx-question-import
// (setup page ফিচার) উভয়ই এটি ব্যবহার করে — কোড অন্তর্ভুক্তি নেই।
// প্রকৃত PDF এক্সট্রাকশন (pdfjs) এখানে নয় — সেটি components/qb-extract.tsx-এ আছে।

export type ParsedQuestion = {
  id: string;
  text: string;
  options: Record<string, string>;
  correct: string;
  sourceType: "MCQ" | "SHORT" | "CQ";
};

export type ParsedQuestions = {
  mcqs: ParsedQuestion[];
  shorts: ParsedQuestion[];
  cqs: ParsedQuestion[];
};

// 🎯 ১. বাংলা ভাঙা যুক্তাক্ষর ও স্পেস জোড়া লাগানোর হেল্পার
export function healBengaliText(str: string): string {
  if (!str) return "";
  return str
    .replace(/([অ-হড়-য়০-৯a-zA-Z])\s+([়্া-ৌঁ-ঃ])/gu, "$1$2")
    .replace(/([্])\s+([অ-হড়-য়])/gu, "$1$2")
    .replace(/([অ-হ])\s+্র/gu, "$1্র")
    .replace(/([অ-হ])\s+্য/gu, "$1্য")
    .replace(/\(\s*([কখগঘabcdABCD])\s*[\)\.]/gu, "($1)")
    .replace(/[ \t]+/g, " ");
}

// 🎯 ২. কো-অর্ডিনেট ভিত্তিক ২-কলাম টেক্সট এক্সট্রাক্টর (PDF থেকে আনা টেক্সট ফরম্যাটিং ঠিক করে)
export function sliceByQuestionNumbers(sectionText: string): string[] {
  const qNumRegex = /(?:^|\n|\s{2,})([০-৯\d]{1,3})\s*[।\.\)]\s*/gu;
  const matches: { index: number; num: string }[] = [];

  let m;
  while ((m = qNumRegex.exec(sectionText)) !== null) {
    matches.push({ index: m.index, num: m[1] });
  }

  if (matches.length === 0) return [];

  const chunks: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = i < matches.length - 1 ? matches[i + 1].index : sectionText.length;
    const block = sectionText.substring(start, end).trim();
    if (block) chunks.push(block);
  }
  return chunks;
}

// 🎯 ৩. সম্পূর্ণ ৩-সেকশন পার্সার (MCQ + সংক্ষিপ্ত + সৃজনশীল)
export function parseQuestionsEngine(raw: string): ParsedQuestions {
  const mcqs: ParsedQuestion[] = [];
  const shorts: ParsedQuestion[] = [];
  const cqs: ParsedQuestion[] = [];

  if (!raw) return { mcqs, shorts, cqs };

  const clean = (s: string) =>
    s.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  const text = raw.replace(/\r\n/g, "\n");

  // সেকশন হেডলাইন আলাদা করা
  const shortIdx = text.search(/সং\s*ক্ষি\s*প্ত\s*উ\s*ত্ত\s*র\s*প্র\s*শ্ন|সং\s*ক্ষি\s*প্ত\s*প্র\s*শ্ন/i);
  const cqIdx = text.search(/সৃ\s*জ\s*ন\s*শী\s*ল\s*প্র\s*শ্ন/i);

  let mcqSection = "";
  let shortSection = "";
  let cqSection = "";

  if (shortIdx !== -1 && cqIdx !== -1) {
    if (shortIdx < cqIdx) {
      mcqSection = text.slice(0, shortIdx);
      shortSection = text.slice(shortIdx, cqIdx);
      cqSection = text.slice(cqIdx);
    } else {
      mcqSection = text.slice(0, cqIdx);
      cqSection = text.slice(cqIdx, shortIdx);
      shortSection = text.slice(shortIdx);
    }
  } else if (shortIdx !== -1) {
    mcqSection = text.slice(0, shortIdx);
    shortSection = text.slice(shortIdx);
  } else if (cqIdx !== -1) {
    mcqSection = text.slice(0, cqIdx);
    cqSection = text.slice(cqIdx);
  } else {
    // DOCX-এ অনেক সময় "সৃজনশীল প্রশ্ন" শিরোনাম থাকে না; উদ্দীপক থাকলে
    // সেটিকে সৃজনশীল অংশ হিসেবে ধরি, নইলে আগের MCQ আচরণ বজায় রাখি।
    if (/উদ্দীপক/.test(text)) cqSection = text;
    else mcqSection = text;
  }

  // 📝 ১. বহুনির্বাচনি (MCQ) - বাংলা ও ইংরেজি উভয় অপশন সাপোর্ট
  if (mcqSection) {
    const chunks = sliceByQuestionNumbers(mcqSection);

    chunks.forEach((chunk, idx) => {
      // স্কুলের হেডার অংশ বাদ দেওয়া
      if (chunk.includes("আপনার প্রতিষ্ঠানের নাম") || chunk.includes("বহুনির্বাচনি অংশ")) {
        const actualStart = chunk.search(/[০-৯\d]{1,3}\s*[।\.\)]\s*/u);
        if (actualStart !== -1) chunk = chunk.slice(actualStart);
        else return;
      }

      // বাংলা (ক, খ, গ, ঘ) অথবা ইংরেজি (a, b, c, d / A, B, C, D) অপশন সনাক্তকরণ
      const k = chunk.search(/(?:\(|^|\s)[কaA][\.\)\]]/u);
      const kh = chunk.search(/(?:\(|^|\s)[খbB][\.\)\]]/u);
      const g = chunk.search(/(?:\(|^|\s)[গcC][\.\)\]]/u);
      const gh = chunk.search(/(?:\(|^|\s)[ঘdD][\.\)\]]/u);

      if (k !== -1 && kh !== -1 && g !== -1 && gh !== -1 && k < kh && kh < g && g < gh) {
        const qStem = clean(chunk.slice(0, k)).replace(/^[০-৯\d]{1,3}\s*[।\.\)]\s*/, "");
        const optK = clean(chunk.slice(k, kh)).replace(/^[\(\[]?[কaA][\.\)\]]\s*/u, "");
        const optKh = clean(chunk.slice(kh, g)).replace(/^[\(\[]?[খbB][\.\)\]]\s*/u, "");
        const optG = clean(chunk.slice(g, gh)).replace(/^[\(\[]?[গcC][\.\)\]]\s*/u, "");
        const optGh = clean(chunk.slice(gh)).replace(/^[\(\[]?[ঘdD][\.\)\]]\s*/u, "");

        if (qStem && optK && optKh) {
          mcqs.push({
            id: `mcq-${idx + 1}`,
            text: qStem,
            options: { ক: optK, খ: optKh, গ: optG, ঘ: optGh },
            correct: "ক",
            sourceType: "MCQ",
          });
        }
      }
    });
  }

  // ✍️ ২. সংক্ষিপ্ত প্রশ্ন পার্সিং (১ থেকে ৬৮)
  if (shortSection) {
    const chunks = sliceByQuestionNumbers(shortSection);
    chunks.forEach((chunk, idx) => {
      const qText = clean(chunk).replace(/^[০-৯\d]{1,3}\s*[।\.\)]\s*/, "");
      if (qText.length > 5 && !qText.includes("সংক্ষিপ্ত উত্তর প্রশ্ন")) {
        shorts.push({
          id: `short-${idx + 1}`,
          text: qText,
          options: {},
          correct: "",
          sourceType: "SHORT",
        });
      }
    });
  }

  // 🧠 ৩. সৃজনশীল প্রশ্ন: DOCX-এ (ক), ক), (খ), খ) — দুই রকমই থাকে।
  // ঘ-উপপ্রশ্ন না থাকলেও ক/খ/গ থাকলে প্রশ্নটি গ্রহণ করি।
  if (cqSection) {
    const chunks = sliceByQuestionNumbers(cqSection);
    chunks.forEach((chunk, idx) => {
      const marker = (letter: string) => {
        const re = new RegExp(`(?:^|\\n)\\s*\\(?${letter}\\)?[.)।]\\s*`, "m");
        const match = re.exec(chunk);
        return match ? { index: match.index, contentStart: match.index + match[0].length } : null;
      };
      const k = marker("ক");
      const kh = marker("খ");
      const g = marker("গ");
      const gh = marker("ঘ");

      if (k && kh && g && k.index < kh.index && kh.index < g.index && (!gh || g.index < gh.index)) {
        const stimulus = clean(chunk.slice(0, k.index)).replace(/^[০-৯\\d]{1,3}\\s*[।\\.\\)]\\s*/, "");
        const subK = clean(chunk.slice(k.contentStart, kh.index));
        const subKh = clean(chunk.slice(kh.contentStart, g.index));
        const subG = clean(chunk.slice(g.contentStart, gh?.index ?? chunk.length));
        const subGh = gh ? clean(chunk.slice(gh.contentStart)) : "";
        const fullCq = [
          stimulus,
          "",
          `(ক) ${subK}`,
          `(খ) ${subKh}`,
          `(গ) ${subG}`,
          ...(gh ? [`(ঘ) ${subGh}`] : []),
        ].filter((line, lineIndex) => lineIndex < 2 || !/^\\(ঘ\\) $/.test(line)).join("\\n");

        cqs.push({
          id: `cq-${idx + 1}`,
          text: fullCq,
          options: { ক: subK, খ: subKh, গ: subG, ...(gh ? { ঘ: subGh } : {}) },
          correct: "",
          sourceType: "CQ",
        });
      }
    });
  }

  return { mcqs, shorts, cqs };
}

// docx/text থেকে আনা Raw টেক্সট থেকে প্রশ্ন পার্স করে প্রতিটি প্রশ্নের জন্য
// PaperItem-এর সাথে মেলে এমন আকারে রাখার helpers (setup page ফিচারে ব্যবহার)।
export function toPaperItems(
  parsed: ParsedQuestions,
  idPrefix: string,
): import("@/lib/paper-builder").PaperItem[] {
  const items: import("@/lib/paper-builder").PaperItem[] = [];
  parsed.mcqs.forEach((q) =>
    items.push({
      id: `${idPrefix}-${q.id}`,
      text: q.text,
      options: q.options,
      correct: q.correct,
      type: "MCQ",
      source: "docx_import",
    }),
  );
  parsed.shorts.forEach((q) =>
    items.push({
      id: `${idPrefix}-${q.id}`,
      text: q.text,
      type: "SHORT",
      source: "docx_import",
      marks: 2,
    }),
  );
  parsed.cqs.forEach((q) =>
    items.push({
      id: `${idPrefix}-${q.id}`,
      text: q.text,
      options: q.options,
      type: "CQ",
      source: "docx_import",
    }),
  );
  return items;
}
