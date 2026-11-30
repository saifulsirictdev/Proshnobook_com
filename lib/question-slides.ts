import { z } from "zod";
import {
  questionType,
  safeImage,
  type PaperItem,
  type PaperSettings,
} from "./paper-builder";
import { questionBlocks } from "./question-tables";
import { questionProvenanceLabels } from "./question-provenance";

export const slideThemes = [
  {
    id: "brand",
    name: "প্রশ্নবুক",
    bg: "#183247",
    fg: "#ffffff",
    accent: "#8ce5d3",
    panel: "#25485b",
    grid: false,
  },
  {
    id: "blackboard",
    name: "ব্ল্যাকবোর্ড (সাদা লেখা)",
    bg: "#1d211f",
    fg: "#ffffff",
    accent: "#ffe58f",
    panel: "#2b332e",
    grid: false,
  },
  {
    id: "greenboard",
    name: "সবুজ চকবোর্ড",
    bg: "#1c3c2d",
    fg: "#fffef0",
    accent: "#ffe58f",
    panel: "#2b4e3c",
    grid: false,
  },
  {
    id: "navy",
    name: "নীল বোর্ড",
    bg: "#122441",
    fg: "#ffffff",
    accent: "#a5d9ff",
    panel: "#213652",
    grid: false,
  },
  {
    id: "white",
    name: "হোয়াইটবোর্ড",
    bg: "#ffffff",
    fg: "#183247",
    accent: "#196e68",
    panel: "#edf6f5",
    grid: false,
  },
  {
    id: "mono",
    name: "সাদা–কালো",
    bg: "#ffffff",
    fg: "#141414",
    accent: "#353535",
    panel: "#f4f4f4",
    grid: false,
  },
  {
    id: "worksheet",
    name: "সাদা গ্রাফপেপার",
    bg: "#ffffff",
    fg: "#183247",
    accent: "#6551af",
    panel: "#f2f0fa",
    grid: true,
  },
  {
    id: "stack",
    name: "গাঢ় (ডানে অপশন)",
    bg: "#0b1420",
    fg: "#ffffff",
    accent: "#80d4e6",
    panel: "#1c2c40",
    grid: false,
  },
  {
    id: "sky",
    name: "আকাশি",
    bg: "#f1fbff",
    fg: "#183247",
    accent: "#086d83",
    panel: "#e1f4fa",
    grid: true,
  },
  {
    id: "mint",
    name: "সবুজাভ",
    bg: "#effbf5",
    fg: "#173c35",
    accent: "#176e5d",
    panel: "#dff3e9",
    grid: true,
  },
  {
    id: "warm",
    name: "উষ্ণ কমলা",
    bg: "#fff9ee",
    fg: "#512e21",
    accent: "#a84c19",
    panel: "#fcebcf",
    grid: true,
  },
  {
    id: "chalkgrid",
    name: "চকবোর্ড (গ্রাফসহ)",
    bg: "#1b3b2b",
    fg: "#fffce8",
    accent: "#ffe58f",
    panel: "#294a38",
    grid: true,
  },
  {
    id: "purple",
    name: "ক্লাসরুম বেগুনি",
    bg: "#fcfaff",
    fg: "#302349",
    accent: "#6940ae",
    panel: "#f0e9fa",
    grid: false,
  },
  {
    id: "maroon",
    name: "মেরুন ক্লাসিক",
    bg: "#fffcf6",
    fg: "#472532",
    accent: "#8b2850",
    panel: "#faeaf0",
    grid: false,
  },
] as const;
const themes = slideThemes.map((t) => t.id) as [
  (typeof slideThemes)[number]["id"],
  ...(typeof slideThemes)[number]["id"][],
];
export const slideSettingsSchema = z.object({
  title: z.string().max(160).default("নতুন প্রেজেন্টেশন"),
  ratio: z.enum(["16:9", "16:10", "4:3"]).default("16:9"),
  theme: z.enum(themes).default("brand"),
  font: z.enum(["kalpurush", "hind", "anek", "serif"]).default("kalpurush"),
  fontSize: z.number().int().min(16).max(64).default(30),
  firstTitle: z.boolean().default(false),
  optionLabels: z.boolean().default(true),
  sourceSize: z.number().int().min(12).max(64).default(18),
  stemSize: z.number().int().min(12).max(64).default(24),
  optionSize: z.number().int().min(12).max(64).default(28),
  answerSize: z.number().int().min(12).max(64).default(26),
  separateSizes: z.boolean().default(false),
  imageScale: z.number().int().min(30).max(160).default(100),
  layout: z
    .enum(["question", "highlight", "answer", "workspace"])
    .default("question"),
  options: z.boolean().default(true),
  answerSlide: z.boolean().default(false),
  explanation: z.boolean().default(false),
  source: z.boolean().default(true),
  set: z.enum(["ক", "খ", "গ", "ঘ"]).default("ক"),
  header: z.string().max(160).default(""),
  footer: z.string().max(160).default(""),
  logo: z
    .string()
    .max(800000)
    .regex(/^(?:|data:image\/png;base64,[A-Za-z0-9+/=]+)$/)
    .default(""),
});
export type SlideSettings = z.infer<typeof slideSettingsSchema>;
export const defaultSlideSettings = () => slideSettingsSchema.parse({});
export type SlideQuestion = {
  id: string;
  number: number;
  text: string;
  stimulus: string;
  options: { key: string; text: string; correct: boolean }[];
  parts: { key: string; text: string }[];
  images: { src: string; alt: string }[];
  answer: string;
  explanation: string;
  source: string;
};
export type DeckSlide = {
  id: string;
  question: SlideQuestion | null;
  kind: "question" | "answer" | "blank";
};
const box = z
  .object({
    x: z.number().min(0).max(98),
    y: z.number().min(0).max(98),
    w: z.number().min(5).max(96),
  })
  .refine((b) => b.x + b.w <= 100);
