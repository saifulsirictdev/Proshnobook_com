"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FileText,
  Loader2,
  Monitor,
  Plus,
  X,
} from "lucide-react";
import {
  buildDeck,
  defaultSlideBox,
  defaultSlideSettings,
  slideDraftSchema,
  slideSettingsSchema,
  slideSize,
  slideThemes,
  type DeckSlide,
  type SlideDraft,
  type SlideEdit,
  type SlideQuestion,
  type SlideSettings,
} from "@/lib/question-slides";
import { SlideStage, slideOverflow, type BoxKey } from "./stage";
import {
  BoardInk,
  BoardSurface,
  BoardTools,
  useTeachingBoard,
} from "./teaching-board";
import type { BoardPoint } from "@/lib/teaching-board";
import {
  fitBoardScale,
  boardFullscreenElement,
  enterBoardFullscreen,
  exitBoardFullscreen,
} from "@/lib/board-fullscreen";
import "./slides.css";

export function ExportDialog({
  children,
  onClose,
  title,
  wide = false,
  busy = false,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
  wide?: boolean;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!,
      before = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`qe-dialog ${wide ? "qe-dialog-wide" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (ref.current?.classList.contains("qe-class-dialog")) {
          ref.current.dispatchEvent(new Event("qe-exit-class"));
          return;
        }
        if (!busy) onClose();
      }}
    >
      <header className="qe-dialog-heading">
        <div>
          <span>প্রশ্নবুক • প্রশ্নপত্র</span>
          <h2>{title}</h2>
        </div>
        <button
          className="qe-icon"
          disabled={busy}
          onClick={onClose}
          aria-label="ডাউনলোড উইন্ডো বন্ধ করুন"
        >
          <X size={22} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export default function QuestionDownloads({
  onClose,
  onPDF,
  authorize,
  questions,
  signature,
  paperRoot,
  title,
}: {
  onClose: () => void;
  onPDF: () => void;
  authorize: () => Promise<boolean>;
  questions: () => SlideQuestion[];
  signature: string;
  paperRoot: () => HTMLElement | null;
  title: string;
}) {
  const [slides, setSlides] = useState<SlideQuestion[] | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState("");
  const pending = useRef(false);
  async function act(kind: "slides" | "word") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!(await authorize()))
        throw Error(
          "ডাউনলোডের অনুমতি যাচাই হয়নি। মূল প্রশ্নপত্রের বার্তা দেখুন।",
        );
      if (kind === "slides") {
        const input = questions();
        buildDeck(input, defaultSlideSettings());
        setSlides(input);
      } else {
        const root = paperRoot();
        if (!root) throw Error("প্রশ্নপত্র প্রস্তুত হয়নি।");
        const { wordFromPaper, saveOfficeBlob, officeFilename } = await import(
          "@/lib/question-office-export"
        );
        const blob = await wordFromPaper(root, title, setProgress);
        saveOfficeBlob(blob, officeFilename(title, "docx"));
        setProgress("Word ফাইল ডাউনলোড হয়েছে।");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (slides)
    return (
      <SlideStudio
        key={signature}
        questions={slides}
        signature={signature}
        initialTitle={title}
        authorize={authorize}
        onClose={() => setSlides(null)}
      />
    );
  return (
    <ExportDialog
      title="কোন ফরম্যাটে ডাউনলোড করবেন?"
      onClose={onClose}
      busy={busy}
      wide
    >
      <div className="qe-dialog-body">
        <p>
          আপনার সম্পাদিত প্রশ্নপত্র থেকেই ফাইল তৈরি হবে। PDF-এর বর্তমান প্রিন্ট
          ব্যবস্থা অপরিবর্তিত।
        </p>
        {error && (
          <p className="qe-error" role="alert">
            {error}
          </p>
        )}
        <p className="qe-muted">
          Word-এ পৃষ্ঠা, কলাম, হেডার ও লেখার অবস্থান প্রিভিউ থেকে রাখা হয়।
          সাধারণ লেখা টেক্সট বক্সে সম্পাদনাযোগ্য; সূত্র, সারণি ও চিত্র গ্রাফিক্স
          হিসেবে থাকে। বড় সম্পাদনায় টেক্সট বক্সের মাপ/অবস্থান ঠিক করতে হতে পারে।
          Microsoft Word-এ সবচেয়ে ভালো মিলবে; অন্য অ্যাপে ফন্ট বা লাইন-ব্রেকে
          কিছু পার্থক্য হতে পারে।
        </p>
        <div className="qe-download-cards">
          <button disabled={busy} onClick={() => void act("word")}>
            <span className="qe-format-icon qe-icon-word">
              <FileText />
            </span>
            <strong>DOCX (Word)</strong>
            <small>পেজ ও কলামের বিন্যাসসহ সম্পাদনাযোগ্য লেখা</small>
          </button>
          <button disabled={busy} onClick={() => void act("slides")}>
            <span className="qe-format-icon qe-icon-slides">
              <Monitor />
            </span>
            <strong>স্লাইড</strong>
            <small>PowerPoint, ক্লাস প্রজেক্টর</small>
          </button>
          <button disabled={busy} onClick={onPDF}>
            <span className="qe-format-icon qe-icon-pdf">
              <FileText />
            </span>
            <strong>PDF</strong>
            <small>A4 প্রশ্নপত্র, প্রিন্টের জন্য</small>
          </button>
        </div>
        <p className="qe-muted">
          Word-এ মূল লেখা সম্পাদনাযোগ্য; সূত্র, সারণি ও চিত্র নির্ভুল রাখার জন্য
          ছবি হিসেবে থাকবে। Word-এর পৃষ্ঠা সাজানো PDF-এর মতো হুবহু নাও হতে পারে।
        </p>
        <p role="status">
          {busy ? (
            <>
              <Loader2 className="qe-spin" size={18} />{" "}
              {progress || "অনুমতি যাচাই হচ্ছে…"}
            </>
          ) : (
            progress
          )}
        </p>
      </div>
    </ExportDialog>
  );
}

function Choice<T extends string>({
  label,
  value,
  values,
  onChange,
}: {
  label: string;
  value: T;
  values: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="qe-fieldset">
      <legend>{label}</legend>
      <div className="qe-choice-row">
        {values.map(([v, label]) => (
          <button
            type="button"
            key={v}
            aria-pressed={value === v}
            className={value === v ? "qe-choice qe-selected" : "qe-choice"}
            onClick={() => onChange(v)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Choice
      label={label}
      value={value ? "yes" : "no"}
      values={[
        ["no", "না"],
        ["yes", "হ্যাঁ"],
      ]}
      onChange={(v) => onChange(v === "yes")}
    />
  );
}
function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) =>
          onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))
        }
      />
    </label>
  );
}
async function logoPng(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 2_000_000
  )
    throw Error("PNG, JPG বা WebP ছবি দিন; সর্বোচ্চ ২ MB।");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 16_000_000)
      throw Error("লোগোর পিক্সেল সংখ্যা বেশি। ছোট ছবি দিন।");
    const ratio = Math.min(
      1,
      512 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
function SlideStudio({
  questions,
  signature,
  initialTitle,
  authorize,
  onClose,
}: {
  questions: SlideQuestion[];
  signature: string;
  initialTitle: string;
  authorize: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [settings, setSettings] = useState<SlideSettings>(() => ({
      ...defaultSlideSettings(),
      title: initialTitle.slice(0, 160),
    })),
    [edits, setEdits] = useState<Record<string, SlideEdit>>({}),
    [blanks, setBlanks] = useState<number[]>([]);
  const [ready, setReady] = useState(false),
    [storageError, setStorageError] = useState(false),
    [step, setStep] = useState<"settings" | "preview">("settings"),
    [index, setIndex] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(""),
    [selected, setSelected] = useState<BoxKey>("text"),
    [textEdit, setTextEdit] = useState<Exclude<BoxKey, "image"> | null>(null),
    [capture, setCapture] = useState<DeckSlide | null>(null),
    [scale, setScale] = useState(0.5),
    [overflow, setOverflow] = useState(false);
  const board = useTeachingBoard(signature);
  const [classMode, setClassMode] = useState(false),
    [clearInk, setClearInk] = useState(false),
    [inkText, setInkText] = useState<{
      point: BoardPoint;
      slideId: string;
    } | null>(null),
    [inkTextValue, setInkTextValue] = useState("");
  const preview = useRef<HTMLDivElement>(null),
    captureRef = useRef<HTMLDivElement>(null),
    exporting = useRef(false),
    alive = useRef(true);
  const key = `qb:slides:${signature}`;
  useEffect(() => {
    alive.current = true;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = slideDraftSchema.safeParse(JSON.parse(raw));
        if (parsed.success && parsed.data.signature === signature) {
          buildDeck(questions, parsed.data.settings, parsed.data.blanks);
          setSettings(parsed.data.settings);
          setEdits(parsed.data.edits);
          setBlanks(parsed.data.blanks);
        }
      }
    } catch {
      setStorageError(true);
    }
    setReady(true);
    return () => {
      alive.current = false;
    };
  }, [key, signature]);
  useEffect(() => {
    if (!ready) return;
    try {
      const draft: SlideDraft = {
        version: 1,
        signature,
        settings,
        edits,
        blanks,
      };
      localStorage.setItem(key, JSON.stringify(slideDraftSchema.parse(draft)));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [ready, key, signature, settings, edits, blanks]);
  const deck = buildDeck(questions, settings, blanks),
    at = Math.min(index, deck.length - 1),
    current = deck[at],
    size = slideSize(settings.ratio);
  function update(patch: Partial<SlideSettings>) {
    if (exporting.current) return;
    try {
      const next = slideSettingsSchema.parse({ ...settings, ...patch });
      buildDeck(questions, next, blanks);
      setSettings(next);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function changeEdit(patch: Partial<SlideEdit>) {
    if (exporting.current) return;
    setEdits((all) => ({
      ...all,
      [current.id]: { ...all[current.id], ...patch },
    }));
  }
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    const resize = new ResizeObserver(() =>
      setScale(
        fitBoardScale(
          el.clientWidth,
          el.clientHeight,
          size.width,
          size.height,
          classMode,
        ),
      ),
    );
    resize.observe(el);
    return () => resize.disconnect();
  }, [step, size.width, size.height, classMode]);
  useEffect(() => {
    if (step !== "preview") return;
    const t = setTimeout(() => {
      const canvas = preview.current?.querySelector<HTMLElement>(
        "[data-slide-canvas]",
      );
      if (canvas) setOverflow(!!slideOverflow(canvas));
    }, 300);
    return () => clearTimeout(t);
  }, [step, current.id, settings, edits]);
  useEffect(() => {
    const dialog = preview.current?.closest("dialog");
    dialog?.classList.toggle("qe-class-dialog", classMode);
    const exit = () => {
      if (!boardFullscreenElement(document)) setClassMode(false);
    };
    document.addEventListener("fullscreenchange", exit);
    document.addEventListener("webkitfullscreenchange", exit);
    const fallbackExit = () => {
      setClassMode(false);
      void exitBoardFullscreen(document);
    };
    dialog?.addEventListener("qe-exit-class", fallbackExit);
    return () => {
      dialog?.removeEventListener("qe-exit-class", fallbackExit);
      dialog?.classList.remove("qe-class-dialog");
      document.removeEventListener("fullscreenchange", exit);
      document.removeEventListener("webkitfullscreenchange", exit);
    };
  }, [classMode]);
  useEffect(
    () => () => {
      void exitBoardFullscreen(document);
    },
    [],
  );
  async function toggleClassMode() {
    if (classMode) {
      setClassMode(false);
      await exitBoardFullscreen(document);
      return;
    }
    setClassMode(true);
    // Must run directly from the activation tap, before awaiting anything.
    await enterBoardFullscreen(document);
  }
  function baseIndex() {
    const base = buildDeck(questions, settings);
    return Math.max(
      0,
      base.findIndex(
        (s) =>
          s.id ===
          (current.kind === "blank"
            ? deck
                .slice(0, at)
                .reverse()
                .find((s) => s.kind !== "blank")?.id
            : current.id),
      ),
    );
  }
  async function download() {
    if (exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setError("");
    try {
      if (!(await authorize()))
        throw Error(
          "ডাউনলোডের অনুমতি যাচাই হয়নি। মূল প্রশ্নপত্রে ফিরে আবার চেষ্টা করুন।",
        );
      const { toPng, getFontEmbedCSS } = await import("html-to-image"),
        images: { png: string; description: string }[] = [];
      let fontEmbedCSS: string | undefined;
      let bytes = 0;
      for (let i = 0; i < deck.length; i++) {
        setProgress(`স্লাইড ${i + 1}/${deck.length} তৈরি হচ্ছে…`);
        setCapture(deck[i]);
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        );
        const canvas = captureRef.current?.querySelector<HTMLElement>(
          "[data-slide-canvas]",
        );
        if (!canvas || !alive.current) throw Error("স্লাইড প্রস্তুত হয়নি।");
        await document.fonts.ready;
        await Promise.all(
          Array.from(canvas.querySelectorAll("img")).map(async (img) => {
            await img.decode();
            if (!img.naturalWidth) throw Error("একটি চিত্র লোড হয়নি।");
          }),
        );
        const issue = slideOverflow(canvas);
        if (issue)
          throw Error(
            `স্লাইড ${i + 1}-এর লেখা/ছবি জায়গার বাইরে গেছে। ফন্ট/ছবি ছোট করুন বা সরিয়ে ঠিক করুন; কেটে ডাউনলোড করা হয়নি।`,
          );
        if (fontEmbedCSS === undefined)
          fontEmbedCSS = await getFontEmbedCSS(canvas);
        const png = await toPng(canvas, {
          pixelRatio: 1.5,
          fontEmbedCSS,
          cacheBust: false,
        });
        bytes += png.length;
        if (bytes > 100_000_000)
          throw Error(
            "প্রেজেন্টেশন বড় হয়েছে। কম প্রশ্ন নিয়ে ভাগ করে ডাউনলোড করুন।",
          );
        images.push({
          png,
          description: deck[i].question?.text || "লেখার ফাঁকা স্লাইড",
        });
      }
      setProgress("PPTX ফাইল গুছানো হচ্ছে…");
      const { packagePresentation, saveOfficeBlob, officeFilename } =
        await import("@/lib/question-office-export");
      const blob = await packagePresentation(
        settings.title,
        settings.ratio,
        images,
      );
      saveOfficeBlob(blob, officeFilename(settings.title, "pptx"));
      setProgress("PPTX ডাউনলোড হয়েছে।");
    } catch (e) {
      setError((e as Error).message);
      setProgress("");
    } finally {
      setCapture(null);
      exporting.current = false;
      setBusy(false);
    }
  }
  return (
    <ExportDialog
      title={
        step === "settings"
          ? "স্লাইড, প্রতি স্লাইডে একটি প্রশ্ন"
          : "স্লাইড রিভিউ ও সাজানো"
      }
      onClose={onClose}
      busy={busy}
      wide
    >
      <div className="qe-dialog-body qe-studio">
        <nav className="qe-steps" aria-label="স্লাইড তৈরির ধাপ">
          <span>✓ প্রশ্ন বাছাই</span>
          <span className={step === "settings" ? "qe-step-active" : ""}>
            ১ · ডিজাইন
          </span>
          <span className={step === "preview" ? "qe-step-active" : ""}>
            ২ · রিভিউ ও ডাউনলোড
          </span>
        </nav>
        {storageError && (
          <p className="qe-error" role="status">
            ব্রাউজারে স্লাইডের সেটিংস সেভ হয়নি। ট্যাব বন্ধের আগে ফাইল ডাউনলোড
            করুন।
          </p>
        )}
        {error && (
          <p className="qe-error" role="alert">
            {error}
          </p>
        )}
        {!ready ? (
          <p>সেটিংস লোড হচ্ছে…</p>
        ) : step === "settings" ? (
          <>
            <section className="qe-panel">
              <h3>
                <Monitor size={20} /> স্লাইডের সেটিংস
              </h3>
              <p className="qe-muted">
                আপনার প্রশ্নপত্র অপরিবর্তিত থাকবে। শুধু প্রেজেন্টেশনের জন্য
                নিচের পরিবর্তন।
              </p>
              <Choice
                label="স্লাইডের মাপ (স্ক্রিন/প্রজেক্টরের সঙ্গে মিলিয়ে নিন)"
                value={settings.ratio}
                values={[
                  ["16:9", "১৬:৯ · সাধারণ TV/প্রজেক্টর"],
                  ["16:10", "১৬:১০ · কিছু স্মার্ট বোর্ড"],
                  ["4:3", "৪:৩ · পুরোনো প্রজেক্টর"],
                ]}
                onChange={(ratio) => update({ ratio })}
              />
              <div className="qe-form-grid">
                <label>
                  প্রেজেন্টেশনের নাম
                  <input
                    maxLength={160}
                    value={settings.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                </label>
                <NumberField
                  label="প্রশ্নের লেখার মাপ"
                  value={settings.fontSize}
                  min={16}
                  max={64}
                  onChange={(fontSize) => update({ fontSize })}
                />
              </div>
              <Toggle
                label="প্রথম স্লাইডে প্রেজেন্টেশনের নাম দেখান"
                value={settings.firstTitle}
                onChange={(firstTitle) => update({ firstTitle })}
              />
              <Toggle
                label="উদ্দীপক, অপশন ও উত্তরের আলাদা মাপ"
                value={settings.separateSizes}
                onChange={(separateSizes) => update({ separateSizes })}
              />
              {settings.separateSizes && (
                <div className="qe-form-grid">
                  <NumberField
                    label="উৎসের মাপ"
                    value={settings.sourceSize}
                    min={12}
                    max={64}
                    onChange={(sourceSize) => update({ sourceSize })}
                  />
                  <NumberField
                    label="উদ্দীপকের মাপ"
                    value={settings.stemSize}
                    min={12}
                    max={64}
                    onChange={(stemSize) => update({ stemSize })}
                  />
                  <NumberField
                    label="অপশনের মাপ"
                    value={settings.optionSize}
                    min={12}
                    max={64}
                    onChange={(optionSize) => update({ optionSize })}
                  />
                  <NumberField
                    label="উত্তর/ব্যাখ্যার মাপ"
                    value={settings.answerSize}
                    min={12}
                    max={64}
                    onChange={(answerSize) => update({ answerSize })}
                  />
                </div>
              )}
              <NumberField
                label="ছবির আকার (%)"
                value={settings.imageScale}
                min={30}
                max={160}
                onChange={(imageScale) => update({ imageScale })}
              />
              <Choice
                label="স্লাইডের ধরন"
                value={settings.layout}
                values={[
                  ["question", "প্রশ্ন (উত্তর ছাড়া)"],
                  ["highlight", "উত্তরসহ প্রশ্ন (সঠিকটি সবুজ)"],
                  ["answer", "শুধু উত্তর"],
                  ["workspace", "প্রশ্ন ও লেখার জায়গা"],
                ]}
                onChange={(layout) => update({ layout })}
              />
              <Toggle
                label="MCQ-র অপশন ও CQ উপপ্রশ্ন দেখাবেন?"
                value={settings.options}
                onChange={(options) => update({ options })}
              />
              <Toggle
                label="MCQ অপশনে ক/খ/গ/ঘ লেবেল"
                value={settings.optionLabels}
                onChange={(optionLabels) => update({ optionLabels })}
              />
              <Toggle
                label="প্রতিটি প্রশ্নের পরে আলাদা উত্তর স্লাইড"
                value={settings.answerSlide}
                onChange={(answerSlide) => update({ answerSlide })}
              />
              <div className="qe-form-grid">
                <Toggle
                  label="উত্তরের সঙ্গে ব্যাখ্যা"
                  value={settings.explanation}
                  onChange={(explanation) => update({ explanation })}
                />
                <Toggle
                  label="যাচাইকৃত বোর্ড/সাল দেখাবেন?"
                  value={settings.source}
                  onChange={(source) => update({ source })}
                />
                <Choice
                  label="সেটের লেবেল"
                  value={settings.set}
                  values={[
                    ["ক", "ক"],
                    ["খ", "খ"],
                    ["গ", "গ"],
                    ["ঘ", "ঘ"],
                  ]}
                  onChange={(set) => update({ set })}
                />
              </div>
              <p className="qe-muted">
                সেটের লেবেল শুধু প্রদর্শনের জন্য। প্রশ্ন ও সঠিক উত্তরের ক্রম মূল
                প্রশ্নপত্রের মতোই থাকবে। উৎস না থাকলে বোর্ড/সাল বানিয়ে দেখানো
                হবে না।
              </p>
              <div className="qe-form-grid">
                <label>
                  হেডার (প্রতি স্লাইডের উপরে)
                  <input
                    maxLength={160}
                    placeholder="যেমন: প্রতিষ্ঠানের নাম"
                    value={settings.header}
                    onChange={(e) => update({ header: e.target.value })}
                  />
                </label>
                <label>
                  ফুটার (প্রতি স্লাইডের নিচে)
                  <input
                    maxLength={160}
                    placeholder="যেমন: শিক্ষকের নাম"
                    value={settings.footer}
                    onChange={(e) => update({ footer: e.target.value })}
                  />
                </label>
              </div>
              <Choice
                label="স্লাইডের ফন্ট"
                value={settings.font}
                values={[
                  ["kalpurush", "কালপুরুষ"],
                  ["hind", "হিন্দ শিলিগুড়ি"],
                  ["anek", "অনেক বাংলা"],
                  ["serif", "Serif"],
                ]}
                onChange={(font) => update({ font })}
              />
            </section>
            <section className="qe-panel">
              <h3>নিজের লোগো (প্রতি স্লাইডে)</h3>
              <p className="qe-muted">
                PNG, JPG বা WebP · সর্বোচ্চ ২ MB · ছবিটি স্লাইড ফাইলেই যুক্ত
                হবে।
              </p>
              <input
                aria-label="লোগোর ছবি বাছুন"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    try {
                      update({ logo: await logoPng(file) });
                    } catch (e) {
                      setError((e as Error).message);
                    }
                }}
              />
              {settings.logo && (
                <div className="qe-logo-preview">
                  <img src={settings.logo} alt="বাছাই করা লোগো" />
                  <button
                    className="qe-btn"
                    onClick={() => update({ logo: "" })}
                  >
                    লোগো সরান
                  </button>
                </div>
              )}
            </section>
            <section className="qe-panel">
              <h3>স্লাইডের নকশা বেছে নিন</h3>
              <div className="qe-theme-grid">
                {slideThemes.map((t) => (
                  <button
                    key={t.id}
                    className={`qe-theme-card ${settings.theme === t.id ? "qe-selected" : ""}`}
                    aria-pressed={settings.theme === t.id}
                    onClick={() => update({ theme: t.id })}
                  >
                    <div
                      className={`qe-theme-sample ${t.grid ? "qe-slide-grid" : ""}`}
                      style={{
                        backgroundColor: t.bg,
                        color: t.fg,
                        borderColor: t.accent,
                      }}
                    >
                      <b>১. নিচের কোনটি সঠিক উত্তর?</b>
                      <div>
                        {["ক", "খ", "গ", "ঘ"].map((x, i) => (
                          <span key={x} style={{ background: t.panel }}>
                            {x} · {i + 1} মিটার
                          </span>
                        ))}
                      </div>
                      {t.grid && <small>লেখার জায়গা</small>}
                    </div>
                    <strong>
                      {settings.theme === t.id ? "● " : ""}
                      {t.name}
                      {t.id === "brand" && <small> আপনার সাইটের রং</small>}
                    </strong>
                  </button>
                ))}
              </div>
            </section>
            <div className="qe-actions">
              <button className="qe-btn" onClick={onClose}>
                <ArrowLeft size={18} /> ফরম্যাটে ফিরে যান
              </button>
              <button
                className="qe-btn qe-primary"
                onClick={() => {
                  setIndex(0);
                  setStep("preview");
                }}
              >
                ডিজাইন শেষ, রিভিউ দেখুন <ArrowRight size={18} />
              </button>
            </div>
          </>
        ) : (
          <>
            <section className="qe-panel qe-board-panel">
              <div className="qe-preview-heading">
                <h3>
                  রিভিউ ও সাজানো ·{" "}
                  {slideThemes.find((t) => t.id === settings.theme)?.name}
                </h3>
                <button
                  className="qe-btn"
                  disabled={busy}
                  onClick={() => setStep("settings")}
                >
                  ডিজাইন বদলান
                </button>
              </div>
              <div className="qe-preview-tools">
                <button
                  className="qe-btn"
                  disabled={busy || settings.fontSize <= 16}
                  onClick={() =>
                    update({ fontSize: Math.max(16, settings.fontSize - 2) })
                  }
                >
                  A−
                </button>
                <span>লেখা: {settings.fontSize}</span>
                <button
                  className="qe-btn"
                  disabled={busy || settings.fontSize >= 64}
                  onClick={() =>
                    update({ fontSize: Math.min(64, settings.fontSize + 2) })
                  }
                >
                  A+
                </button>
                <Toggle
                  label="আলাদা মাপ"
                  value={settings.separateSizes}
                  onChange={(separateSizes) => update({ separateSizes })}
                />
                <NumberField
                  label="ছবির আকার (%)"
                  value={settings.imageScale}
                  min={30}
                  max={160}
                  onChange={(imageScale) => update({ imageScale })}
                />
              </div>
              <p className="qe-muted">
                লেখায় ক্লিক করে বদলান; লেখা/ছবি টেনে সরান। Tab দিয়ে অংশ বেছে তীর
                চিহ্নেও সরাতে পারবেন (Shift = দ্রুত)। এগুলো শুধু স্লাইডের
                সম্পাদনা, প্রশ্নব্যাংক বদলাবে না।
              </p>
              {overflow && (
                <p role="status" className="qe-error">
                  লেখা/ছবি স্লাইডের বাইরে যেতে পারে। ছোট করুন বা সরান। ডাউনলোডে
                  প্রতিটি স্লাইড আবার যাচাই হবে।
                </p>
              )}
              <BoardTools
                key={classMode ? "class-tools" : "editor-tools"}
                board={board}
                id={current.id}
                busy={busy}
                classMode={classMode}
                onClassMode={() => void toggleClassMode()}
                onClear={() => setClearInk(true)}
              />
              {board.error && (
                <p role="status" className="qe-error">
                  {board.error}
                </p>
              )}
              <div
                ref={preview}
                className="qe-preview-width"
                style={{ height: classMode ? undefined : size.height * scale }}
              >
                <div
                  style={{
                    width: size.width,
                    height: size.height,
                    position: classMode ? "absolute" : undefined,
                    left: classMode ? "50%" : undefined,
                    top: classMode ? "50%" : undefined,
                    transform: classMode
                      ? `translate(-50%, -50%) scale(${scale})`
                      : `scale(${scale})`,
                    transformOrigin: classMode ? "center" : "top left",
                  }}
                >
                  <SlideStage
                    slide={current}
                    settings={settings}
                    edit={edits[current.id]}
                    selected={selected}
                    overlay={
                      <BoardSurface
                        key={current.id + ":" + board.tool}
                        marks={board.slides[current.id] ?? []}
                        tool={busy ? "select" : board.tool}
                        color={board.color}
                        width={board.width}
                        slideWidth={size.width}
                        slideHeight={size.height}
                        onChange={(marks) => {
                          if (!busy) board.edit(current.id, marks);
                        }}
                        onText={(point) => {
                          setInkText({ point, slideId: current.id });
                          setInkTextValue("");
                        }}
                      />
                    }
                    onSelect={setSelected}
                    onBox={
                      busy || board.tool !== "select"
                        ? undefined
                        : (k, b) =>
                            changeEdit({
                              boxes: { ...edits[current.id]?.boxes, [k]: b },
                            })
                    }
                    onText={
                      busy || board.tool !== "select" ? undefined : setTextEdit
                    }
                  />
                </div>
              </div>
              <div className="qe-slide-nav">
                <button
                  className="qe-btn"
                  disabled={busy || at === 0}
                  onClick={() => setIndex(at - 1)}
                >
                  ← আগের
                </button>
                <span>
                  স্লাইড {(at + 1).toLocaleString("bn-BD")} /{" "}
                  {deck.length.toLocaleString("bn-BD")}
                </span>
                <button
                  className="qe-btn"
                  disabled={busy || at === deck.length - 1}
                  onClick={() => setIndex(at + 1)}
                >
                  পরের →
                </button>
              </div>
              <div className="qe-actions">
                <button
                  className="qe-btn"
                  disabled={busy || deck.length >= 250 || blanks.length >= 100}
                  onClick={() => {
                    setBlanks((v) => [...v, baseIndex()]);
                    setIndex(at + 1);
                  }}
                >
                  <Plus size={18} /> এর পরে ফাঁকা স্লাইড
                </button>
                {current.kind === "blank" && (
                  <button
                    className="qe-btn"
                    disabled={busy}
                    onClick={() => {
                      const b = baseIndex();
                      setBlanks((v) => {
                        const i = v.lastIndexOf(b);
                        return v.filter((_, j) => j !== i);
                      });
                      setIndex(Math.max(0, at - 1));
                    }}
                  >
                    এই ফাঁকা স্লাইড সরান
                  </button>
                )}
                <button
                  className="qe-btn"
                  disabled={busy || !edits[current.id]}
                  onClick={() =>
                    setEdits((all) => {
                      const next = { ...all };
                      delete next[current.id];
                      return next;
                    })
                  }
                >
                  এই স্লাইডের সম্পাদনা রিসেট
                </button>
              </div>
              <details className="qe-position-controls">
                <summary>শুধু এই স্লাইডের লোগো</summary>
                <label>
                  এই স্লাইডের লোগোর ছবি
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        changeEdit({ logo: await logoPng(file) });
                      } catch (err) {
                        setError((err as Error).message);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  className="qe-btn"
                  disabled={busy}
                  onClick={() => changeEdit({ logo: "" })}
                >
                  এই স্লাইডের লোগো সরান
                </button>
              </details>
              {current.question && (
                <details className="qe-position-controls">
                  <summary>নির্বাচিত অংশের মাপ ও অবস্থান</summary>
                  <p>{selected} · শতাংশে অবস্থান</p>
                  <div className="qe-form-grid">
                    {(["x", "y", "w"] as const).map((k) => {
                      const box =
                        edits[current.id]?.boxes?.[selected] ??
                        defaultSlideBox(selected, current.question, settings);
                      return (
                        <NumberField
                          key={k}
                          label={
                            k === "x"
                              ? "বাম থেকে (%)"
                              : k === "y"
                                ? "উপর থেকে (%)"
                                : "প্রস্থ (%)"
                          }
                          value={Math.round(box[k])}
                          min={k === "w" ? 5 : 0}
                          max={
                            k === "w"
                              ? Math.min(96, 100 - box.x)
                              : k === "x"
                                ? 100 - box.w
                                : 95
                          }
                          onChange={(v) =>
                            changeEdit({
                              boxes: {
                                ...edits[current.id]?.boxes,
                                [selected]: { ...box, [k]: v },
                              },
                            })
                          }
                        />
                      );
                    })}
                  </div>
                </details>
              )}
            </section>
            <section className="qe-panel">
              <h3>
                <Download size={20} /> স্লাইড ডাউনলোড
              </h3>
              <p>
                বাংলা ফন্ট, সূত্র ও চিত্র একই রাখার জন্য PPTX-এ প্রতিটি স্লাইড
                উচ্চমানের ছবি হিসেবে থাকবে। PowerPoint-এ আলাদা লেখা
                সম্পাদনাযোগ্য নয়; এই রিভিউতে লেখা বদলে আবার ডাউনলোড করুন।
              </p>
              <label className="qe-ink-export">
                <input
                  type="checkbox"
                  checked={board.includeInk}
                  disabled={busy}
                  onChange={(e) => board.setIncludeInk(e.target.checked)}
                />{" "}
                PPTX-এ বোর্ডের লেখা–আঁকা রাখুন
              </label>
              <button
                className="qe-btn qe-primary"
                disabled={busy}
                onClick={() => void download()}
              >
                {busy ? (
                  <Loader2 className="qe-spin" size={18} />
                ) : (
                  <Download size={18} />
                )}{" "}
                স্লাইড (PPTX) ডাউনলোড
              </button>
              <p role="status">{progress}</p>
            </section>
          </>
        )}
        {capture && (
          <div className="qe-capture" ref={captureRef} aria-hidden="true">
            <SlideStage
              slide={capture}
              settings={settings}
              edit={edits[capture.id]}
              overlay={
                board.includeInk ? (
                  <BoardInk
                    marks={board.slides[capture.id] ?? []}
                    width={size.width}
                    height={size.height}
                  />
                ) : undefined
              }
            />
          </div>
        )}
        {clearInk && (
          <ExportDialog
            title="এই স্লাইডের আঁকা মুছবেন?"
            onClose={() => setClearInk(false)}
          >
            <div className="qe-dialog-body">
              <p>
                শুধু বোর্ডে লেখা ও আঁকা মুছবে। মূল প্রশ্ন, ছবি ও অপশন বদলাবে না।
                Undo দিয়ে ফেরানো যাবে।
              </p>
              <div className="qe-actions">
                <button className="qe-btn" onClick={() => setClearInk(false)}>
                  বাতিল
                </button>
                <button
                  className="qe-btn qe-primary"
                  onClick={() => {
                    board.edit(current.id, []);
                    setClearInk(false);
                  }}
                >
                  হ্যাঁ, আঁকা মুছুন
                </button>
              </div>
            </div>
          </ExportDialog>
        )}
        {inkText && (
          <ExportDialog
            title="বোর্ডে টেক্সট লিখুন"
            onClose={() => setInkText(null)}
          >
            <form
              className="qe-dialog-body"
              onSubmit={(e) => {
                e.preventDefault();
                if (!inkTextValue.trim()) return;
                board.edit(inkText.slideId, [
                  ...(board.slides[inkText.slideId] ?? []),
                  {
                    id: `text-${Date.now()}`,
                    tool: "text",
                    points: [inkText.point],
                    color: board.color,
                    width: board.width,
                    text: inkTextValue.trim(),
                  },
                ]);
                setInkText(null);
              }}
            >
              <label>
                বাংলা / English লেখা
                <textarea
                  autoFocus
                  rows={4}
                  maxLength={500}
                  value={inkTextValue}
                  onChange={(e) => setInkTextValue(e.target.value)}
                />
              </label>
              <p className="qe-muted">
                লেখা নির্বাচিত স্থানে বসবে। ফন্টের মাপ কলমের পুরুত্বের সঙ্গে
                বদলাবে।
              </p>
              <div className="qe-actions">
                <button
                  type="button"
                  className="qe-btn"
                  onClick={() => setInkText(null)}
                >
                  বাতিল
                </button>
                <button
                  className="qe-btn qe-primary"
                  disabled={!inkTextValue.trim()}
                >
                  বোর্ডে রাখুন
                </button>
              </div>
            </form>
          </ExportDialog>
        )}
        {textEdit && current.question && (
          <SlideTextEditor
            slide={current}
            edit={edits[current.id] || {}}
            field={textEdit}
            onClose={() => setTextEdit(null)}
            onSave={(patch) => {
              changeEdit(patch);
              setTextEdit(null);
            }}
          />
        )}
      </div>
    </ExportDialog>
  );
}
function SlideTextEditor({
  slide,
  edit,
  field,
  onClose,
  onSave,
}: {
  slide: DeckSlide;
  edit: SlideEdit;
  field: Exclude<BoxKey, "image">;
  onClose: () => void;
  onSave: (v: Partial<SlideEdit>) => void;
}) {
  const q = slide.question!;
  const [value, setValue] = useState(
      edit[field as "text"] ?? q[field as "text"] ?? "",
    ),
    [options, setOptions] = useState<Record<string, string>>(
      Object.fromEntries(
        (q.options.length ? q.options : q.parts).map((o) => [
          o.key,
          edit.options?.[o.key] ?? o.text,
        ]),
      ),
    );
  return (
    <ExportDialog title="শুধু এই স্লাইডের লেখা সম্পাদনা" onClose={onClose}>
      <form
        className="qe-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(field === "options" ? { options } : { [field]: value });
        }}
      >
        <p className="qe-muted">
          সূত্রের $...$ ও সারণির কাঠামো অক্ষত রাখুন। প্রশ্নব্যাংকের মূল প্রশ্ন
          বদলাবে না।
        </p>
        {field === "options" ? (
          Object.entries(options).map(([k, v]) => (
            <label key={k}>
              অপশন / উপপ্রশ্ন {k}
              <textarea
                required
                maxLength={10000}
                value={v}
                onChange={(e) =>
                  setOptions((v) => ({ ...v, [k]: e.target.value }))
                }
              />
            </label>
          ))
        ) : (
          <label>
            লেখা
            <textarea
              autoFocus
              rows={8}
              maxLength={18000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        <div className="qe-actions">
          <button type="button" className="qe-btn" onClick={onClose}>
            বাতিল
          </button>
          <button className="qe-btn qe-primary">
            <Check size={18} /> পরিবর্তন রাখুন
          </button>
        </div>
      </form>
    </ExportDialog>
  );
}
