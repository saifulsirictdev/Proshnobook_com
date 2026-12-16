"use client";
import { useRef, useState } from "react";
import {
  arabicImportPaperConfig,
  arabicImportPaperKeys,
  arabicSectionImportTemplate,
  type ArabicImportPaper,
} from "@/lib/arabic-section-import";

type CheckResult = {
  paper: ArabicImportPaper;
  category?: string;
  subject: string;
  eligibleItems?: number;
  noteItems?: number;
  counts: Record<string, number>;
  total: number;
  importable: number;
  newItems?: number;
  updates?: { index: number; topic: string }[];
  duplicates: { index: number; topic: string }[];
  errors: string[];
};
type ImportResult = {
  imported: number;
  updated?: number;
  skipped: number;
  failed: number;
  results: {
    index: number;
    topic: string;
    status: "imported" | "updated" | "skipped" | "failed";
    error?: string;
  }[];
};

function sectionLabels(
  paper: ArabicImportPaper,
  category: string,
): [string, string][] {
  const config = arabicImportPaperConfig(paper, category);
  return arabicImportPaperKeys(paper, category).map((key, i) => [
    key,
    config.sections[i].topic,
  ]);
}

export default function ArabicSectionImportWorkspace() {
  const [paper, setPaper] = useState<ArabicImportPaper>("1st");
  const [category, setCategory] = useState("Madrasa class_8");
  const [json, setJson] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function downloadTemplate() {
    const blob = new Blob([arabicSectionImportTemplate(paper, category)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `arabic-${paper}-${category === "Madrasa class_9_10" ? "9-10" : "6-8"}-section-template.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) {
      setMessage("JSON ফাইল সর্বোচ্চ ২ MB।");
      return;
    }
    setJson(await file.text());
    setCheck(null);
    setResult(null);
    setMessage("");
  }

  async function call(action: "check" | "import") {
    setBusy(action);
    setMessage("");
    try {
      const res = await fetch("/api/admin/arabic-section-import", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, json, category }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "সমস্যা হয়েছে।");
      if (action === "check") {
        setCheck(data as CheckResult);
        setResult(null);
      } else {
        setResult(data as ImportResult);
        setCheck(null);
        setMessage(
          `Import শেষ: ${data.imported}টা যোগ হয়েছে (approved, live), ${data.updated ?? 0}টা update হয়েছে (আগের প্রশ্নই ঠিক করা হয়েছে), ${data.skipped}টা বাদ (আগেই ছিল), ${data.failed}টা ব্যর্থ।`,
        );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "সমস্যা হয়েছে।");
    } finally {
      setBusy("");
    }
  }

  const canImport =
    !!check && check.errors.length === 0 && check.importable > 0 && !busy;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-700">কোন শ্রেণি?</span>
        {(
          [
            ["Madrasa class_6", "দাখিল ৬ষ্ঠ শ্রেণি"],
            ["Madrasa class_7", "দাখিল ৭ম শ্রেণি"],
            ["Madrasa class_8", "দাখিল ৮ম শ্রেণি"],
            ["Madrasa class_9_10", "দাখিল ৯ম-১০ম শ্রেণি"],
          ] as [string, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={category === value}
            onClick={() => {
              setCategory(value);
              // দাখিল ৯-১০ section import is আরবি ১ম পত্র only.
              if (value === "Madrasa class_9_10") setPaper("1st");
              setCheck(null);
              setResult(null);
            }}
            className={
              category === value
                ? "rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white"
                : "rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-700">কোন পত্র?</span>
        {(
          (category === "Madrasa class_9_10"
            ? [["1st", "আরবি ১ম পত্র"]]
            : [
                ["1st", "আরবি ১ম পত্র"],
                ["2nd", "আরবি ২য় পত্র"],
              ]) as [ArabicImportPaper, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={paper === value}
            onClick={() => {
              setPaper(value);
              setCheck(null);
              setResult(null);
            }}
            className={
              paper === value
                ? "rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white"
                : "rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {category === "Madrasa class_6" ? "দাখিল ৬ষ্ঠ" : category === "Madrasa class_7" ? "দাখিল ৭ম" : category === "Madrasa class_9_10" ? "দাখিল ৯ম-১০ম" : "দাখিল ৮ম"} শ্রেণির {arabicImportPaperConfig(paper, category).shortSubject}-এর{" "}
        {arabicImportPaperConfig(paper, category).sections.length} section-এর প্রশ্ন
        JSON দিয়ে একসঙ্গে import করুন। প্রতিটা item-এ <b>section</b> (
        {arabicImportPaperKeys(paper, category).join(" / ")}), <b>question</b> (পুরো
        section-এর প্রশ্ন) আর <b>answer</b> (পুরো উত্তর) থাকবে। এক
        section-এ অনেক item বা শুধু এক section-এর ফাইলও চলবে। JSON-এর{" "}
        <b>subject</b>/<b>paper</b> অনুযায়ী পত্র ঠিক হবে — যাচাইয়ের ফলে
        পত্রের নাম দেখা যাবে।{" "}
        Note-এর একক প্রশ্ন হলে item-এ <b>"autoModelEligible": false</b> দিন —
        সেগুলো শুধু Chapter থেকে বাছাইয়ে আসবে, Auto Model-এ নয়; পুরো
        section-এর item-এ true দিন বা ঘরটি বাদ দিন।{" "}
        <b>Import হলেই প্রশ্ন approved হয়ে live হবে</b> এবং eligible item
        Auto Model-এ আসবে।
        উত্তর ছাত্রদের প্রশ্নপত্রে দেখা যাবে না — শুধু উত্তরসহ (qa/ans) format-এ
        আসবে।
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadTemplate}
          className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700"
        >
          JSON template download
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
        >
          .json ফাইল বাছুন
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>

      <label className="block text-sm font-semibold text-slate-700">
        JSON এখানে paste করুন
        <textarea
          value={json}
          onChange={(e) => {
            setJson(e.target.value);
            setCheck(null);
            setResult(null);
          }}
          rows={14}
          dir="auto"
          placeholder={`{"category":"${category}","paper":"${paper}","items":[{"section":"${arabicImportPaperKeys(paper, category)[0]}","autoModelEligible":true,"question":"...","answer":"..."}]}`}
          className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-sm"
        />
      </label>

      {message && (
        <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm">
          {message}
        </p>
      )}

      {check && (
        <div className="rounded-xl border border-slate-200 p-3 text-sm">
          <p className="font-semibold">
            যাচাইয়ের ফল — {check.subject}
          </p>
          <ul className="mt-2 space-y-1">
            {sectionLabels(check.paper, check.category ?? category).map(([key, label]) => (
              <li key={key}>
                {label}: {check.counts[key] ?? 0}টা
              </li>
            ))}
          </ul>
          <p className="mt-2">
            মোট {check.total}টা (পুরো section {check.eligibleItems ?? check.total}টা, note-এর একক প্রশ্ন {check.noteItems ?? 0}টা), নতুন যোগ হবে {check.newItems ?? check.importable}টা
            {(check.updates?.length ?? 0) > 0 &&
              `, আগের প্রশ্ন update হবে ${check.updates!.length}টা (duplicate হবে না)`}
            {check.duplicates.length > 0 &&
              `, আগেই আছে বলে বাদ যাবে ${check.duplicates.length}টা`}
            ।
          </p>
          {check.errors.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-red-700">
              {check.errors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {result && (
        <ul className="space-y-1 rounded-xl border border-slate-200 p-3 text-sm">
          {result.results.map((r) => (
            <li key={r.index}>
              {r.index + 1} নম্বর ({r.topic}):{" "}
              {r.status === "imported"
                ? "যোগ হয়েছে (approved)"
                : r.status === "updated"
                  ? "update হয়েছে (approved, আগের প্রশ্নই ঠিক করা হয়েছে)"
                : r.status === "skipped"
                  ? `বাদ — ${r.error ?? "আগেই ছিল"}`
                  : `ব্যর্থ — ${r.error ?? ""}`}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!json.trim() || !!busy}
          onClick={() => call("check")}
          className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50"
        >
          {busy === "check" ? "যাচাই হচ্ছে…" : "আগে যাচাই করুন"}
        </button>
        <button
          type="button"
          disabled={!canImport}
          onClick={() => call("import")}
          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === "import" ? "Import হচ্ছে…" : "Import করুন (approved, live)"}
        </button>
      </div>
    </div>
  );
}
