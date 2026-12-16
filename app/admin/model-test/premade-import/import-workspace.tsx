"use client";
import { useMemo, useRef, useState } from "react";
import { FileUp, Check, AlertCircle, Download } from "lucide-react";
import { MADRASA_ARABIC_PAPERS } from "@/lib/madrasa-arabic-model";
import { madrasaClassLabel } from "@/lib/madrasa-data";

const input =
  "w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-blue-500";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-royal px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";

type Preview = {
  category: string;
  subject: string;
  variant: string;
  title: string;
  minutes: number;
  totalMarks: number;
  itemCount: number;
  counts?: { MCQ: number; SHORT: number; CQ: number };
};

export default function PremadeModelImport() {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [arabicScope, setArabicScope] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const itemCount = useMemo(() => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.items) ? parsed.items.length : 0;
    } catch {
      return 0;
    }
  }, [raw]);

  async function call(body: Record<string, unknown>) {
    const res = await fetch("/api/admin/premade-models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
      signal: AbortSignal.timeout(180000),
    });
    const result = await res.json().catch(() => ({
      error: `সার্ভারের অনুরোধ সম্পন্ন হয়নি (HTTP ${res.status})।`,
    }));
    if (!res.ok) throw Error(result.error ?? "অনুরোধ সম্পন্ন হয়নি।");
    return result;
  }

  async function check() {
    setError("");
    setMessage("");
    setSaved(false);
    if (!raw.trim()) {
      setError("JSON ফাইল বা লেখা দিন।");
      return;
    }
    setBusy(true);
    try {
      const result = await call({ action: "check", raw });
      setPreview(result.preview as Preview);
      setMessage("JSON যাচাই সফল। নিচের বিভাগ দেখুন, তারপর সংরক্ষণ করুন।");
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : "JSON যাচাই হয়নি।");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setError("");
    setMessage("");
    if (!raw.trim()) {
      setError("JSON ফাইল বা লেখা দিন।");
      return;
    }
    setBusy(true);
    try {
      const result = await call({ action: "save", raw });
      setSaved(true);
      setMessage(`মডেল সংরক্ষিত (ID: ${result.id})। পুলে দেখা যাবে।`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "সংরক্ষণ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  function onFile(file: File) {
    if (file.size > 750000) {
      setError("ফাইলটি ৭৫০ KB-এর বেশি।");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRaw(String(reader.result ?? ""));
      setError("");
      setPreview(null);
      setSaved(false);
    };
    reader.onerror = () => setError("ফাইল পাওয়া যায়নি।");
    reader.readAsText(file);
  }

  async function loadTemplate(kind?: "arabic-mcq" | "arabic-written") {
    setError("");
    try {
      const scope = MADRASA_ARABIC_PAPERS[arabicScope];
      const query = kind
        ? `?kind=${kind}&category=${encodeURIComponent(scope.category)}&subject=${encodeURIComponent(scope.subject)}`
        : "";
      const res = await fetch(`/api/admin/premade-models/template${query}`, {
        credentials: "same-origin",
      });
      if (!res.ok) throw Error("Template পাওয়া যায়নি।");
      const text = await res.text();
      setRaw(text);
      setPreview(null);
      setSaved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Template লোড হয়নি।");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2">
          <FileUp size={18} />
          <span className="text-sm font-medium">JSON ফাইল ইউপলোড</span>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
            }}
          />
          <button type="button" className={button} onClick={() => fileRef.current?.click()}>
            বেছে নিন
          </button>
        </label>
        <button type="button" className={button} onClick={() => loadTemplate()}>
          <Download size={16} /> Template ডাউনলোড
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
        <span className="text-sm font-medium">মাদরাসা আরবি ready model template:</span>
        <select
          aria-label="আরবি শ্রেণি ও বিষয়"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
          value={arabicScope}
          onChange={(e) => setArabicScope(Number(e.target.value))}
        >
          {MADRASA_ARABIC_PAPERS.map((pair, index) => (
            <option key={`${pair.category}-${pair.subject}`} value={index}>
              {madrasaClassLabel(pair.category)} — {pair.subject}
            </option>
          ))}
        </select>
        <button type="button" className={button} onClick={() => loadTemplate("arabic-mcq")}>
          <Download size={16} /> MCQ template
        </button>
        <button type="button" className={button} onClick={() => loadTemplate("arabic-written")}>
          <Download size={16} /> লিখিত template
        </button>
        <span className="w-full text-xs text-slate-600">
          Template-এর উদাহরণ প্রশ্ন বদলে নিজের প্রশ্ন বসান। settings লাগবে না — category, subject, variant, title, minutes, totalMarks আর items দিলেই হবে। Import হলেই model live হবে, তাই সংরক্ষণের আগে যাচাইয়ের ফল দেখে নিন।
        </span>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          JSON বা লেখা পেস্ট করুন
        </span>
        <textarea
          aria-label="প্রস্তুত মডেল JSON"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setPreview(null);
            setSaved(false);
          }}
          rows={18}
          className={`${input} font-mono text-xs`}
          placeholder='{ "category": "SSC", "subject": "গণিত", "variant": "CQ", "title": "…", "minutes": 150, "totalMarks": 70, "items": [ … ], "settings": { … } }'
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={busy} onClick={check}>
          <Check size={16} /> JSON যাচাই করুন
        </button>
        <button type="button" className={primary} disabled={busy || !preview} onClick={save}>
          পুলে সংরক্ষণ করুন
        </button>
        <span className="text-xs text-slate-500">
          {itemCount > 0 ? `${itemCount}টি প্রশ্ন আছে` : ""}
        </span>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      {message && !error && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}

      {preview && (
        <section aria-label="যাচাই প্রতিবিদ্যা" className="space-y-3 rounded-xl bg-slate-50 p-4">
          <h2 className="font-semibold text-slate-900">যাচাই প্রতিবিদ্যা</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">শ্রেণি</dt>
              <dd className="font-medium">{preview.category}</dd>
            </div>
            <div>
              <dt className="text-slate-500">বিষয়</dt>
              <dd className="font-medium">{preview.subject}</dd>
            </div>
            <div>
              <dt className="text-slate-500">ধরন</dt>
              <dd className="font-medium">{preview.variant}</dd>
            </div>
            <div>
              <dt className="text-slate-500">শিরোনাম</dt>
              <dd className="font-medium">{preview.title}</dd>
            </div>
            <div>
              <dt className="text-slate-500">নম্বর</dt>
              <dd className="font-medium">{preview.totalMarks}</dd>
            </div>
            <div>
              <dt className="text-slate-500">সময়</dt>
              <dd className="font-medium">{preview.minutes} মিনিট</dd>
            </div>
            <div className="col-span-2 sm:col-span-3">
              <dt className="text-slate-500">প্রশ্ন সংখ্যা</dt>
              <dd className="font-medium">
                {preview.itemCount}টি
                {preview.counts
                  ? ` (MCQ ${preview.counts.MCQ}টি · সংক্ষিপ্ত ${preview.counts.SHORT}টি · সৃজনশীল ${preview.counts.CQ}টি)`
                  : ""}
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
