"use client";
import { useEffect, useRef, useState } from "react";
import QbBuilder from "./qb-builder";
import type { englishLegacyPaper } from "@/lib/english/legacy-builder";
import type { EnglishDraft } from "@/lib/english/draft";
import type { PaperSettings } from "@/lib/paper-builder";
import { currentHeader } from "@/lib/paper-header";
import { withDefaultHeader } from "@/lib/default-paper-header";
import { saveEnglishPaper } from "@/app/actions/english-paper";
import { listEnglishExchanges, applyEnglishExchange } from "@/app/actions/english-exchange";
export default function EnglishLegacyBuilder({
  draftKey,
  initial,
  paper,
}: {
  draftKey: string;
  initial: EnglishDraft;
  paper: ReturnType<typeof englishLegacyPaper>;
}) {
  // Any enabled header (even an unnamed one) is an explicit existing choice.
  // Saved user settings and approved English reference headers stay untouched.
  const useDefaultHeader = !initial.builderSettings && !initial.header.enabled;
  const settings = useRef<PaperSettings>(
    useDefaultHeader ? withDefaultHeader(paper.settings, true) : paper.settings,
  );
  // updatedAt is the server's optimistic-concurrency token, not a client clock.
  // Advance it only after a confirmed save so repeat saves work, while a real
  // concurrent tab still receives a conflict instead of overwriting its work.
  const latest = useRef(initial);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [activePaper, setActivePaper] = useState(paper);
  const [revision, setRevision] = useState(0);
  const [exchange, setExchange] = useState<{
    groupId: string;
    updatedAt: string;
    choices: { id: string; title: string; preview: string; taskCount: number }[];
  } | null>(null);
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const exchangePending = useRef(false), applying = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (exchange) dialog.current?.showModal();
    else dialog.current?.close();
  }, [!!exchange]);
  function closeExchange() {
    if (applying.current) return;
    exchangePending.current = false;
    setExchange(null);
  }
  async function startExchange(groupId: string, current: PaperSettings) {
    if (exchangePending.current) return;
    exchangePending.current = true;
    setExchangeBusy(true);
    setExchangeError("");
    setExchange({ groupId, updatedAt: "", choices: [] });
    try {
      // Save current layout/edits first, preserving the existing concurrency token.
      if (!(await persist(current)).ok) { closeExchange(); return; }
      const result = await listEnglishExchanges(draftKey, groupId);
      if (!result.ok) { setMessage(result.error); closeExchange(); return; }
      setExchange({ groupId, updatedAt: result.updatedAt, choices: result.choices });
    } catch {
      setMessage("বিকল্প প্রশ্ন আনা যায়নি। আগের প্রশ্ন অক্ষত আছে।");
      closeExchange();
    } finally { setExchangeBusy(false); }
  }
  async function chooseExchange(candidateId: string) {
    if (!exchange || applying.current) return;
    applying.current = true;
    setExchangeBusy(true);
    try {
      const result = await applyEnglishExchange(draftKey, exchange.groupId, candidateId, exchange.updatedAt);
      if (!result.ok) { setExchangeError(result.error); return; }
      latest.current = result.draft;
      settings.current = result.paper.settings;
      setActivePaper(result.paper);
      setRevision(value => value + 1);
      setMessage("বিকল্প প্রশ্ন বসানো ও সেভ হয়েছে।");
      exchangePending.current = false;
      setExchange(null);
    } catch {
      setExchangeError("পরিবর্তন নিশ্চিত হয়নি। খসড়া রিফ্রেশ করে যাচাই করুন।");
    } finally { applying.current = false; setExchangeBusy(false); }
  }
  async function persist(
    s: PaperSettings,
  ): Promise<{ ok: boolean; error?: string }> {
    if (saving.current)
      return { ok: false, error: "সেভ চলছে। একটু পরে আবার চেষ্টা করুন।" };
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const next: EnglishDraft = {
        ...latest.current,
        builderSettings: s,
        header: currentHeader(s),
        font: s.cfg.font,
        fontSize: s.cfg.fontSize,
        layout: {
          paper: s.cfg.paper,
          align: s.cfg.align,
          marginTop: s.cfg.marginTop,
          marginBottom: s.cfg.marginBottom,
          marginLeft: s.cfg.marginLeft,
          marginRight: s.cfg.marginRight,
        },
      };
      const result = await saveEnglishPaper(draftKey, next);
      if (result.ok && result.updatedAt) {
        latest.current = { ...next, updatedAt: result.updatedAt };
        settings.current = s;
        setMessage("সেভ হয়েছে।");
        return { ok: true };
      }
      const error = result.error ?? "সেভ হয়নি।";
      setMessage(error);
      return { ok: false, error };
    } catch {
      const error = "সেভ নিশ্চিত হয়নি। আবার চেষ্টা করুন।";
      setMessage(error);
      return { ok: false, error };
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6">
      <div
        data-noprint
        className="mb-4 flex flex-wrap items-center gap-3 rounded border bg-white p-3"
      >
        <button
          id="paper-save-name"
          disabled={busy || !!exchange}
          onClick={() => void persist(settings.current)}
          className="rounded bg-emerald-700 px-4 py-2 text-white"
        >
          {busy ? "সেভ হচ্ছে…" : "প্রশ্নপত্র সেভ করুন"}
        </button>
        <a className="underline" href="/question-builder/english/saved">
          সংরক্ষিত প্রশ্নপত্র
        </a>
        <p role="status">{message}</p>
      </div>
      <QbBuilder
        key={revision}
        english={{
          key: draftKey,
          ...activePaper,
          useDefaultHeader: revision === 0 && useDefaultHeader,
          onExchange: (id, current) => void startExchange(id, current),
          saveSettings: persist,
          onSettings: (s) => {
            settings.current = s;
          },
        }}
      />
      <dialog
        ref={dialog}
        data-noprint
        aria-labelledby="english-exchange-title"
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,720px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-black/50"
        onCancel={event => { event.preventDefault(); if (!exchangeBusy) closeExchange(); }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="english-exchange-title" className="font-bold">English Exchange — বিকল্প প্রশ্ন</h2>
          <button type="button" disabled={exchangeBusy} onClick={closeExchange} className="rounded border px-3 py-2">বন্ধ করুন</button>
        </div>
        {exchangeError && <p role="alert" className="mb-3 rounded bg-amber-50 p-2 text-sm">{exchangeError}</p>}
        {exchangeBusy ? <p role="status">যাচাই হচ্ছে…</p> : exchange?.choices.length ? (
          <>
            <p className="mb-3 text-sm text-slate-600">একই শ্রেণি, পত্র ও ধরনের অনুমোদিত বিকল্প। Passage-সংযুক্ত প্রশ্নগুলো একসঙ্গে বদলাবে।</p>
            <div className="space-y-3">
              {exchange.choices.map(choice => <section key={choice.id} className="rounded-xl border p-3">
                <h3 className="font-semibold">{choice.title}</h3>
                <p className="my-2 max-h-60 overflow-y-auto whitespace-pre-wrap text-sm">{choice.preview}</p>
                <button type="button" disabled={exchangeBusy} onClick={() => void chooseExchange(choice.id)} className="rounded-lg bg-emerald-700 px-4 py-2 text-white">এই প্রশ্নসেটটি নিন ({choice.taskCount})</button>
              </section>)}
            </div>
          </>
        ) : <p role="status">এই অংশের জন্য অন্য অনুমোদিত বিকল্প এখন নেই। আগের প্রশ্ন অপরিবর্তিত আছে।</p>}
      </dialog>
    </main>
  );
}
