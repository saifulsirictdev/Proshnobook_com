"use client";

import { useMemo, useState } from "react";
import {
  FileUp,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Save,
  CheckSquare,
  Square,
  FileText,
  Pencil,
  Trash2,
} from "lucide-react";
import MathText from "@/components/MathText";
import { docxFileToText } from "@/lib/docx-to-text";
import {
  parseQuestionsEngine,
  toPaperItems,
  type ParsedQuestion,
} from "@/lib/question-parse";
import type { PaperItem } from "@/lib/paper-builder";

type Tab = "mcq" | "short" | "cq";

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700";

export default function DocxQuestionImport({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (items: PaperItem[]) => void;
}) {
  const [mode, setMode] = useState<"text" | "docx">("docx");
  const [pastedText, setPastedText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [mcqList, setMcqList] = useState<ParsedQuestion[]>([]);
  const [shortList, setShortList] = useState<ParsedQuestion[]>([]);
  const [cqList, setCqList] = useState<ParsedQuestion[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("mcq");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const totalCount = mcqList.length + shortList.length + cqList.length;

  const allLists = useMemo(
    () => [...mcqList, ...shortList, ...cqList],
    [mcqList, shortList, cqList],
  );

  if (!open) return null;

  const reset = () => {
    setPastedText("");
    setSelectedFile(null);
    setMcqList([]);
    setShortList([]);
    setCqList([]);
    setSelectedIds([]);
    setMsg(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  async function runParse(rawText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const { mcqs, shorts, cqs } = parseQuestionsEngine(rawText);
      setMcqList(mcqs);
      setShortList(shorts);
      setCqList(cqs);
      const ids = [...mcqs, ...shorts, ...cqs].map((q) => q.id);
      setSelectedIds(ids);
      if (ids.length === 0) {
        setMsg({
          ok: false,
          text: "কোনো প্রশ্ন আলাদা করা যায়নি। docx/টেক্সটের ফরম্যাট পরীক্ষা করে আবার চেষ্টা করুন।",
        });
      } else {
        setMsg({
          ok: true,
          text: `🎉 ${mcqs.length}টি MCQ, ${shorts.length}টি সংক্ষিপ্ত এবং ${cqs.length}টি সৃজনশীল প্রশ্ন পাওয়া গেছে। নিচে রিভিউ করে যুক্ত করুন।`,
        });
      }
    } catch (err: any) {
      setMsg({ ok: false, text: "এক্সট্রাক্ট ত্রুটি: " + (err?.message || "অজানা") });
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (mode === "text" && !pastedText.trim()) {
      setMsg({ ok: false, text: "টেক্সট পেস্ট করুন।" });
      return;
    }
    if (mode === "docx" && !selectedFile) {
      setMsg({ ok: false, text: "একটি .docx ফাইল নির্বাচন করুন।" });
      return;
    }
    try {
      let rawText = "";
      if (mode === "docx" && selectedFile) {
        rawText = await docxFileToText(selectedFile);
      } else {
        rawText = pastedText;
      }
      await runParse(rawText);
    } catch (err: any) {
      setMsg({ ok: false, text: err?.message || "docx পড়তে ব্যর্থ হয়েছে।" });
    }
  }

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  // একটি প্রশ্নের টেক্সট/অপশন সম্পাদনা (local state)
  const editQuestion = (
    list: ParsedQuestion[],
    setter: (l: ParsedQuestion[]) => void,
    id: string,
    patch: Partial<ParsedQuestion>,
  ) =>
    setter(list.map((q) => (q.id === id ? { ...q, ...patch } : q)));

  const handleAdd = () => {
    const chosen = allLists.filter((q) => selectedIds.includes(q.id));
    if (chosen.length === 0) {
      setMsg({ ok: false, text: "যুক্ত করার জন্য প্রশ্ন নির্বাচন করুন।" });
      return;
    }
    // প্রতিবার নতুন unique prefix — DB প্রশ্ন id-এর সাথে দ্বন্দ্ব না হয়
    const prefix = `docx-${Date.now().toString(36)}`;
    const { mcqs, shorts, cqs } = {
      mcqs: chosen.filter((q) => q.sourceType === "MCQ"),
      shorts: chosen.filter((q) => q.sourceType === "SHORT"),
      cqs: chosen.filter((q) => q.sourceType === "CQ"),
    };
    const items = toPaperItems({ mcqs, shorts, cqs }, prefix);
    onAdd(items);
    reset();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="docx-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="my-4 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* হেডার */}
        <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
          <h2
            id="docx-import-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
          >
            <FileText size={20} className="text-blue-600" />
            নিজের docx / লেখা থেকে প্রশ্ন যুক্ত করুন
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="বন্ধ করুন"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X size={20} />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4 sm:p-5">
          {/* মোড ট্যাব */}
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("docx")}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                mode === "docx"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 dark:bg-slate-800"
              }`}
            >
              <FileUp size={15} /> docx আপলোড করুন
            </button>
            <button
              type="button"
              onClick={() => setMode("text")}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                mode === "text"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 dark:bg-slate-800"
              }`}
            >
              <Pencil size={15} /> লেখা পেস্ট করুন
            </button>
          </div>

          <form onSubmit={onSubmit} className="space-y-3">
            {mode === "docx" ? (
              <div>
                <input
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className={input}
                />
                <p className="mt-1 text-xs text-slate-500">
                  .docx ফাইল (Word)। ফাইলের প্রশ্নগুলো MCQ / সংক্ষিপ্ত / সৃজনশীল হিসেবে আলাদা করা হবে।
                </p>
              </div>
            ) : (
              <textarea
                rows={8}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="প্রশ্নের টেক্সট কপি করে এখানে পেস্ট করুন... (MCQ, সংক্ষিপ্ত, সৃজনশীল সকল অংশ থাকলে ভালো আলাদা হয়)"
                className={input + " font-mono text-xs"}
              />
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 py-2.5 text-sm font-bold text-white shadow-xs transition disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <FileUp size={16} />
              )}
              <span>{busy ? "প্রশ্ন বের করা হচ্ছে…" : "প্রশ্ন বের করুন"}</span>
            </button>

            {msg && (
              <p
                role="alert"
                className={`rounded-xl p-3 text-xs font-medium ${
                  msg.ok
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {msg.ok ? <CheckCircle2 size={14} className="inline" /> : <AlertCircle size={14} className="inline" />}{" "}
                {msg.text}
              </p>
            )}
          </form>

          {/* রিভিউ + যুক্ত */}
          {totalCount > 0 && (
            <div className="pt-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("mcq")}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      activeTab === "mcq"
                        ? "bg-blue-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 dark:bg-slate-800"
                    }`}
                  >
                    বহুনির্বাচনি ({mcqList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("short")}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      activeTab === "short"
                        ? "bg-blue-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 dark:bg-slate-800"
                    }`}
                  >
                    সংক্ষিপ্ত প্রশ্ন ({shortList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("cq")}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      activeTab === "cq"
                        ? "bg-blue-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 dark:bg-slate-800"
                    }`}
                  >
                    সৃজনশীল ({cqList.length})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAdd}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-md transition"
                >
                  <Save size={14} /> নির্বাচিত {selectedIds.length}টি প্রশ্ন যুক্ত করুন
                </button>
              </div>

              {activeTab === "mcq" && (
                <div className="mt-3 space-y-3">
                  {mcqList.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:bg-slate-800 dark:border-slate-700"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSelect(q.id)}
                          className="mt-0.5 text-blue-600"
                        >
                          {selectedIds.includes(q.id) ? (
                            <CheckSquare size={18} />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>
                        <div className="flex-1 space-y-2">
                          <textarea
                            value={q.text}
                            onChange={(e) =>
                              editQuestion(mcqList, setMcqList, q.id, {
                                text: e.target.value,
                              })
                            }
                            rows={2}
                            className={input + " text-xs"}
                          />
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {(["ক", "খ", "গ", "ঘ"] as const).map((k) => (
                              <div key={k} className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-500">({k})</span>
                                  {k === "ক" && (
                                    <label className="ml-auto flex items-center gap-1 text-[10px] text-emerald-700 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={q.correct === k}
                                        onChange={() =>
                                          editQuestion(mcqList, setMcqList, q.id, {
                                            correct: k,
                                          })
                                        }
                                        className="rounded"
                                      />
                                      সঠিক
                                    </label>
                                  )}
                                </div>
                                <textarea
                                  value={q.options[k] || ""}
                                  onChange={(e) =>
                                    editQuestion(mcqList, setMcqList, q.id, {
                                      options: { ...q.options, [k]: e.target.value },
                                    })
                                  }
                                  rows={1}
                                  className={input + " text-xs"}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setMcqList(mcqList.filter((x) => x.id !== q.id))
                          }
                          className="mt-0.5 text-red-400 hover:text-red-600"
                          aria-label="মুছুন"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "short" && (
                <div className="mt-3 space-y-3">
                  {shortList.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:bg-slate-800 dark:border-slate-700 flex items-start gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSelect(q.id)}
                        className="mt-0.5 text-blue-600"
                      >
                        {selectedIds.includes(q.id) ? (
                          <CheckSquare size={18} />
                        ) : (
                          <Square size={18} />
                        )}
                      </button>
                      <div className="flex-1">
                        <span className="text-[10px] font-bold text-slate-500">
                          {idx + 1}.
                        </span>
                        <textarea
                          value={q.text}
                          onChange={(e) =>
                            editQuestion(shortList, setShortList, q.id, {
                              text: e.target.value,
                            })
                          }
                          rows={2}
                          className={`${input} mt-1 text-xs`}
                        />
                        <span className="mt-1 text-[10px] bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded font-bold text-slate-500 inline-block">
                          মান: ২
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setShortList(shortList.filter((x) => x.id !== q.id))
                        }
                        className="mt-0.5 text-red-400 hover:text-red-600"
                        aria-label="মুছুন"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "cq" && (
                <div className="mt-3 space-y-3">
                  {cqList.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:bg-slate-800 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSelect(q.id)}
                          className="mt-0.5 text-blue-600"
                        >
                          {selectedIds.includes(q.id) ? (
                            <CheckSquare size={18} />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>
                        <div className="flex-1">
                          <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                            সৃজনশীল প্রশ্ন {idx + 1}
                          </span>
                          <textarea
                            value={q.text}
                            onChange={(e) =>
                              editQuestion(cqList, setCqList, q.id, {
                                text: e.target.value,
                              })
                            }
                            rows={4}
                            className={`${input} mt-1 text-xs`}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
