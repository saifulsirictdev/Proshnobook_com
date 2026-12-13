"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Sparkles, Trash2, ArrowRight, RefreshCw, Pencil } from "lucide-react";
import type { PaperItem } from "@/lib/paper-builder";

type SpeechRecognitionResultLike = { transcript: string };
type SpeechRecognitionEventLike = { results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>> };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export default function VoiceQuestionBuilder() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [items, setItems] = useState<PaperItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const recognition = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => () => recognition.current?.stop(), []);

  function toggleVoice() {
    setError("");
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }
    const Speech = (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
    if (!Speech) {
      setError("এই ব্রাউজারে ভয়েস টাইপিং সমর্থিত নয়। নিচের বক্সে লিখে নির্দেশ দিন।");
      return;
    }
    const instance = new Speech();
    instance.lang = "bn-BD";
    instance.continuous = true;
    instance.interimResults = false;
    instance.onresult = (event) => {
      const text = Array.from(event.results).map((result) => result[0]?.transcript || "").join(" ");
      setPrompt((current) => [current.trim(), text].filter(Boolean).join(" "));
    };
    instance.onerror = () => {
      setListening(false);
      setError("ভয়েস নেওয়া যায়নি। মাইক্রোফোনের অনুমতি পরীক্ষা করুন অথবা লিখে নির্দেশ দিন।");
    };
    instance.onend = () => setListening(false);
    recognition.current = instance;
    try {
      instance.start();
      setListening(true);
    } catch {
      setError("মাইক্রোফোন চালু করা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  async function generate() {
    if (prompt.trim().length < 8) {
      setError("কী ধরনের প্রশ্ন চান, একটু বিস্তারিত লিখুন বা বলুন।");
      return;
    }
    setBusy(true);
    setError("");
    // Safety net: never leave the button spinning forever if the server does
    // not respond. The server-side maxDuration is 60s; allow a little grace.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);
    try {
      const response = await fetch("/api/ai-question-builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: prompt.trim() }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.items)) throw new Error(data.error || "প্রশ্ন তৈরি করা যায়নি।");
      setItems(data.items);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError")
        setError("অনেক সময় লাগছে। আবার চেষ্টা করুন।");
      else
        setError(e instanceof Error ? e.message : "প্রশ্ন তৈরি করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }

  function updateItem(index: number, patch: Partial<PaperItem>) {
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  function openEditor() {
    try {
      sessionStorage.setItem("qb:ai-generated-items", JSON.stringify(items));
      router.push("/question-builder/voice/build");
    } catch {
      setError("প্রশ্নগুলো ব্রাউজারে রাখা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 md:py-12">
      <div className="mb-7">
        <a href="/" className="text-sm font-semibold text-emerald-700 hover:underline">← হোমপেজে ফিরুন</a>
        <div className="mt-5 flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-100 text-violet-700"><Sparkles size={25}/></span>
          <div><p className="text-xs font-bold tracking-wide text-violet-700">SMART QUESTION MAKER</p><h1 className="text-2xl font-bold text-slate-900 md:text-3xl">কথা বলে প্রশ্ন বানান</h1></div>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">আপনার প্রয়োজনটি লিখুন অথবা মাইক্রোফোনে বলুন। সফটওয়্যার প্রশ্ন তৈরি করবে। Preview-তে প্রশ্ন সম্পাদনা করে তারপর আগের Question Builder Editor-এ পাঠাতে পারবেন।</p>
      </div>

      <section className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm md:p-6">
        <label htmlFor="question-instruction" className="mb-2 block text-sm font-bold text-slate-800">আপনার নির্দেশনা</label>
        <textarea id="question-instruction" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder="যেমন: নবম শ্রেণির ICT, প্রথম অধ্যায় থেকে ১০টি MCQ, ৫টি সংক্ষিপ্ত ও ২টি সৃজনশীল প্রশ্ন তৈরি করো। NCTB বই অনুসরণ করবে।" className="w-full resize-y rounded-xl border border-slate-300 bg-slate-50 p-4 text-base leading-7 text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={toggleVoice} className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${listening ? "border-red-300 bg-red-50 text-red-700" : "border-slate-300 bg-white text-slate-700"}`}>
            {listening ? <MicOff size={17}/> : <Mic size={17}/>} {listening ? "শোনা বন্ধ করুন" : "কথা বলে নির্দেশ দিন"}
          </button>
          <button type="button" disabled={busy} onClick={generate} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-700 px-5 py-2 text-sm font-bold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? <RefreshCw className="animate-spin" size={17}/> : <Sparkles size={17}/>} {busy ? "প্রশ্ন তৈরি হচ্ছে…" : "প্রশ্ন তৈরি করুন"}
          </button>
        </div>
        {listening && <p role="status" className="mt-3 text-sm text-red-700">শুনছি… বাংলায় বলুন। শেষ হলে “শোনা বন্ধ করুন” চাপুন।</p>}
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </section>

      {items.length > 0 && <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-bold text-emerald-700">PREVIEW</p><h2 className="text-xl font-bold text-slate-900">তৈরি হওয়া প্রশ্ন ({items.length})</h2><p className="mt-1 text-xs text-slate-500">প্রশ্নের লেখা সম্পাদনা বা অপ্রয়োজনীয় প্রশ্ন বাদ দিতে পারেন।</p></div>
          <button type="button" onClick={generate} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700"><RefreshCw size={15}/> আবার তৈরি করুন</button>
        </div>
        <div className="space-y-3">
          {items.map((item, index) => <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between gap-2"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{item.type || "প্রশ্ন"} · {index + 1}</span><button type="button" aria-label="প্রশ্ন বাদ দিন" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="grid h-9 w-9 place-items-center rounded-lg text-red-600 hover:bg-red-50"><Trash2 size={17}/></button></div>
            {item.stimulus && <p className="mb-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{item.stimulus}</p>}
            <label className="mb-1 block text-xs font-semibold text-slate-500"><Pencil className="mr-1 inline" size={13}/>প্রশ্নের লেখা</label>
            <textarea aria-label={`প্রশ্ন ${index + 1} সম্পাদনা`} value={item.text} onChange={(e) => updateItem(index, { text: e.target.value })} rows={Math.min(5, Math.max(2, Math.ceil(item.text.length / 90)))} className="w-full rounded-lg border border-slate-200 p-3 text-sm leading-7 text-slate-900 focus:border-violet-500 focus:outline-none"/>
            {item.options && <div className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(item.options).filter(([key]) => !key.startsWith("_")).map(([key, value]) => <p key={key} className="rounded-lg bg-slate-50 p-2 text-sm"><b>{key}.</b> {value}</p>)}</div>}
            {item.subQuestions && <div className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(item.subQuestions).map(([key, value]) => <p key={key} className="text-sm leading-6"><b>({key})</b> {value}</p>)}</div>}
          </article>)}
        </div>
        <div className="sticky bottom-3 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <span className="text-sm font-semibold text-slate-700">{items.length}টি প্রশ্ন Editor-এ পাঠানোর জন্য প্রস্তুত</span>
          <button type="button" disabled={!items.length} onClick={openEditor} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">Build Editor-এ যান <ArrowRight size={17}/></button>
        </div>
      </section>}
    </main>
  );
}
