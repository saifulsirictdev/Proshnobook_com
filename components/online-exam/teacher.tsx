"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  FileText,
  ListChecks,
  Loader2,
  LockKeyhole,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Share2,
  ShieldCheck,
  Shuffle,
  Trash2,
  Users,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import MathText from "@/components/MathText";
import {
  bn,
  examAPI,
  ExamDialog,
  ExamHeading,
  JoinBox,
  statusName,
  timeText,
  type Catalog,
  type TeacherDetail,
  type TeacherList,
} from "./shared";
import type { DraftExamSettings, ExamSetup } from "@/lib/online-exam";
import type { teacherExamPublishQuote } from "@/lib/online-exam-store";
type PublishQuote = Awaited<ReturnType<typeof teacherExamPublishQuote>>;
const money = (paisa: number) => `৳${(paisa / 100).toFixed(2)}`;

export default function TeacherExams({
  code,
  create = false,
}: {
  code?: string;
  create?: boolean;
}) {
  const [list, setList] = useState<TeacherList>([]),
    [catalog, setCatalog] = useState<Catalog>([]),
    [detail, setDetail] = useState<TeacherDetail | null>(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [tab, setTab] = useState("results"),
    [filter, setFilter] = useState("ALL"),
    [notice, setNotice] = useState(""),
    [qr, setQr] = useState(""),
    [confirm, setConfirm] = useState<"publish" | "close" | null>(null),
    [showKeys, setShowKeys] = useState(false),
    [editing, setEditing] = useState(false),
    [publishQuote, setPublishQuote] = useState<PublishQuote | null>(null),
    [selectedRoll, setSelectedRoll] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError("");
    try {
      if (create)
        setCatalog(
          (await examAPI<{ catalog: Catalog }>("?mode=catalog")).catalog,
        );
      else if (code) setDetail(await examAPI<TeacherDetail>(`?code=${code}`));
      else setList((await examAPI<{ exams: TeacherList }>("")).exams);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [code, create]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (code)
      QRCode.toDataURL(`${location.origin}/join/${code}`, {
        width: 224,
        margin: 1,
        color: { dark: "#183247", light: "#ffffff" },
      })
        .then(setQr)
        .catch(() => {});
  }, [code]);
  useEffect(() => {
    if (!code || detail?.exam.status !== "OPEN") return;
    const timer = setInterval(() => {
      if (!document.hidden && !busy) void load();
    }, 20000);
    return () => clearInterval(timer);
  }, [code, detail?.exam.status, busy, load]);
  async function preparePublish() {
    if (!detail || busy) return;
    setConfirm("publish");
    setPublishQuote(null);
    setBusy(true);
    setError("");
    try {
      setPublishQuote(
        await examAPI<PublishQuote>("", {
          action: "publish-quote",
          code,
          version: detail.exam.version,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function change(
    action: string,
    questionId?: string,
    settings?: DraftExamSettings,
  ) {
    if (!detail || busy || (action === "publish" && !publishQuote?.canAfford))
      return;
    setBusy(true);
    setError("");
    try {
      await examAPI("", {
        action,
        code,
        questionId,
        settings,
        version:
          action === "publish" ? publishQuote?.version : detail.exam.version,
        expectedTotal: action === "publish" ? publishQuote?.total : undefined,
      });
      setConfirm(null);
      setPublishQuote(null);
      setEditing(false);
      await load();
      setNotice(
        action === "publish"
          ? "পরীক্ষা প্রকাশিত হয়েছে। এখন লিংক শেয়ার করতে পারবেন।"
          : action === "close"
            ? "পরীক্ষা বন্ধ হয়েছে। শিক্ষার্থীরা এখন ফলাফল দেখতে পারবে।"
            : action === "settings"
              ? "পরীক্ষার নাম, সময় ও নিয়ম সংরক্ষিত হয়েছে।"
              : "প্রশ্নপত্র সংরক্ষিত হয়েছে।",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("কপি হয়েছে।");
    } catch {
      setError("কপি করা যায়নি। লিংকটি নির্বাচন করে কপি করুন।");
    }
  }
  const e = detail?.exam;
  const submitted = detail?.rows.filter((r) => r.done) ?? [];
  function exportCSV() {
    if (!detail) return;
    const safe = (v: unknown) =>
      `"${String(v)
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""')}"`;
    const rows = [
      [
        "অবস্থান",
        "নাম",
        "রোল",
        "নম্বর",
        "পূর্ণমান",
        "সঠিক",
        "ভুল",
        "ফাঁকা",
        "সময় (সেকেন্ড)",
        "পাতা লুকিয়েছে",
      ],
      ...submitted.map((r) => [
        r.rank,
        r.name,
        r.roll,
        r.score,
        r.total,
        r.correct,
        r.wrong,
        r.blank,
        r.timeSpent,
        r.leaves,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((row) => row.map(safe).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `exam-${code}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <main className="oe-root">
      <ExamHeading
        back={code || create ? "/online-exams" : "/"}
        title={
          create ? "নতুন পরীক্ষা তৈরি করুন" : (e?.title ?? "অনলাইন পরীক্ষা")
        }
        subtitle={
          create
            ? "আপনার ক্লাসের জন্য একটি সুন্দর, সুশৃঙ্খল মূল্যায়ন।"
            : e
              ? `${e.category} · ${e.subjects.join(" · ")} · ${bn(e.questions.length)}টি প্রশ্ন · ${bn(e.minutes)} মিনিট`
              : "পরীক্ষা তৈরি, পরিচালনা ও ফলাফল—এক জায়গায়।"
        }
      >
        {!create && !code && (
          <Link className="oe-btn oe-primary" href="/online-exams/new">
            <Plus size={18} /> নতুন পরীক্ষা
          </Link>
        )}
        {e && (
          <div className="oe-actions oe-no-print">
            <span className={`oe-status oe-${e.status.toLowerCase()}`}>
              {statusName(e.status)}
            </span>
            <button
              className="oe-btn"
              onClick={() => void load()}
              disabled={busy}
            >
              <RefreshCw size={16} /> রিফ্রেশ
            </button>
            {e.status === "DRAFT" && (
              <button
                className="oe-btn"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setEditing(true);
                }}
              >
                <Clock3 size={17} /> সময় ও নিয়ম
              </button>
            )}
            {e.status === "DRAFT" && (
              <button
                className="oe-btn oe-primary"
                onClick={() => void preparePublish()}
                disabled={busy}
              >
                <Radio size={17} /> পরীক্ষা প্রকাশ করুন
              </button>
            )}
            {e.status === "OPEN" && (
              <button
                className="oe-btn oe-danger"
                onClick={() => setConfirm("close")}
                disabled={busy}
              >
                <LockKeyhole size={17} /> পরীক্ষা বন্ধ করুন
              </button>
            )}
          </div>
        )}
      </ExamHeading>
      {e?.status === "DRAFT" && (
        <p className="oe-info">
          প্রশ্ন দেখা ও খসড়া সম্পাদনায় টাকা কাটবে না। প্রকাশের আগে ওয়েবসাইটের
          বিদ্যমান নিয়মে মূল্য ও ব্যালেন্স দেখানো হবে; নিশ্চিত করলে টাকা কেটে
          পরীক্ষা প্রকাশ হবে।
        </p>
      )}
      {e?.publication && (
        <p className="oe-notice">
          প্রকাশের সময় কাটা হয়েছে: {money(e.publication.charged)}।{" "}
          <Link href="/wallet">ওয়ালেটের লেনদেন দেখুন</Link>
        </p>
      )}
      {e && (e.startsAt || e.endsAt) && (
        <div className="oe-info">
          <Clock3 size={18} />
          <p>
            {e.startsAt && (
              <>শুরু: {new Date(e.startsAt).toLocaleString("bn-BD")} · </>
            )}
            {e.endsAt ? (
              <>
                সবার পরীক্ষা শেষ: {new Date(e.endsAt).toLocaleString("bn-BD")}
              </>
            ) : (
              "আপনি বন্ধ করলে ফলাফল প্রকাশ হবে।"
            )}
          </p>
        </div>
      )}
      {error && (
        <div className="oe-alert" role="alert">
          {error} <button onClick={() => void load()}>আবার লোড করুন</button>
        </div>
      )}
      {notice && (
        <div className="oe-notice" role="status">
          <CheckCircle2 size={18} />
          {notice}
          <button aria-label="বার্তা বন্ধ করুন" onClick={() => setNotice("")}>
            <X size={18} />
          </button>
        </div>
      )}
      {loading ? (
        <div className="oe-empty" role="status">
          <Loader2 className="animate-spin" /> তথ্য লোড হচ্ছে…
        </div>
      ) : create ? (
        <ExamWizard catalog={catalog} />
      ) : !code ? (
        <>
          <section className="oe-stat-grid">
            {[
              ["চলমান", list.filter((x) => x.status === "OPEN").length, Radio],
              [
                "খসড়া",
                list.filter((x) => x.status === "DRAFT").length,
                FileText,
              ],
              [
                "সম্পন্ন",
                list.filter((x) => x.status === "CLOSED").length,
                CheckCircle2,
              ],
            ].map(([label, count, Icon]) => {
              const I = Icon as typeof Radio;
              return (
                <div className="oe-stat" key={String(label)}>
                  <span className="oe-stat-icon">
                    <I size={22} />
                  </span>
                  <div>
                    <strong>{bn(Number(count))}</strong>
                    <span>{String(label)}</span>
                  </div>
                </div>
              );
            })}
          </section>
          <div className="oe-section-bar">
            <h2>আপনার পরীক্ষাগুলো</h2>
            <select
              aria-label="পরীক্ষার অবস্থা"
              value={filter}
              onChange={(x) => setFilter(x.target.value)}
            >
              <option value="ALL">সব পরীক্ষা</option>
              <option value="OPEN">চলমান</option>
              <option value="DRAFT">খসড়া</option>
              <option value="CLOSED">সম্পন্ন</option>
            </select>
          </div>
          <section className="oe-exam-list">
            {list
              .filter((x) => filter === "ALL" || x.status === filter)
              .map((x) => (
                <Link
                  key={x.code}
                  href={`/online-exams/${x.code}`}
                  className="oe-exam-card"
                >
                  <span className="oe-list-icon">
                    <ListChecks size={25} />
                  </span>
                  <div>
                    <span className={`oe-status oe-${x.status.toLowerCase()}`}>
                      {statusName(x.status)}
                    </span>
                    <h3>{x.title}</h3>
                    <p>
                      {x.category} · {x.subjects.join(", ")} · {bn(x.count)}টি
                      প্রশ্ন · {bn(x.minutes)} মিনিট
                    </p>
                    <small>
                      {new Date(x.createdAt).toLocaleDateString("bn-BD")} ·{" "}
                      {x.code}
                    </small>
                  </div>
                  <span className="oe-list-arrow">
                    <ArrowRight size={20} />
                  </span>
                </Link>
              ))}
            {!list.filter((x) => filter === "ALL" || x.status === filter)
              .length && (
              <div className="oe-empty">
                <ListChecks size={36} />
                <h3>এখানে এখনো কোনো পরীক্ষা নেই</h3>
                <p>প্রশ্নভান্ডার থেকে আপনার প্রথম MCQ পরীক্ষা তৈরি করুন।</p>
                <Link className="oe-btn oe-primary" href="/online-exams/new">
                  <Plus size={17} /> পরীক্ষা তৈরি করুন
                </Link>
              </div>
            )}
          </section>
          <JoinBox />
        </>
      ) : (
        e && (
          <>
            {e.status === "DRAFT" ? (
              <div className="oe-info oe-no-print">
                <ShieldCheck size={20} />
                <p>
                  <strong>প্রকাশের আগে যাচাই করুন।</strong> প্রশ্ন বদলাতে বা বাদ
                  দিতে পারবেন। প্রকাশের পরে প্রশ্ন ও নিয়ম লক থাকবে।
                </p>
              </div>
            ) : (
              <section className="oe-share oe-panel oe-no-print">
                {qr && (
                  <img
                    src={qr}
                    width={112}
                    height={112}
                    alt="পরীক্ষায় যোগ দেওয়ার QR কোড"
                  />
                )}
                <div>
                  <span className="oe-eyebrow">ক্লাসে শেয়ার করুন</span>
                  <strong className="oe-code">{e.code}</strong>
                  <p>
                    নাম ও রোল দিয়ে যোগ দিন। শিক্ষার্থীর অ্যাকাউন্ট লাগবে না।
                  </p>
                </div>
                <div className="oe-share-actions">
                  <input
                    aria-label="পরীক্ষার লিংক"
                    readOnly
                    value={
                      typeof window !== "undefined"
                        ? `${location.origin}/join/${e.code}`
                        : `/join/${e.code}`
                    }
                    onFocus={(v) => v.target.select()}
                  />
                  <div className="oe-actions">
                    <button
                      className="oe-btn"
                      onClick={() =>
                        void copy(`${location.origin}/join/${e.code}`)
                      }
                    >
                      <Copy size={16} /> লিংক কপি
                    </button>
                    <button
                      className="oe-btn oe-primary"
                      onClick={async () => {
                        const url = `${location.origin}/join/${e.code}`;
                        try {
                          if (navigator.share)
                            await navigator.share({ title: e.title, url });
                          else await copy(url);
                        } catch (err) {
                          if ((err as Error).name !== "AbortError")
                            setError("শেয়ার করা যায়নি। লিংক কপি করুন।");
                        }
                      }}
                    >
                      <Share2 size={16} /> শেয়ার করুন
                    </button>
                  </div>
                </div>
              </section>
            )}
            {e.status !== "DRAFT" && (
              <nav className="oe-tabs oe-no-print" aria-label="পরীক্ষার তথ্য">
                <button
                  className={tab === "results" ? "active" : ""}
                  onClick={() => setTab("results")}
                >
                  <Users size={17} /> ফলাফল <span>{bn(submitted.length)}</span>
                </button>
                <button
                  className={tab === "questions" ? "active" : ""}
                  onClick={() => setTab("questions")}
                >
                  <FileText size={17} /> প্রশ্ন ও উত্তর{" "}
                  <span>{bn(e.questions.length)}</span>
                </button>
              </nav>
            )}
            {e.status === "DRAFT" || tab === "questions" ? (
              <section className="oe-question-list">
                <div className="oe-section-bar">
                  <h2>প্রশ্নপত্রের প্রিভিউ</h2>
                  <label className="oe-key-toggle oe-no-print">
                    <input
                      type="checkbox"
                      checked={showKeys}
                      onChange={(v) => setShowKeys(v.target.checked)}
                    />{" "}
                    উত্তর ও ব্যাখ্যা
                  </label>
                  <button
                    className="oe-btn oe-no-print"
                    onClick={() => window.print()}
                  >
                    <Printer size={16} /> প্রিন্ট / PDF
                  </button>
                </div>
                {e.questions.map((q, i) => (
                  <article className="oe-question oe-panel" key={q.id}>
                    <div className="oe-question-meta">
                      <span>
                        প্রশ্ন {bn(i + 1)} · {q.subject}
                      </span>
                      <span>১ নম্বর</span>
                    </div>
                    <div className="oe-question-stem">
                      <MathText text={q.text} />
                    </div>
                    <div className="oe-options-preview">
                      {q.options.map((o, j) => (
                        <div
                          key={j}
                          className={
                            showKeys && j === q.correct ? "correct" : ""
                          }
                        >
                          <b>{"কখগঘ"[j]}</b>
                          <MathText text={o} />
                          {showKeys && j === q.correct && <Check size={16} />}
                        </div>
                      ))}
                    </div>
                    {showKeys && q.explanation && (
                      <details>
                        <summary>উত্তর ও ব্যাখ্যা</summary>
                        <MathText text={q.explanation} />
                      </details>
                    )}
                    <footer>
                      <small>{q.topic}</small>
                      {e.status === "DRAFT" && (
                        <div className="oe-actions oe-no-print">
                          <button
                            className="oe-btn"
                            disabled={busy}
                            onClick={() => void change("exchange", q.id)}
                          >
                            <Shuffle size={15} /> বদলান
                          </button>
                          <button
                            className="oe-btn oe-danger"
                            disabled={busy || e.questions.length <= 1}
                            onClick={() => void change("remove", q.id)}
                          >
                            <Trash2 size={15} /> বাদ দিন
                          </button>
                        </div>
                      )}
                    </footer>
                  </article>
                ))}
              </section>
            ) : (
              <>
                <section className="oe-stat-grid oe-four">
                  {[
                    ["জমা দিয়েছে", bn(submitted.length)],
                    ["এখন লিখছে", bn(detail.rows.length - submitted.length)],
                    [
                      "গড় নম্বর",
                      submitted.length
                        ? bn(
                            Math.round(
                              (submitted.reduce((s, r) => s + r.score, 0) /
                                submitted.length) *
                                100,
                            ) / 100,
                          )
                        : "—",
                    ],
                    [
                      "সর্বোচ্চ",
                      submitted.length
                        ? `${bn(Math.max(...submitted.map((r) => r.score)))}/${bn(e.questions.length)}`
                        : "—",
                    ],
                  ].map(([l, n]) => (
                    <div className="oe-stat" key={l}>
                      <div>
                        <span>{l}</span>
                        <strong>{n}</strong>
                      </div>
                    </div>
                  ))}
                </section>
                <div className="oe-section-bar">
                  <h2>অবস্থান অনুযায়ী ফলাফল</h2>
                  <div className="oe-actions oe-no-print">
                    <button
                      className="oe-btn"
                      onClick={exportCSV}
                      disabled={!submitted.length}
                    >
                      <Download size={16} /> CSV
                    </button>
                    <button className="oe-btn" onClick={() => window.print()}>
                      <Printer size={16} /> প্রিন্ট / PDF
                    </button>
                  </div>
                </div>
                <div className="oe-table-wrap oe-panel">
                  <table className="oe-table">
                    <thead>
                      <tr>
                        {[
                          "অবস্থান",
                          "নাম / রোল",
                          "নম্বর",
                          "সঠিক · ভুল · ফাঁকা",
                          "সময়",
                          "পাতা লুকিয়েছে",
                          "খাতা",
                        ].map((t) => (
                          <th key={t}>{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.rows.map((r) => (
                        <tr key={r.roll}>
                          <td>{r.done ? bn(r.rank) : "—"}</td>
                          <td>
                            <strong>{r.name}</strong>
                            <small>রোল: {r.roll}</small>
                          </td>
                          <td>
                            {r.done ? (
                              <b>
                                {bn(r.score)} / {bn(r.total)}
                              </b>
                            ) : (
                              <span className="oe-status oe-open">লিখছে</span>
                            )}
                          </td>
                          <td>
                            {bn(r.correct)} · {bn(r.wrong)} · {bn(r.blank)}
                          </td>
                          <td>{timeText(r.timeSpent)}</td>
                          <td>{bn(r.leaves)}</td>
                          <td>
                            <button
                              className="oe-btn oe-no-print"
                              disabled={!r.done}
                              onClick={() =>
                                setSelectedRoll(
                                  selectedRoll === r.roll ? null : r.roll,
                                )
                              }
                            >
                              খাতা দেখুন
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!detail.rows.length && (
                    <div className="oe-empty">
                      <Users size={30} />
                      <h3>এখনো কেউ পরীক্ষা শুরু করেনি</h3>
                      <p>শিক্ষার্থীদের পরীক্ষার লিংক বা কোড দিন।</p>
                    </div>
                  )}
                </div>
                {selectedRoll !== null &&
                  detail.rows
                    .filter((r) => r.roll === selectedRoll)
                    .map((r) => (
                      <section
                        className="oe-participant-review oe-question-list"
                        key={r.roll}
                      >
                        <div className="oe-section-bar">
                          <div>
                            <h2>{r.name} — উত্তরপত্র</h2>
                            <p>
                              রোল: {r.roll} · নম্বর: {bn(r.score)} /{" "}
                              {bn(r.total)}
                            </p>
                          </div>
                          <button
                            className="oe-btn oe-no-print"
                            onClick={() => setSelectedRoll(null)}
                          >
                            <X size={16} /> বন্ধ করুন
                          </button>
                        </div>
                        {e.questions.map((q, i) => (
                          <article className="oe-question oe-panel" key={q.id}>
                            <div className="oe-question-meta">
                              <span>প্রশ্ন {bn(i + 1)}</span>
                              <span>
                                {r.answers[String(i)] === q.correct
                                  ? "সঠিক"
                                  : r.answers[String(i)] === undefined
                                    ? "উত্তর দেয়নি"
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
                                    j === q.correct
                                      ? "correct"
                                      : j === r.answers[String(i)]
                                        ? "incorrect"
                                        : ""
                                  }
                                >
                                  <b>{"কখগঘ"[j]}</b>
                                  <MathText text={o} />
                                  {j === r.answers[String(i)] && (
                                    <small>দেওয়া উত্তর</small>
                                  )}
                                  {j === q.correct && <Check size={16} />}
                                </div>
                              ))}
                            </div>
                            {q.explanation && (
                              <div className="oe-explanation">
                                <MathText text={q.explanation} />
                              </div>
                            )}
                          </article>
                        ))}
                      </section>
                    ))}
                <p className="oe-muted">
                  পাতা লুকিয়েছে: ব্রাউজারের দৃশ্যমানতা বদলানোর সংখ্যা; এটি
                  অনিয়মের প্রমাণ নয়। নাম–রোল শিক্ষার্থীর দেওয়া, যাচাইকৃত পরিচয়
                  নয়। সর্বোচ্চ ৫০০ অংশগ্রহণকারী।
                </p>
              </>
            )}
          </>
        )
      )}
      {editing && e && (
        <DraftSettingsEditor
          initial={e}
          busy={busy}
          error={error}
          onClose={() => setEditing(false)}
          onSave={(settings) => change("settings", undefined, settings)}
        />
      )}
      {confirm && (
        <ExamDialog
          titleId="oe-confirm-title"
          onClose={() => setConfirm(null)}
          disabled={busy}
        >
          <LockKeyhole size={30} />
          {error && (
            <div className="oe-alert" role="alert">
              {error}
            </div>
          )}
          <h2 id="oe-confirm-title">
            {confirm === "publish"
              ? "পরীক্ষা প্রকাশ করবেন?"
              : "পরীক্ষা বন্ধ করবেন?"}
          </h2>
          <p>
            {confirm === "publish"
              ? "প্রকাশের পর প্রশ্ন ও সেটিংস আর বদলানো যাবে না। শিক্ষার্থীরা লিংক দিয়ে যোগ দিতে পারবে।"
              : "চলমান সব পরীক্ষা শেষ হবে এবং সংরক্ষিত উত্তর দিয়ে মূল্যায়ন হবে। সবাই ফলাফল ও সঠিক উত্তর দেখতে পারবে। আবার খোলা যাবে না।"}
          </p>
          {confirm === "publish" && (
            <section aria-label="প্রকাশের খরচ">
              {!publishQuote ? (
                <p role="status">
                  {busy
                    ? "মূল্য ও ব্যালেন্স যাচাই হচ্ছে…"
                    : "মূল্য যাচাই হয়নি। আবার মূল্য দেখুন।"}
                </p>
              ) : (
                <>
                  <p>
                    মোট প্রশ্ন: {bn(publishQuote.count)}টি · প্রতি নতুন MCQ:{" "}
                    {money(publishQuote.unitPrice)}
                  </p>
                  <p>
                    আগে কেনা: {bn(publishQuote.alreadyOwned)}টি (আবার মূল্য
                    কাটবে না)
                  </p>
                  {publishQuote.admin ? (
                    <p>অ্যাডমিন অ্যাকাউন্ট: চার্জ নেই।</p>
                  ) : publishQuote.packageCovered ? (
                    <p>অনুমোদিত সক্রিয় প্যাকেজে অন্তর্ভুক্ত: চার্জ নেই।</p>
                  ) : null}
                  <p>
                    বর্তমান ব্যালেন্স:{" "}
                    <strong>{money(publishQuote.balance)}</strong>
                  </p>
                  <p>
                    এখন কাটা হবে: <strong>{money(publishQuote.total)}</strong>
                  </p>
                  {publishQuote.canAfford ? (
                    <p>
                      প্রকাশের পর ব্যালেন্স:{" "}
                      {money(publishQuote.balance - publishQuote.total)}
                    </p>
                  ) : (
                    <p role="alert">
                      ব্যালেন্স পর্যাপ্ত নয়।{" "}
                      <Link
                        href="/wallet"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        ওয়ালেটে রিচার্জ করুন
                      </Link>
                      , তারপর আবার মূল্য দেখুন।
                    </p>
                  )}
                  <p>
                    শুধু এই পরীক্ষা প্রকাশের সময় একবার টাকা কাটবে; শিক্ষার্থীর
                    সংখ্যা বা পুনরায় লিংক খোলার জন্য টাকা কাটবে না।
                  </p>
                </>
              )}
              <button
                className="oe-btn"
                disabled={busy}
                onClick={() => void preparePublish()}
              >
                আবার মূল্য দেখুন
              </button>
            </section>
          )}
          <div className="oe-actions">
            <button
              className="oe-btn"
              autoFocus
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              ফিরে যান
            </button>
            <button
              className="oe-btn oe-primary"
              disabled={
                busy || (confirm === "publish" && !publishQuote?.canAfford)
              }
              onClick={() => void change(confirm)}
            >
              {busy ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Check size={17} />
              )}{" "}
              {confirm === "publish"
                ? publishQuote?.total === 0
                  ? "বিনা চার্জে প্রকাশ করুন"
                  : "টাকা কেটে প্রকাশ করুন"
                : "নিশ্চিত করুন"}
            </button>
          </div>
        </ExamDialog>
      )}
    </main>
  );
}

function DraftSettingsEditor({
  initial,
  busy,
  error,
  onClose,
  onSave,
}: {
  initial: DraftExamSettings;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (settings: DraftExamSettings) => Promise<void>;
}) {
  const [value, setValue] = useState<DraftExamSettings>({
    title: initial.title,
    minutes: initial.minutes,
    negative: initial.negative,
    startsAt: initial.startsAt,
    endsAt: initial.endsAt,
  });
  return (
    <ExamDialog
      titleId="oe-edit-settings-title"
      onClose={onClose}
      disabled={busy}
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void onSave(value);
        }}
      >
        <h2 id="oe-edit-settings-title">পরীক্ষার সময় ও নিয়ম</h2>
        <p>
          শুধু খসড়ায় পরিবর্তন করা যাবে। বাছাই করা প্রশ্নগুলো অপরিবর্তিত থাকবে।
        </p>
        {error && (
          <div className="oe-alert" role="alert">
            {error}
          </div>
        )}
        <label>
          পরীক্ষার নাম
          <input
            autoFocus
            value={value.title}
            required
            minLength={3}
            maxLength={120}
            onChange={(ev) =>
              setValue((p) => ({ ...p, title: ev.target.value }))
            }
          />
        </label>
        <label>
          প্রতি শিক্ষার্থীর সময় (মিনিট)
          <input
            type="number"
            min={1}
            max={180}
            required
            value={value.minutes}
            onChange={(ev) =>
              setValue((p) => ({ ...p, minutes: Number(ev.target.value) }))
            }
          />
        </label>
        <label>
          ভুল উত্তরের জন্য নম্বর কাটা
          <select
            value={value.negative}
            onChange={(ev) =>
              setValue((p) => ({
                ...p,
                negative: Number(
                  ev.target.value,
                ) as DraftExamSettings["negative"],
              }))
            }
          >
            <option value={0}>নেই</option>
            <option value={0.25}>০.২৫ নম্বর</option>
            <option value={0.5}>০.৫ নম্বর</option>
          </select>
        </label>
        <label>
          সবার জন্য শুরুর সময় (ঐচ্ছিক)
          <input
            type="datetime-local"
            value={localScheduleValue(value.startsAt)}
            onChange={(ev) =>
              setValue((p) => ({
                ...p,
                startsAt: ev.target.value
                  ? new Date(ev.target.value).toISOString()
                  : null,
              }))
            }
          />
        </label>
        <label>
          সবার জন্য শেষের সময় (ঐচ্ছিক)
          <input
            type="datetime-local"
            value={localScheduleValue(value.endsAt)}
            onChange={(ev) =>
              setValue((p) => ({
                ...p,
                endsAt: ev.target.value
                  ? new Date(ev.target.value).toISOString()
                  : null,
              }))
            }
          />
        </label>
        <div className="oe-actions">
          <button
            type="button"
            className="oe-btn"
            disabled={busy}
            onClick={onClose}
          >
            বাতিল করুন
          </button>
          <button className="oe-btn oe-primary" disabled={busy}>
            {busy ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Check size={16} />
            )}{" "}
            সেটিংস সেভ করুন
          </button>
        </div>
      </form>
    </ExamDialog>
  );
}

function localScheduleValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function ExamWizard({ catalog }: { catalog: Catalog }) {
  const [step, setStep] = useState(0),
    [setup, setSetup] = useState<ExamSetup>({
      title: "",
      category: "",
      subjects: [],
      topics: [],
      count: 25,
      minutes: 25,
      negative: 0,
      startsAt: null,
      endsAt: null,
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const steps = ["শ্রেণি", "বিষয়", "অধ্যায়", "সেটিংস", "যাচাই"];
  const categories = [...new Set(catalog.map((c) => c.category))];
  const subjects = [
    ...new Set(
      catalog
        .filter((c) => c.category === setup.category)
        .map((c) => c.subject),
    ),
  ];
  const scopes = catalog.filter(
    (c) => c.category === setup.category && setup.subjects.includes(c.subject),
  );
  const topics = [...new Set(scopes.map((c) => c.topic))];
  function toggleSubject(s: string) {
    setSetup((p) => ({
      ...p,
      subjects: p.subjects.includes(s)
        ? p.subjects.filter((x) => x !== s)
        : p.subjects.length < 4
          ? [...p.subjects, s]
          : p.subjects,
      topics: [],
    }));
  }
  const valid =
    step === 0
      ? !!setup.category
      : step === 1
        ? setup.subjects.length > 0
        : step === 2
          ? setup.topics.length > 0
          : step === 3
            ? Number.isInteger(setup.count) &&
              setup.count >= Math.max(1, setup.subjects.length) &&
              setup.count <= 100 &&
              Number.isInteger(setup.minutes) &&
              setup.minutes >= 1 &&
              setup.minutes <= 180 &&
              (!setup.startsAt ||
                !setup.endsAt ||
                Date.parse(setup.endsAt) > Date.parse(setup.startsAt))
            : setup.title.trim().length >= 3;
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await examAPI<{ exam: { code: string } }>("", {
        action: "create",
        setup: { ...setup, title: setup.title.trim() },
      });
      location.assign(`/online-exams/${r.exam.code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="oe-wizard">
      <ol className="oe-stepper">
        {steps.map((s, i) => (
          <li
            key={s}
            className={i === step ? "active" : i < step ? "complete" : ""}
            aria-current={i === step ? "step" : undefined}
          >
            <span>{i < step ? <Check size={14} /> : bn(i + 1)}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className="oe-wizard-layout">
        <section className="oe-step-content">
          <span className="oe-eyebrow">ধাপ {bn(step + 1)} / ৫</span>
          <h2>
            {
              [
                "কোন শ্রেণির পরীক্ষা নেবেন?",
                "কোন বিষয়ে পরীক্ষা নেবেন?",
                "কোন অধ্যায় থেকে প্রশ্ন আসবে?",
                "প্রশ্ন, সময় ও নিয়ম ঠিক করুন",
                "সব ঠিক আছে? প্রিভিউ তৈরি করুন",
              ][step]
            }
          </h2>
          <p className="oe-muted">
            {
              [
                "অনুমোদিত MCQ আছে এমন শ্রেণিগুলো দেখানো হচ্ছে।",
                "এক বা একাধিক বিষয় বাছুন—সর্বোচ্চ ৪টি।",
                "পছন্দের অধ্যায়গুলো বেছে নিন—সর্বোচ্চ ৬০টি।",
                "প্রতি প্রশ্নে ১ নম্বর। প্রশ্নসংখ্যা অনুযায়ী সময় নিজে ঠিক করতে পারবেন।",
                "আগে খসড়া সেভ হবে। প্রশ্ন যাচাই করে তারপর প্রকাশ করবেন।",
              ][step]
            }
          </p>
          {step === 0 && (
            <div className="oe-choice-grid">
              {categories.map((c) => (
                <button
                  key={c}
                  className={`oe-choice ${setup.category === c ? "selected" : ""}`}
                  onClick={() =>
                    setSetup((p) => ({
                      ...p,
                      category: c,
                      subjects: [],
                      topics: [],
                    }))
                  }
                >
                  <span className="oe-radio">
                    {setup.category === c && <span />}
                  </span>
                  <div>
                    <strong>{c}</strong>
                    <small>
                      {bn(
                        new Set(
                          catalog
                            .filter((x) => x.category === c)
                            .map((x) => x.subject),
                        ).size,
                      )}
                      টি বিষয়
                    </small>
                  </div>
                </button>
              ))}
              {!categories.length && (
                <div className="oe-empty">
                  অনুমোদিত MCQ-এর শ্রেণি পাওয়া যায়নি। প্রশাসক প্রশ্ন যোগ করলে
                  এখানে দেখা যাবে।
                </div>
              )}
            </div>
          )}
          {step === 1 && (
            <div className="oe-choice-grid">
              {subjects.map((s) => (
                <button
                  key={s}
                  aria-pressed={setup.subjects.includes(s)}
                  className={`oe-choice ${setup.subjects.includes(s) ? "selected" : ""}`}
                  onClick={() => toggleSubject(s)}
                >
                  <span className="oe-radio">
                    {setup.subjects.includes(s) && <Check size={15} />}
                  </span>
                  <div>
                    <strong>{s}</strong>
                    <small>
                      {bn(
                        scopes.filter((c) => c.subject === s).length ||
                          catalog.filter(
                            (c) =>
                              c.category === setup.category && c.subject === s,
                          ).length,
                      )}
                      টি অধ্যায়
                    </small>
                  </div>
                </button>
              ))}
            </div>
          )}
          {step === 2 && (
            <>
              <div className="oe-section-bar">
                <span>{bn(setup.topics.length)}টি নির্বাচিত</span>
                <button
                  className="oe-btn"
                  onClick={() =>
                    setSetup((p) => ({
                      ...p,
                      topics: p.topics.length ? [] : topics.slice(0, 60),
                    }))
                  }
                >
                  {setup.topics.length ? "নির্বাচন মুছুন" : "সব নিন"}
                </button>
              </div>
              {setup.subjects.map((s) => (
                <section key={s} className="oe-panel oe-topic-group">
                  <h3>{s}</h3>
                  <div className="oe-chips">
                    {[
                      ...new Set(
                        scopes
                          .filter((c) => c.subject === s)
                          .map((c) => c.topic),
                      ),
                    ].map((t) => (
                      <button
                        key={t}
                        aria-pressed={setup.topics.includes(t)}
                        className={setup.topics.includes(t) ? "selected" : ""}
                        onClick={() =>
                          setSetup((p) => ({
                            ...p,
                            topics: p.topics.includes(t)
                              ? p.topics.filter((x) => x !== t)
                              : p.topics.length < 60
                                ? [...p.topics, t]
                                : p.topics,
                          }))
                        }
                      >
                        {setup.topics.includes(t) ? (
                          <Check size={15} />
                        ) : (
                          <Plus size={15} />
                        )}{" "}
                        {t}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
          {step === 3 && (
            <div className="oe-settings">
              <section className="oe-panel">
                <h3>
                  <ListChecks size={18} /> প্রশ্ন
                </h3>
                <label>
                  বহুনির্বাচনি প্রশ্ন (MCQ)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={setup.count}
                    onChange={(e) =>
                      setSetup((p) => ({ ...p, count: Number(e.target.value) }))
                    }
                  />
                </label>
                <div className="oe-chips">
                  {[10, 25, 50, 100].map((n) => (
                    <button
                      className={setup.count === n ? "selected" : ""}
                      key={n}
                      onClick={() => setSetup((p) => ({ ...p, count: n }))}
                    >
                      {bn(n)}টি
                    </button>
                  ))}
                </div>
              </section>
              <section className="oe-panel">
                <h3>
                  <Clock3 size={18} /> সময়
                </h3>
                <label>
                  প্রতি শিক্ষার্থী যত মিনিট পাবে
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={setup.minutes}
                    onChange={(e) =>
                      setSetup((p) => ({
                        ...p,
                        minutes: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <div className="oe-chips">
                  {[15, 30, 45, 60].map((n) => (
                    <button
                      className={setup.minutes === n ? "selected" : ""}
                      key={n}
                      onClick={() => setSetup((p) => ({ ...p, minutes: n }))}
                    >
                      {bn(n)} মিনিট
                    </button>
                  ))}
                </div>
              </section>
              <section className="oe-panel">
                <h3>
                  <ShieldCheck size={18} /> নিয়ম
                </h3>
                <label>
                  ভুল উত্তরের জন্য নম্বর কাটা
                  <select
                    value={setup.negative}
                    onChange={(e) =>
                      setSetup((p) => ({
                        ...p,
                        negative: Number(
                          e.target.value,
                        ) as ExamSetup["negative"],
                      }))
                    }
                  >
                    <option value={0}>নেই</option>
                    <option value={0.25}>০.২৫ নম্বর</option>
                    <option value={0.5}>০.৫ নম্বর</option>
                  </select>
                </label>
                <label>
                  সবার জন্য শুরুর সময় (ঐচ্ছিক)
                  <input
                    type="datetime-local"
                    value={localScheduleValue(setup.startsAt)}
                    onChange={(e) =>
                      setSetup((p) => ({
                        ...p,
                        startsAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      }))
                    }
                  />
                </label>
                <label>
                  সবার জন্য শেষের সময় (ঐচ্ছিক)
                  <input
                    type="datetime-local"
                    value={localScheduleValue(setup.endsAt)}
                    onChange={(e) =>
                      setSetup((p) => ({
                        ...p,
                        endsAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      }))
                    }
                  />
                </label>
                <p className="oe-muted">
                  সময় আপনার ডিভাইসের স্থানীয় সময় অনুযায়ী। শেষের সময় দিলে সবার
                  পরীক্ষা তখনই বন্ধ হবে, ব্যক্তিগত সময় বাকি থাকলেও। খালি রাখলে
                  আপনি বন্ধ করবেন।
                </p>
              </section>
            </div>
          )}
          {step === 4 && (
            <section className="oe-panel oe-review-setup">
              <label>
                পরীক্ষার নাম
                <input
                  required
                  minLength={3}
                  maxLength={120}
                  value={setup.title}
                  placeholder="যেমন: গণিত — সাপ্তাহিক মূল্যায়ন"
                  onChange={(e) =>
                    setSetup((p) => ({ ...p, title: e.target.value }))
                  }
                />
              </label>
              <div className="oe-review-facts">
                <h3>পরীক্ষার সারসংক্ষেপ</h3>
                <p>
                  {setup.category} · {setup.subjects.join(" · ")}
                </p>
                <p>
                  {bn(setup.topics.length)}টি অধ্যায় · {bn(setup.count)}টি
                  প্রশ্ন · {bn(setup.minutes)} মিনিট
                </p>
                <p>
                  নেগেটিভ মার্কিং: {setup.negative ? bn(setup.negative) : "নেই"}
                </p>
                <p>
                  শুরু:{" "}
                  {setup.startsAt
                    ? new Date(setup.startsAt).toLocaleString("bn-BD")
                    : "প্রকাশের পর শিক্ষার্থী শুরু করতে পারবে"}
                </p>
                <p>
                  শেষ:{" "}
                  {setup.endsAt
                    ? new Date(setup.endsAt).toLocaleString("bn-BD")
                    : "আপনি বন্ধ করলে"}
                </p>
              </div>
              <h3>শিক্ষার্থীরা যেভাবে অংশ নেবে</h3>
              <ul>
                <li>আপনার লিংক বা কোড দিয়ে নাম ও রোল লিখবে; লগইন লাগবে না।</li>
                <li>
                  এক রোলে একবার যোগ দেওয়া যাবে। ফিরে আসতে একই ব্রাউজার ও মূল
                  লিংক ব্যবহার করবে।
                </li>
                <li>পরীক্ষা শুরু করলে সময় চলতে থাকবে, পেজ ছেড়ে গেলেও।</li>
                <li>
                  উত্তর সেভ হলে নিশ্চিত বার্তা দেখাবে; ইন্টারনেট বিচ্ছিন্ন থাকলে
                  সময় থামবে না।
                </li>
                <li>পরীক্ষা বন্ধ হলে নম্বর ও সঠিক উত্তর দেখতে পাবে।</li>
              </ul>
              <p className="oe-muted">
                এখন কেবল MCQ পরীক্ষা। প্রতি পরীক্ষায় সর্বোচ্চ ৫০০ জন। পরিচয়
                শিক্ষার্থীর দেওয়া; এটি পরিচয়-যাচাই বা পূর্ণ প্রোক্টরিং ব্যবস্থা
                নয়।
              </p>
            </section>
          )}
        </section>
        <aside className="oe-summary oe-panel">
          <span className="oe-eyebrow">আপনার পরীক্ষা</span>
          <div className="oe-summary-numbers">
            <div>
              <strong>{bn(setup.count)}</strong>
              <span>প্রশ্ন</span>
            </div>
            <div>
              <strong>{bn(setup.minutes)}</strong>
              <span>মিনিট</span>
            </div>
            <div>
              <strong>{bn(setup.count)}</strong>
              <span>নম্বর</span>
            </div>
          </div>
          <dl>
            <dt>শ্রেণি</dt>
            <dd>{setup.category || "বাছুন"}</dd>
            <dt>বিষয়</dt>
            <dd>{setup.subjects.join(", ") || "বাছুন"}</dd>
            <dt>অধ্যায়</dt>
            <dd>{bn(setup.topics.length)}টি</dd>
            <dt>নেগেটিভ মার্কিং</dt>
            <dd>{setup.negative ? bn(setup.negative) : "নেই"}</dd>
            <dt>ফলাফল</dt>
            <dd>পরীক্ষা বন্ধ হলে</dd>
          </dl>
          <p>
            <ShieldCheck size={16} /> শুধু অনুমোদিত প্রশ্ন ব্যবহার করা হবে।
          </p>
        </aside>
      </div>
      {error && (
        <div className="oe-alert" role="alert">
          {error}
        </div>
      )}
      <footer className="oe-wizard-footer">
        <button
          className="oe-btn"
          disabled={step === 0 || busy}
          onClick={() => {
            setStep((s) => s - 1);
            setError("");
          }}
        >
          <ArrowLeft size={17} /> পেছনে
        </button>
        <span>{bn(step + 1)} / ৫</span>
        <button
          className="oe-btn oe-primary"
          disabled={!valid || busy}
          onClick={() => (step < 4 ? setStep((s) => s + 1) : void save())}
        >
          {busy ? (
            <Loader2 className="animate-spin" size={17} />
          ) : step === 4 ? (
            <FileText size={17} />
          ) : null}
          {step === 4 ? "খসড়া ও প্রিভিউ তৈরি করুন" : "পরের ধাপ"}
          <ArrowRight size={17} />
        </button>
      </footer>
    </div>
  );
}
