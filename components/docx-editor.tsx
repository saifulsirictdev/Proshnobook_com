"use client";

import { useEffect, useRef, useState } from "react";
import {
  Undo2,
  Redo2,
  Save,
  Eye,
  FileUp,
  FileDown,
  Plus,
  Minus,
  Hash,
} from "lucide-react";
import { docxFileToText } from "@/lib/docx-to-text";
import { parseQuestionsEngine, toPaperItems } from "@/lib/question-parse";
import type { PaperItem } from "@/lib/paper-builder";
import "./docx-editor.css";

type TabId = "home" | "insert" | "draw" | "layout" | "review" | "view";

const TABS: { id: TabId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "insert", label: "Insert" },
  { id: "draw", label: "Draw" },
  { id: "layout", label: "Layout" },
  { id: "review", label: "Review" },
  { id: "view", label: "View" },
];

const FONTS = ["Times New Roman", "Arial", "Kalpurush", "Georgia"];
const SIZES = ["11", "12", "14", "16", "18"];
const COLORS = ["red", "blue", "green", "black", "#8b5cf6", "#0f766e"];

export default function DocxEditor({
  initialText,
  initialHeader,
  onConvert,
}: {
  initialText?: string;
  initialHeader?: Record<string, string>;
  onConvert: (items: PaperItem[], header: Record<string, string>) => void;
}) {
  const [tab, setTab] = useState<TabId>("home");
  const pageRef = useRef<HTMLDivElement>(null);
  const [font, setFont] = useState("Times New Roman");
  const [size, setSize] = useState("14");
  const [zoom, setZoom] = useState(1);
  const [wordCount, setWordCount] = useState(0);
  const [header, setHeader] = useState<Record<string, string>>(
    initialHeader ?? {
      title: "",
      institution: "",
      exam: "",
      class: "",
      subject: "",
      date: "",
    },
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // আগে থেকে দেওয়া টেক্সট বা docx থেকে আনা টেক্সট HTML করে পেজে বসাই
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    if (initialText) {
      el.innerHTML = textToHtml(initialText);
    }
    updateWordCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialText]);

  function updateWordCount() {
    const el = pageRef.current;
    if (!el) return;
    const text = el.innerText || "";
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
  }

  // পেজে ইনলাইন স্টাইল প্রয়োগের helper
  function applyStyle(prop: string, value: string) {
    const el = pageRef.current;
    if (!el) return;
    el.focus();
    try {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(prop, false, value);
    } catch {
      /* execCommand অপশনাল */
    }
    updateWordCount();
  }

  function exec(cmd: string) {
    runCommand(cmd, undefined);
  }
  function runCommand(cmd: string, value?: string) {
    const el = pageRef.current;
    if (!el) return;
    el.focus();
    try {
      if (value !== undefined) document.execCommand(cmd, false, value);
      else document.execCommand(cmd, false);
    } catch {
      /* noop */
    }
    updateWordCount();
  }

  function setFontName(f: string) {
    setFont(f);
    applyStyle("fontName", f);
  }
  function setFontSize(s: string) {
    setSize(s);
    applyStyle("fontSize", s);
  }
  function setColor(c: string) {
    applyStyle("foreColor", c);
  }
  function highlight(c: string) {
    applyStyle("hiliteColor", c);
  }

  // ট্যাব সুইচ
  function switchTab(id: TabId) {
    setTab(id);
  }

  // আপলোড docx
  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg("");
    try {
      const text = await docxFileToText(file);
      const el = pageRef.current;
      if (el) el.innerHTML = textToHtml(text);
      updateWordCount();
      setMsg("docx লোড হয়েছে।");
    } catch (err: any) {
      setMsg(err?.message || "docx পড়তে ব্যর্থ।");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  // পেস্ট টেক্সট
  function onPasteText(text: string) {
    const el = pageRef.current;
    if (!el) return;
    el.innerHTML = textToHtml(text);
    updateWordCount();
    setMsg("টেক্সট পেস্ট হয়েছে।");
  }

  // সেভ (localStorage)
  function save() {
    const el = pageRef.current;
    if (!el) return;
    try {
      localStorage.setItem("docx:content", el.innerHTML);
      localStorage.setItem("docx:header", JSON.stringify(header));
      setMsg("সেভ হয়েছে।");
    } catch {
      setMsg("সেভ হয়নি।");
    }
  }

  // প্রশ্নপত্রে রূপান্তর
  function convert() {
    const el = pageRef.current;
    if (!el) return;
    const raw = el.innerText || "";
    if (!raw.trim()) {
      setMsg("প্রশ্ন লিখুন বা docx লোড করুন।");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const { mcqs, shorts, cqs } = parseQuestionsEngine(raw);
      const items = toPaperItems({ mcqs, shorts, cqs }, `docx-${Date.now().toString(36)}`);
      if (!items.length) {
        setMsg("প্রশ্ন আলাদা করা যায়নি। MCQ/সংক্ষিপ্ত/সৃজনশীল ফরম্যাট চেক করুন।");
        setBusy(false);
        return;
      }
      // হেডার সেভ করে রাখি, প্রশ্নপত্রে পাঠাই
      save();
      onConvert(items, header);
    } catch (err: any) {
      setMsg("রূপান্তর ত্রুটি: " + (err?.message || "অজানা"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="de-root">
      {/* ১. টপ নেভিগেশন বার (dynamic / smart header) */}
      <header className="de-top-navbar">
        <div className="de-nav-left">
          <span className="de-menu-icon">☰</span>
          <div className="de-tab-selector">
            {tab.toUpperCase()} <span className="caret">▼</span>
          </div>
        </div>
        <div className="de-nav-right">
          <button onClick={save} title="সেভ">
            <Save size={20} />
          </button>
          <button onClick={() => exec("undo")} title="Undo">
            <Undo2 size={20} />
          </button>
          <button onClick={() => exec("redo")} title="Redo">
            <Redo2 size={20} />
          </button>
          <button onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))} title="Zoom in">
            <Eye size={20} />
          </button>
        </div>
      </header>

      {/* স্মার্ট হেডার (প্রশ্নপত্র হেডার ফিল্ଡ) */}
      <div className="de-smart-header">
        <label className="de-smart-title">
          হেডার:
          <input
            value={header.title}
            onChange={(e) => setHeader((h) => ({ ...h, title: e.target.value }))}
            placeholder="প্রশ্নপত্রের নাম"
          />
        </label>
        <label>
          প্রতিষ্ঠান:
          <input
            value={header.institution}
            onChange={(e) => setHeader((h) => ({ ...h, institution: e.target.value }))}
            placeholder="স্কুল/কলেজ"
          />
        </label>
        <label>
          পরীক্ষা:
          <input
            value={header.exam}
            onChange={(e) => setHeader((h) => ({ ...h, exam: e.target.value }))}
            placeholder="পরীক্ষার নাম"
          />
        </label>
        <label>
          শ্রেণি:
          <input
            value={header.class}
            onChange={(e) => setHeader((h) => ({ ...h, class: e.target.value }))}
            placeholder="শ্রেণি"
          />
        </label>
        <label>
          বিষয়:
          <input
            value={header.subject}
            onChange={(e) => setHeader((h) => ({ ...h, subject: e.target.value }))}
            placeholder="বিষয়"
          />
        </label>
        <label>
          তারিখ:
          <input
            value={header.date}
            onChange={(e) => setHeader((h) => ({ ...h, date: e.target.value }))}
            placeholder="তারিখ"
          />
        </label>
      </div>

      {/* ২. ডাইনামিক টুলবার (ট্যাব ভিত্তিক) */}
      <div className="de-toolbar-container">
        <div className="de-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`de-tab-item ${tab === t.id ? "active" : ""}`}
              onClick={() => switchTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* HOME */}
        {tab === "home" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <select className="de-tool-select" value={font} onChange={(e) => setFontName(e.target.value)}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select className="de-tool-select" value={size} onChange={(e) => setFontSize(e.target.value)}>
                {SIZES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => exec("bold")}>
                <b>B</b>
              </button>
              <button className="de-tool-btn" onClick={() => exec("italic")}>
                <i>I</i>
              </button>
              <button className="de-tool-btn" onClick={() => exec("underline")}>
                <u>U</u>
              </button>
              <button className="de-tool-btn" onClick={() => exec("strikeThrough")}>
                <s>S</s>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => exec("justifyLeft")} title="Left">
                ≡
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyCenter")} title="Center">
                ≣
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyFull")} title="Justify">
                ☷
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyRight")} title="Right">
                ☰
              </button>
            </div>
            <div className="de-tool-group">
              {COLORS.map((c) => (
                <button key={c} className="de-tool-btn" onClick={() => setColor(c)} title={`Color ${c}`}>
                  <span style={{ color: c, fontSize: 18 }}>A</span>
                </button>
              ))}
              <button className="de-tool-btn" onClick={() => highlight("#fde68a")} title="Highlight">
                🖍️
                <span>Highlight</span>
              </button>
            </div>
          </div>
        )}

        {/* INSERT */}
        {tab === "insert" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => insertBlankPage()}>
                📄
                <span>Blank Page</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertTable()}>
                📊
                <span>Table</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertImage()}>
                🖼️
                <span>Picture</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertPageNo()}>
                <Hash size={18} />
                <span>Page No</span>
              </button>
            </div>
            <div className="de-tool-group">
              <label className="de-tool-btn" title="docx আপলোড">
                <FileUp size={18} />
                <span>Upload docx</span>
                <input type="file" accept=".docx" hidden onChange={onUpload} />
              </label>
              <button className="de-tool-btn" onClick={() => pasteFromClipboard()}>
                📋
                <span>Paste</span>
              </button>
            </div>
          </div>
        )}

        {/* DRAW */}
        {tab === "draw" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => setMsg("Pen: বর্তমানে টেক্সট ডকুমেন্টে অনুপযোগ্য।")}>
                ✏️
                <span>Pen</span>
              </button>
              <button className="de-tool-btn" onClick={() => highlight("#fde68a")}>
                🖍️
                <span>Highlighter</span>
              </button>
              <button className="de-tool-btn" onClick={() => exec("removeFormat")}>
                🧽
                <span>Eraser</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => setColor("blue")}>
                🎨
                <span>Color</span>
              </button>
            </div>
          </div>
        )}

        {/* LAYOUT */}
        {tab === "layout" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => setMsg("Margins: পেজ padding স্টাইলে নিয়ে নেওয়া হয়েছে।")}>
                📏
                <span>Margins</span>
              </button>
              <button className="de-tool-btn" onClick={() => setMsg("Orientation: প্রশ্নপত্রে A4 portrait ব্যবহার হয়।")}>
                🔄
                <span>Orientation</span>
              </button>
              <button className="de-tool-btn" onClick={() => setMsg("Size: A4 স্ট্যান্ডার্ড।")}>
                📄
                <span>Size</span>
              </button>
              <button className="de-tool-btn" onClick={() => exec("indent")}>
                ↔️
                <span>Indent</span>
              </button>
              <button className="de-tool-btn" onClick={() => runCommand("insertHTML", "<p><br/></p>")}>
                ↕️
                <span>Spacing</span>
              </button>
            </div>
          </div>
        )}

        {/* REVIEW */}
        {tab === "review" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => setMsg(`Word count: ${wordCount} টি শব্দ।`)}>
                📖
                <span>Word Count</span>
              </button>
              <button className="de-tool-btn" onClick={() => updateWordCount()}>
                🔢
                <span>Recount</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => clearDoc()}>
                🗑️
                <span>Clear</span>
              </button>
            </div>
          </div>
        )}

        {/* VIEW */}
        {tab === "view" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => setZoom(1)}>
                📖
                <span>100%</span>
              </button>
              <button className="de-tool-btn" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))}>
                <Plus size={18} />
                <span>Zoom In</span>
              </button>
              <button className="de-tool-btn" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))}>
                <Minus size={18} />
                <span>Zoom Out</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => exec("print")}>
                🖨️
                <span>Print</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ৩. ডকুমেন্ট এরিয়া (A4 পেজ) */}
      <main className="de-document-area">
        <div
          ref={pageRef}
          className="de-page"
          contentEditable
          suppressContentEditableWarning
          onInput={updateWordCount}
          style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
        />
      </main>

      {/* এক্সপোর্ট/কনভার্ট বার */}
      <div className="de-convert-bar">
        <span className="de-convert-msg">
          {msg || `Word count: ${wordCount}`}
        </span>
        <button onClick={convert} disabled={busy}>
          {busy ? "প্রক্রিয়া চলছে…" : "প্রশ্নপত্র বানান →"}
        </button>
      </div>
    </div>
  );

  // ---- Insert/utility helpers ----
  function insertBlankPage() {
    const el = pageRef.current;
    if (!el) return;
    el.focus();
    document.execCommand("insertHTML", false, "<div><br/><br/><br/><br/></div>");
  }
  function insertTable() {
    const el = pageRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(
      "insertHTML",
      false,
      "<table border='1' style='border-collapse:collapse;width:100%'><tr><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></table>",
    );
  }
  function insertImage() {
    const el = pageRef.current;
    if (!el) return;
    const url = window.prompt("ইমেজ URL দিন:");
    if (url) {
      el.focus();
      document.execCommand("insertHTML", false, `<img src="${url}" style="max-width:100%"/>`);
    }
  }
  function insertPageNo() {
    const el = pageRef.current;
    if (!el) return;
    el.focus();
    document.execCommand("insertHTML", false, "<p style='text-align:center'>পৃষ্ঠা 1</p>");
  }
  function pasteFromClipboard() {
    navigator.clipboard
      ?.readText()
      .then((t) => onPasteText(t))
      .catch(() => setMsg("ক্লিপবোর্ড পড়তে পারলে ম্যানুয়াল পেস্ট করুন।"));
  }
  function clearDoc() {
    const el = pageRef.current;
    if (!el) return;
    if (!window.confirm("ডকুমেন্ট পরিষ্কার করবেন?")) return;
    el.innerHTML = "";
    updateWordCount();
  }
}

// প্লেইন টেক্সট → বাংলা-বান্ডিং-বাঁধানো HTML (paragraph/heading ধরন অনুমান)
function textToHtml(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines
    .map((line) => {
      const t = line.trim();
      if (!t) return "<p><br/></p>";
      if (/^(সংক্ষিপ্ত\s*উত্তর\s*প্রশ্ন|সৃজনশীল\s*প্রশ্ন|বহুনির্বাচনি|MCQ|Short|Creative)/i.test(t))
        return `<h3>${esc(t)}</h3>`;
      if (t.length < 40 && t.endsWith(":")) return `<h3>${esc(t)}</h3>`;
      return `<p>${esc(t)}</p>`;
    })
    .join("");
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