export const slideEditSchema = z.object({
  logo: z
    .string()
    .max(800000)
    .regex(/^(?:|data:image\/png;base64,[A-Za-z0-9+/=]+)$/)
    .optional(),
  text: z.string().max(18000).optional(),
  stimulus: z.string().max(18000).optional(),
  answer: z.string().max(18000).optional(),
  explanation: z.string().max(18000).optional(),
  options: z.record(z.string().max(120), z.string().max(10000)).optional(),
  boxes: z
    .partialRecord(
      z.enum(["text", "stimulus", "options", "answer", "image"]),
      box,
    )
    .optional(),
});
export type SlideEdit = z.infer<typeof slideEditSchema>;
export type SlideBox = z.infer<typeof box>;
export const slideDraftSchema = z.object({
  version: z.literal(1),
  signature: z.string().max(100),
  settings: slideSettingsSchema,
  edits: z
    .record(z.string().max(250), slideEditSchema)
    .refine((v) => Object.keys(v).length <= 250),
  blanks: z.array(z.number().int().min(0).max(250)).max(100).default([]),
});
export type SlideDraft = z.infer<typeof slideDraftSchema>;
export function slideSize(ratio: SlideSettings["ratio"]) {
  return {
    width: 1280,
    height: ratio === "4:3" ? 960 : ratio === "16:10" ? 800 : 720,
  };
}
export function slideAsset(src: string) {
  if (/^https:\/\/proshnobook\.com\/question-bank\//.test(src))
    return src.slice("https://proshnobook.com".length);
  return src.startsWith("/question-bank/") ||
    /^\/api\/question-bank\/images\/[a-f0-9-]+\.webp$/.test(src)
    ? src
    : safeImage(src);
}
export function deckSignature(items: PaperItem[], paper: PaperSettings) {
  const text = JSON.stringify([
    items,
    paper.attachments,
    paper.seed,
    paper.setName,
  ]);
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ text.charCodeAt(i);
  }
  return `v1-${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}-${text.length}`;
}
export function slideQuestion(
  item: PaperItem,
  number: number,
  opts: [string, string][],
  paper: PaperSettings,
): SlideQuestion {
  const images: SlideQuestion["images"] = [];
  function split(value: string) {
    return questionBlocks(value)
      .map((b) => {
        if (b.kind === "text")
          return b.text.replace(
            /!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)/g,
            (whole, alt, src) => {
              const safe = slideAsset(src);
              if (!safe) return whole;
              images.push({ src: safe, alt: alt || "প্রশ্নের চিত্র" });
              return "";
            },
          );
        if (b.kind === "table")
          return `|${b.headers.join("|")}|\n|${b.headers.map(() => "---").join("|")}|\n${b.rows.map((r) => `|${r.join("|")}|`).join("\n")}`;
        images.push({ src: slideAsset(b.src), alt: b.alt });
        return "";
      })
      .join("\n")
      .trim();
  }
  const kind = questionType(item);
  const stimulus = split(item.stimulus || "");
  const text =
    kind === "CQ" && item.text === item.stimulus
      ? "সৃজনশীল প্রশ্ন"
      : split(item.text);
  const attachment = paper.attachments[item.id]?.image;
  if (attachment) {
    const src = slideAsset(attachment);
    if (!src) throw Error("প্রশ্নের সংযুক্ত ছবির ঠিকানা সঠিক নয়।");
    images.push({ src, alt: "প্রশ্নের সংযুক্ত চিত্র" });
  }
  const options = (kind === "MCQ" ? opts : [])
    .filter(([k, v]) => !k.startsWith("_") && typeof v === "string")
    .map(([key, text]) => ({
      key,
      text,
      correct: key.toLowerCase() === (item.correct || "").toLowerCase(),
    }));
  const correct = options.find((o) => o.correct);
  const parts = Object.entries(item.subQuestions || {})
    .filter(([, v]) => !!v)
    .map(([key, text]) => ({ key, text }));
  const answer = correct
    ? correct.text
    : Object.entries(item.answers || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n") || (kind !== "MCQ" ? item.explanation || "" : "");
  return {
    id: item.id,
    number,
    text,
    stimulus,
    options,
    parts,
    images: images.filter(
      (im, i) => images.findIndex((other) => other.src === im.src) === i,
    ),
    answer,
    explanation: item.explanation || "",
    source: questionProvenanceLabels(item).join("; "),
  };
}
export function buildDeck(
  questions: SlideQuestion[],
  settings: SlideSettings,
  blanks: number[] = [],
): DeckSlide[] {
  if (!questions.length) throw Error("স্লাইডের জন্য অন্তত একটি প্রশ্ন বাছুন।");
  if (questions.length > 100)
    throw Error("একবারে সর্বোচ্চ ১০০টি প্রশ্ন দিয়ে স্লাইড তৈরি করুন।");
  const out: DeckSlide[] = [];
  for (const q of questions) {
    out.push({
      id: `${q.id}:question`,
      question: q,
      kind: settings.layout === "answer" ? "answer" : "question",
    });
    if (settings.answerSlide && settings.layout !== "answer")
      out.push({ id: `${q.id}:answer`, question: q, kind: "answer" });
  }
  // Blank locations refer to the base deck, not the mutable screen index.
  const base = [...out];
  out.length = 0;
  base.forEach((s, i) => {
    out.push(s);
    blanks
      .filter((x) => x === i)
      .forEach((_, j) =>
        out.push({ id: `blank:${s.id}:${j}`, question: null, kind: "blank" }),
      );
  });
  if (out.length > 250) throw Error("সর্বোচ্চ ২৫০টি স্লাইড রাখা যাবে।");
  return out;
}
export function defaultSlideBox(
  key: "text" | "stimulus" | "options" | "answer" | "image",
  q: SlideQuestion | null,
  settings: SlideSettings,
): SlideBox {
  const media = !!q && (q.images.length > 0 || !!q.stimulus),
    right =
      media || ["greenboard", "stack", "chalkgrid"].includes(settings.theme);
  if (key === "text") return { x: 3, y: 10, w: 94 };
  if (key === "stimulus") return { x: 3, y: 30, w: media ? 44 : 94 };
  if (key === "image")
    return {
      x: 5,
      y: q?.stimulus ? 48 : 32,
      w: Math.min(44, (40 * settings.imageScale) / 100),
    };
  if (key === "answer") return { x: 5, y: 35, w: 90 };
  return { x: right ? 52 : 5, y: 32, w: right ? 44 : 90 };
}
export function moveSlideBox(old: SlideBox, dx: number, dy: number): SlideBox {
  return {
    ...old,
    x: Math.max(0, Math.min(100 - old.w, old.x + dx)),
    y: Math.max(0, Math.min(95, old.y + dy)),
  };
}
