"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Flag,
  Grid2X2,
  Loader2,
  LockKeyhole,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import MathText from "@/components/MathText";
import {
  bn,
  examAPI,
  ExamDialog,
  ExamHeading,
  timeText,
  type GuestView,
} from "./shared";

export default function StudentExam({ code }: { code: string }) {
  const [view, setView] = useState<GuestView | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [profileMismatch, setProfileMismatch] = useState(false),
    [index, setIndex] = useState(0),
    [now, setNow] = useState(Date.now()),
    [offset, setOffset] = useState(0),
    [confirm, setConfirm] = useState(false),
    [grid, setGrid] = useState(false),
    [saved, setSaved] = useState(""),
    [answers, setAnswers] = useState<Record<string, number>>({}),
    [flags, setFlags] = useState<number[]>([]);
  const state = useRef({
      answers: {} as Record<string, number>,
      flags: [] as number[],
      leaves: 0,
      revision: 0,
      sequence: 0,
      savedSequence: 0,
    }),
    inflight = useRef(false),
    actionPending = useRef(false),
    initialized = useRef(false),
    viewRef = useRef<GuestView | null>(null);
  const endpoint = `?mode=guest&code=${code}`;
  function accept(v: GuestView, initial = false) {
    viewRef.current = v;
    setView(v);
    setOffset(v.serverNow - Date.now());
    if (initial) {
      setIndex(0);
      setGrid(false);
      setSaved("");
    }
    if (initial && !v.attempt) {
      state.current = {
        answers: {},
        flags: [],
        leaves: 0,
        revision: 0,
        sequence: 0,
        savedSequence: 0,
      };
      setAnswers({});
      setFlags([]);
      initialized.current = false;
    }
    if (initial && v.attempt) {
      const a = v.attempt;
      state.current = {
        answers: a.answers,
        flags: a.flags,
        leaves: a.leaves,
        revision: a.revision,
        sequence: 0,
        savedSequence: 0,
      };
      setAnswers(a.answers);
      setFlags(a.flags);
      initialized.current = true;
    }
  }
  const load = useCallback(async () => {
    setError("");
    const before = viewRef.current;
    try {
      const v = await examAPI<GuestView>(endpoint);
      // Ignore an older GET that overlapped an intentional profile action/save.
      if (actionPending.current || viewRef.current !== before) return;
      if (viewRef.current && viewRef.current.profileId !== v.profileId) {
        setProfileMismatch(true);
        viewRef.current = null;
        return;
      }
      accept(v, !initialized.current);
      if (!v.attempt) initialized.current = false;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(t);
  }, [offset]);
  const active =
      !profileMismatch && !!view?.attempt?.startedAt && !view.attempt.done,
    remaining = Math.min(
      (view?.exam.minutes ?? 180) * 60,
      Math.max(0, Math.ceil(((view?.attempt?.deadline ?? now) - now) / 1000)),
    );
  async function action(
    action: string,
    identity?: unknown,
    targetProfileId?: string,
  ) {
    if (busy || inflight.current || actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    try {
      const v = await examAPI<GuestView>("", {
        mode: "guest",
        code,
        action,
        identity,
        profileId: viewRef.current?.profileId,
        targetProfileId,
      });
      accept(v, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  const persist = useCallback(
    async (submit = false) => {
      const current = viewRef.current;
      if (
        inflight.current ||
        !current?.attempt?.startedAt ||
        current.attempt.done
      )
        return;
      const snapshot = {
        ...state.current,
        answers: { ...state.current.answers },
        flags: [...state.current.flags],
      };
      if (!submit && snapshot.sequence === snapshot.savedSequence) return;
      inflight.current = true;
      if (submit) setBusy(true);
      setSaved("সেভ হচ্ছে…");
      try {
        const v = await examAPI<GuestView>("", {
          mode: "guest",
          code,
          profileId: current.profileId,
          action: submit ? "submit" : "save",
          revision: snapshot.revision,
          answers: snapshot.answers,
          flags: snapshot.flags,
          leaves: snapshot.leaves,
        });
        if (v.attempt) state.current.revision = v.attempt.revision;
        state.current.savedSequence = snapshot.sequence;
        accept(v);
        setSaved(
          v.attempt?.done
            ? "জমা হয়েছে"
            : state.current.sequence === snapshot.sequence
              ? "সব উত্তর সেভ হয়েছে"
              : "নতুন পরিবর্তন সেভের অপেক্ষায়…",
        );
        setError("");
        if (v.attempt?.done) setConfirm(false);
      } catch (e) {
        setError(
          `${(e as Error).message} সেভ নিশ্চিত না হওয়া পর্যন্ত এই পেজ বন্ধ করবেন না।`,
        );
        setSaved("সেভ নিশ্চিত হয়নি");
      } finally {
        inflight.current = false;
        if (submit) setBusy(false);
      }
    },
    [code],
  );
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      void persist();
    }, 1500);
    return () => clearInterval(t);
  }, [active, persist]);
  useEffect(() => {
    if (active && remaining === 0) {
      void persist(true);
      const timer = setInterval(() => void persist(true), 3000);
      return () => clearInterval(timer);
    }
  }, [active, remaining, persist]);
  useEffect(() => {
    if (!active) return;
    const hide = () => {
      if (document.hidden) {
        state.current.leaves++;
        state.current.sequence++;
        void persist();
      }
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (
        state.current.sequence !== state.current.savedSequence ||
        inflight.current
      ) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", unload);
    };
  }, [active, persist]);
  useEffect(() => {
    if (!view?.attempt || profileMismatch) return;
    const t = setInterval(async () => {
      if (document.hidden || inflight.current || actionPending.current) return;
      const before = viewRef.current;
      try {
        const v = await examAPI<GuestView>(endpoint);
        if (actionPending.current || viewRef.current !== before) return;
        if (viewRef.current && v.profileId !== viewRef.current.profileId) {
          setProfileMismatch(true);
          viewRef.current = null;
          return;
        }
        if (v.attempt?.done || v.exam.status === "CLOSED") accept(v);
        else {
          setOffset(v.serverNow - Date.now());
          setView((old) =>
            old
              ? {
                  ...old,
                  exam: v.exam,
                  attempt: old.attempt
                    ? {
                        ...old.attempt,
                        deadline: v.attempt?.deadline ?? old.attempt.deadline,
                      }
                    : null,
                }
              : old,
          );
        }
      } catch {
        /* Keep the current question usable; saves show persistent network errors. */
      }
    }, 15000);
    return () => clearInterval(t);
  }, [endpoint, !!view?.attempt, profileMismatch]);
  const e = view?.exam,
    a = view?.attempt,
    q = view?.questions[index],
    answered = Object.keys(answers).length;
  function choose(choice: number) {
    if (!active || remaining === 0 || busy) return;
    const next = { ...state.current.answers };
    if (choice < 0) delete next[String(index)];
    else next[String(index)] = choice;
    state.current.answers = next;
    state.current.sequence++;
    setAnswers(next);
    setSaved("পরিবর্তন সেভের অপেক্ষায়…");
  }
  function flag() {
    const next = state.current.flags.includes(index)
      ? state.current.flags.filter((i) => i !== index)
      : [...state.current.flags, index];
    state.current.flags = next;
    state.current.sequence++;
    setFlags(next);
  }
  if (profileMismatch)
    return (
      <main className="oe-root oe-student">
        <ExamHeading
          title="এই ট্যাবের শিক্ষার্থী বদলেছে"
          subtitle="অন্য ট্যাবে এই ফোনের সক্রিয় শিক্ষার্থী পরিবর্তন করা হয়েছে। আগের শিক্ষার্থীর উত্তর অন্য কারও খাতায় সেভ করা হয়নি।"
        />
        <button className="oe-btn oe-primary" onClick={() => location.reload()}>
          রিফ্রেশ করে বর্তমান শিক্ষার্থী দেখুন
        </button>
      </main>
    );
  const profiles = view?.profiles ?? [];
  const profilePicker =
    !active && profiles.some((p) => p.id !== view?.profileId) ? (
      <section className="oe-panel oe-device-profiles oe-no-print">
        <h3>এই ডিভাইসের পরীক্ষার্থী</h3>
        <p>
          এই ব্রাউজার ব্যবহারকারীরা এখানে সংরক্ষিত নাম–রোল ও ফলাফল দেখতে পারবে।
          একসঙ্গে এক শিক্ষার্থী পরীক্ষা দেবে।
        </p>
        <div className="oe-chips">
          {profiles.map((p) => (
            <button
              key={p.id}
              disabled={busy || p.id === view?.profileId}
              onClick={() => void action("resume", undefined, p.id)}
            >
              {p.name} · রোল: {p.roll}
              {p.id === view?.profileId ? " · নির্বাচিত" : ""}
            </button>
          ))}
        </div>
      </section>
    ) : null;
  return (
    <main className={`oe-root oe-student ${active ? "oe-taking" : ""}`}>
      {!active && (
        <ExamHeading
          back="/online-exams"
          title={e?.title ?? "অনলাইন পরীক্ষায় স্বাগতম"}
          subtitle={
            e
              ? `${e.category} · ${e.subjects.join(" · ")}`
              : "শিক্ষকের দেওয়া লিংক দিয়ে অংশ নিন।"
          }
        />
      )}
      {profilePicker}
      {error && (
        <div className="oe-alert" role="alert">
          {error}
          <button
            disabled={busy}
            onClick={() => (active ? void persist() : void load())}
          >
            <RefreshCw size={15} /> আবার চেষ্টা করুন
          </button>
        </div>
      )}
      {loading ? (
        <div className="oe-empty">
          <Loader2 className="animate-spin" /> পরীক্ষা লোড হচ্ছে…
        </div>
      ) : (
        e && (
          <>
            {!active && (
              <section className="oe-panel oe-student-summary">
                <div className="oe-summary-numbers">
                  <div>
                    <strong>{bn(e.count)}</strong>
                    <span>প্রশ্ন</span>
                  </div>
                  <div>
                    <strong>{bn(e.minutes)}</strong>
                    <span>মিনিট</span>
                  </div>
                  <div>
                    <strong>{bn(e.count)}</strong>
                    <span>পূর্ণমান</span>
                  </div>
                </div>
                <p>
                  নেগেটিভ মার্কিং:{" "}
                  {e.negative
                    ? `প্রতি ভুলে ${bn(e.negative)} নম্বর কাটা হবে।`
                    : "নেই"}
                </p>
                {e.startsAt && (
                  <small>
                    শুরু: {new Date(e.startsAt).toLocaleString("bn-BD")}
                  </small>
                )}
                {e.endsAt && (
                  <small>
                    সবার পরীক্ষা শেষ:{" "}
                    {new Date(e.endsAt).toLocaleString("bn-BD")}
                  </small>
                )}
              </section>
            )}
            {!a ? (
              e.status === "CLOSED" ? (
                <section className="oe-panel oe-empty">
                  <LockKeyhole size={32} />
                  <h2>পরীক্ষাটি শেষ হয়েছে</h2>
                  <p>
                    নতুন করে যোগ দেওয়া যাবে না। আগে অংশ নিলে আগের ব্রাউজার ও মূল
                    লিংক ব্যবহার করুন।
                  </p>
                </section>
              ) : (
                <form
                  className="oe-panel oe-identity"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const fd = new FormData(ev.currentTarget);
                    void action("join", {
                      name: fd.get("name"),
                      roll: fd.get("roll"),
                      phone: fd.get("phone"),
                      email: fd.get("email"),
                    });
                  }}
                >
                  <span className="oe-eyebrow">
                    <Users size={16} /> শিক্ষার্থীর পরিচয়
                  </span>
                  <h2>কে পরীক্ষা দিচ্ছে?</h2>
                  <p>
                    এই তথ্য পরীক্ষার শিক্ষক দেখবেন। একই ডিভাইস ভাগ করে ব্যবহার
                    করলে আগের শিক্ষার্থীর নাম–রোল ও ফলাফলও দেখা যেতে পারে। ফোন ও
                    ইমেইল ঐচ্ছিক।
                  </p>
                  <label>
                    তোমার নাম
                    <input
                      name="name"
                      required
                      minLength={2}
                      maxLength={100}
                      autoComplete="name"
                      placeholder="সম্পূর্ণ নাম লিখুন"
                    />
                  </label>
                  <label>
                    রোল নম্বর
                    <input
                      name="roll"
                      required
                      maxLength={40}
                      placeholder="যেমন: ১২"
                    />
                  </label>
                  <label>
                    ফোন নম্বর <small>(ঐচ্ছিক)</small>
                    <input
                      name="phone"
                      type="tel"
                      maxLength={30}
                      autoComplete="tel"
                    />
                  </label>
                  <label>
                    ইমেইল <small>(ঐচ্ছিক)</small>
                    <input
                      name="email"
                      type="email"
                      maxLength={254}
                      autoComplete="email"
                    />
                  </label>
                  <p className="oe-muted">
                    এক রোলে একবার যোগ দেওয়া যাবে। ফিরে আসতে এই ব্রাউজার, মূল
                    লিংক এবং সাইটের কুকি রাখতে হবে। নাম–রোল দিয়ে পরিচয় যাচাই হয়
                    না; অন্যের রোল ব্যবহার করবেন না।
                  </p>
                  <button className="oe-btn oe-primary" disabled={busy}>
                    {busy ? (
                      <Loader2 className="animate-spin" size={17} />
                    ) : null}{" "}
                    পরের ধাপ <ArrowRight size={17} />
                  </button>
                </form>
              )
            ) : a.startedAt === null && !a.done ? (
              <section className="oe-panel oe-instructions">
                <span className="oe-eyebrow">
                  <ShieldCheck size={17} /> শুরু করার আগে
                </span>
                <h2>প্রস্তুত তো, {a.name}?</h2>
                <p>রোল: {a.roll}</p>
                <ul>
                  <li>“পরীক্ষা শুরু করুন” চাপলেই সময় গণনা শুরু হবে।</li>
                  <li>
                    একটি উত্তর বেছে দিন; জমা দেওয়ার আগে পরিবর্তন করতে পারবেন।
                  </li>
                  <li>“পরে দেখব” দিয়ে প্রশ্ন চিহ্নিত করুন।</li>
                  <li>
                    উত্তর নিয়মিত সার্ভারে সেভ হবে। “সব উত্তর সেভ হয়েছে” বার্তা
                    দেখে নিশ্চিত হোন।
                  </li>
                  <li>
                    সময় শেষ হলে সর্বশেষ সেভ হওয়া উত্তর জমা হবে। ইন্টারনেট না
                    থাকলেও সময় চলবে।
                  </li>
                  <li>
                    পেজ লুকানোর সংখ্যা শিক্ষক দেখতে পাবেন; এটি নিজে থেকে অনিয়মের
                    প্রমাণ নয়।
                  </li>
                  <li>
                    শিক্ষক পরীক্ষা বন্ধ করলে নম্বর ও সঠিক উত্তর দেখা যাবে।
                  </li>
                </ul>
                {e.startsAt && now < Date.parse(e.startsAt) && (
                  <p className="oe-info">
                    পরীক্ষা শুরু হবে{" "}
                    {new Date(e.startsAt).toLocaleString("bn-BD")}।
                  </p>
                )}
                <button
                  className="oe-btn oe-primary"
                  disabled={
                    busy || !!(e.startsAt && now < Date.parse(e.startsAt))
                  }
                  onClick={() => void action("start")}
                >
                  {busy ? (
                    <Loader2 className="animate-spin" size={17} />
                  ) : (
                    <ArrowRight size={17} />
                  )}{" "}
                  পরীক্ষা শুরু করুন
                </button>
              </section>
            ) : a.done ? (
              <section className="oe-result">
                <div className="oe-panel">
                  <span className="oe-result-icon">
                    <CheckCircle2 size={30} />
                  </span>
                  <h2>
                    {a.startedAt === null
                      ? "পরীক্ষা শেষ হয়েছে"
                      : "তোমার পরীক্ষা জমা হয়েছে"}
                  </h2>
                  <p>
                    {a.name} · রোল: {a.roll}
                  </p>
                  {a.startedAt !== null && (
                    <p>
                      সময় লেগেছে:{" "}
                      {timeText(
                        Math.floor(
                          (Math.min(a.submittedAt ?? now, a.deadline ?? now) -
                            a.startedAt) /
                            1000,
                        ),
                      )}
                    </p>
                  )}
                  {view.result ? (
                    <>
                      <>
                        {view.result.rank !== null && (
                          <p>
                            তোমার অবস্থান:{" "}
                            <strong>{bn(view.result.rank)}</strong> /{" "}
                            {bn(view.result.participants ?? 0)}
                          </p>
                        )}
                      </>
                      <div className="oe-score">
                        <strong>{bn(view.result.score)}</strong>
                        <span>/ {bn(view.result.total)}</span>
                      </div>
                      <div className="oe-summary-numbers">
                        <div>
                          <strong>{bn(view.result.correct)}</strong>
                          <span>সঠিক</span>
                        </div>
                        <div>
                          <strong>{bn(view.result.wrong)}</strong>
                          <span>ভুল</span>
                        </div>
                        <div>
                          <strong>{bn(view.result.blank)}</strong>
                          <span>ফাঁকা</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="oe-info">
                      <LockKeyhole size={20} />
                      <p>
                        শিক্ষক পরীক্ষা বন্ধ করলে ফলাফল ও সঠিক উত্তর এখানে দেখতে
                        পাবে।
                      </p>
                    </div>
                  )}
                  <button
                    className="oe-btn oe-no-print"
                    onClick={() => void load()}
                  >
                    <RefreshCw size={16} /> অবস্থা দেখুন
                  </button>
                  {e.status !== "CLOSED" && (
                    <button
                      className="oe-btn oe-primary oe-no-print oe-switch-student"
                      disabled={busy}
                      onClick={() => void action("switch")}
                    >
                      <Users size={16} /> এই ফোনে অন্য শিক্ষার্থী
                    </button>
                  )}
                </div>
                {view.result && view.review && (
                  <section className="oe-question-list">
                    <h2>তোমার উত্তর ও ব্যাখ্যা</h2>
                    {view.questions.map((q, i) => (
                      <article className="oe-panel oe-question" key={q.id}>
                        <div className="oe-question-meta">
                          <span>প্রশ্ন {bn(i + 1)}</span>
                          <span>
                            {a.answers[String(i)] === view.review![i].correct
                              ? "সঠিক"
                              : a.answers[String(i)] === undefined
                                ? "উত্তর দাওনি"
                                : "ভুল"}
                          </span>
                        </div>
                        <div className="oe-question-stem">
                          <MathText text={q.text} />
                        </div>
                        <div className="oe-options-preview">
                          {q.options.map((o, j) => (
                            <div
                              key={j}
                              className={
                                j === view.review![i].correct
                                  ? "correct"
                                  : j === a.answers[String(i)]
                                    ? "incorrect"
                                    : ""
                              }
                            >
                              <b>{"কখগঘ"[j]}</b>
                              <MathText text={o} />
                              {j === a.answers[String(i)] && (
                                <small>তোমার উত্তর</small>
                              )}
                              {j === view.review![i].correct && (
                                <Check size={16} />
                              )}
                            </div>
                          ))}
                        </div>
                        {view.review![i].explanation && (
                          <div className="oe-explanation">
                            <strong>ব্যাখ্যা</strong>
                            <MathText text={view.review![i].explanation} />
                          </div>
                        )}
                      </article>
                    ))}
                  </section>
                )}
              </section>
            ) : (
              q && (
                <>
                  <header className="oe-player-top">
                    <Link
                      href={`/join/${code}`}
                      aria-label="পরীক্ষার মূল পেজ"
                      onClick={(ev) => {
                        if (
                          !window.confirm(
                            "ফিরে গেলেও সময় চলবে। সেভ হয়নি এমন উত্তর হারাতে পারে। ফিরবেন?",
                          )
                        )
                          ev.preventDefault();
                      }}
                    >
                      <ArrowLeft size={20} />
                    </Link>
                    <div
                      className={`oe-timer ${remaining < 60 ? "urgent" : ""}`}
                      role="timer"
                      aria-label="বাকি সময়"
                    >
                      <Clock3 size={18} /> {timeText(remaining)}
                    </div>
                    <button
                      className="oe-btn oe-primary"
                      onClick={() => setConfirm(true)}
                      disabled={busy}
                    >
                      <Send size={16} /> জমা দিন
                    </button>
                  </header>
                  <div
                    className="oe-progress"
                    aria-label={`${bn(answered)}টি উত্তর দেওয়া হয়েছে`}
                  >
                    <span style={{ width: `${(answered / e.count) * 100}%` }} />
                  </div>
                  <div className="oe-player-layout">
                    <section className="oe-player-main">
                      <div className="oe-section-bar">
                        <span className="oe-eyebrow">
                          প্রশ্ন {bn(index + 1)} / {bn(e.count)} · {q.subject}
                        </span>
                        <button
                          className={`oe-btn ${flags.includes(index) ? "oe-flagged" : ""}`}
                          onClick={flag}
                          disabled={busy}
                        >
                          <Flag size={15} />
                          {flags.includes(index) ? "চিহ্নিত" : "পরে দেখব"}
                        </button>
                      </div>
                      <h1 className="oe-player-title">{e.title}</h1>
                      <div className="oe-player-stem">
                        <MathText text={q.text} />
                      </div>
                      <div
                        className="oe-player-options"
                        role="radiogroup"
                        aria-label="উত্তর বেছে নিন"
                      >
                        {q.options.map((o, j) => (
                          <button
                            key={j}
                            role="radio"
                            aria-checked={answers[String(index)] === j}
                            className={
                              answers[String(index)] === j ? "selected" : ""
                            }
                            disabled={busy || remaining === 0}
                            onClick={() => choose(j)}
                          >
                            <span>{"কখগঘ"[j]}</span>
                            <MathText text={o} />
                            {answers[String(index)] === j && (
                              <Check size={19} />
                            )}
                          </button>
                        ))}
                      </div>
                      <button
                        className="oe-clear"
                        disabled={busy || answers[String(index)] === undefined}
                        onClick={() => choose(-1)}
                      >
                        নির্বাচন মুছুন
                      </button>
                      <p
                        className={`oe-save-state ${error ? "failed" : ""}`}
                        role="status"
                      >
                        {saved || "উত্তর নির্বাচন করলে স্বয়ংক্রিয়ভাবে সেভ হবে।"}
                      </p>
                    </section>
                    <aside
                      className={`oe-question-nav oe-panel ${grid ? "is-open" : ""}`}
                    >
                      <h3>প্রশ্নের তালিকা</h3>
                      <p>
                        {bn(answered)}টি উত্তর · {bn(flags.length)}টি চিহ্নিত
                      </p>
                      <div className="oe-number-grid">
                        {Array.from({ length: e.count }, (_, i) => (
                          <button
                            key={i}
                            aria-label={`প্রশ্ন ${i + 1}${answers[String(i)] !== undefined ? ", উত্তর দেওয়া" : ""}${flags.includes(i) ? ", চিহ্নিত" : ""}`}
                            aria-current={index === i ? "true" : undefined}
                            className={`${answers[String(i)] !== undefined ? "answered" : ""} ${flags.includes(i) ? "flagged" : ""} ${index === i ? "current" : ""}`}
                            onClick={() => {
                              setIndex(i);
                              setGrid(false);
                            }}
                          >
                            {bn(i + 1)}
                          </button>
                        ))}
                      </div>
                      <small>সবুজ: উত্তর দেওয়া · হলুদ: পরে দেখবে</small>
                    </aside>
                  </div>
                  <footer className="oe-player-bottom">
                    <button
                      className="oe-btn"
                      disabled={index === 0 || busy}
                      onClick={() => setIndex((i) => i - 1)}
                    >
                      <ArrowLeft size={18} />
                      <span>আগের</span>
                    </button>
                    <button
                      className="oe-btn oe-grid-toggle"
                      onClick={() => setGrid((s) => !s)}
                    >
                      <Grid2X2 size={17} /> {bn(answered)} / {bn(e.count)} উত্তর
                    </button>
                    <button
                      className="oe-btn oe-primary"
                      disabled={busy}
                      onClick={() =>
                        index === e.count - 1
                          ? setConfirm(true)
                          : setIndex((i) => i + 1)
                      }
                    >
                      {index === e.count - 1 ? "শেষ করুন" : "পরের"}
                      <ArrowRight size={18} />
                    </button>
                  </footer>
                </>
              )
            )}
          </>
        )
      )}
      {confirm && (
        <ExamDialog
          titleId="oe-submit-title"
          onClose={() => setConfirm(false)}
          disabled={busy}
        >
          <Send size={29} />
          <h2 id="oe-submit-title">পরীক্ষা জমা দেবে?</h2>
          <p>জমা দেওয়ার পর আর উত্তর বদলানো যাবে না।</p>
          <div className="oe-summary-numbers">
            <div>
              <strong>{bn(answered)}</strong>
              <span>উত্তর দিয়েছ</span>
            </div>
            <div>
              <strong>{bn((e?.count ?? 0) - answered)}</strong>
              <span>বাকি আছে</span>
            </div>
            <div>
              <strong>{timeText(remaining)}</strong>
              <span>সময় বাকি</span>
            </div>
          </div>
          <div className="oe-actions">
            <button
              className="oe-btn"
              autoFocus
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              পরীক্ষায় ফিরে যাও
            </button>
            <button
              className="oe-btn oe-primary"
              disabled={busy || inflight.current}
              onClick={() => void persist(true)}
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Check size={16} />
              )}{" "}
              জমা দাও
            </button>
          </div>
        </ExamDialog>
      )}
    </main>
  );
}
