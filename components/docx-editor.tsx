"use client";

import { useEffect, useRef, useState } from "react";
import {
  Undo2,
  Redo2,
  Save,
  Eye,
  FileUp,
  Plus,
  Minus,
  Hash,
  List,
  ListOrdered,
  ListTree,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  IndentDecrease,
  IndentIncrease,
  Pilcrow,
  Search,
  Volume2,
} from "lucide-react";
import { docxFileToText } from "@/lib/docx-to-text";
import { parseQuestionsEngine, toPaperItems } from "@/lib/question-parse";
import type { PaperItem } from "@/lib/paper-builder";
import "./docx-editor.css";

type TabId = "home" | "insert" | "draw" | "layout" | "design" | "review" | "view";

const TABS: { id: TabId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "insert", label: "Insert" },
  { id: "draw", label: "Draw" },
  { id: "layout", label: "Layout" },
  { id: "design", label: "Design" },
  { id: "review", label: "Review" },
  { id: "view", label: "View" },
];

const FONTS = ["Times New Roman", "Arial", "Kalpurush", "Georgia"];
const SIZES = ["11", "12", "14", "16", "18"];
const LINE_HEIGHTS = [1.6, 1.15, 1.5, 2];
const PAGE_THEMES = [
  { name: "সাদা", bg: "#ffffff", color: "#000000" },
  { name: "উষ্ণ", bg: "#fff8e7", color: "#000000" },
  { name: "নীলচে", bg: "#eef4ff", color: "#000000" },
];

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
  const [menuOpen, setMenuOpen] = useState(false);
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
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false });
  const [showMarks, setShowMarks] = useState(false);
  const [watermark, setWatermark] = useState(false);
  const [themeIdx, setThemeIdx] = useState(0);
  const [lineHeightIdx, setLineHeightIdx] = useState(0);
  const [colorVal, setColorVal] = useState("#000000");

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

  // সিলেকশনের B/I/U অবস্থা পড়ে টুলবারের active চিহ্ন আপডেট করি
  function refreshFmt() {
    try {
      setFmt({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
      });
    } catch {
      /* noop */
    }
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
    refreshFmt();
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

  // ফন্ট সাইজ − / + ধাপে বদলাই
  function fontSizeStep(d: number) {
    const i = SIZES.indexOf(size);
    const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, (i < 0 ? 2 : i) + d))];
    setFontSize(next);
  }
  // Aa: ফন্ট পরিবার ঘুরিয়ে বদলাই
  function cycleFont() {
    const i = FONTS.indexOf(font);
    setFontName(FONTS[(i + 1) % FONTS.length]);
  }
  function clearFormat() {
    exec("removeFormat");
  }
  function applyNormalStyle() {
    exec("removeFormat");
    setFont("Times New Roman");
    setSize("14");
    setMsg("Normal style প্রয়োগ হয়েছে।");
  }

  // লাইন স্পেসিং ঘুরিয়ে বদলাই
  function cycleLineSpacing() {
    const next = (lineHeightIdx + 1) % LINE_HEIGHTS.length;
    setLineHeightIdx(next);
    const el = pageRef.current;
    if (el) el.style.lineHeight = String(LINE_HEIGHTS[next]);
    setMsg(`লাইন স্পেসিং: ${LINE_HEIGHTS[next]}`);
  }
  // ¶ চিহ্ন দেখান/লুকান
  function toggleMarks() {
    setShowMarks((m) => !m);
  }
  // Text Direction বাম↔ডান
  function toggleDirection() {
    const el = pageRef.current;
    if (!el) return;
    el.dir = el.dir === "rtl" ? "ltr" : "rtl";
    setMsg(el.dir === "rtl" ? "Text Direction: ডান থেকে বাম।" : "Text Direction: বাম থেকে ডান।");
  }

  // Find & Replace (প্রথম মিল খুঁজে বদলাই)
  function findReplace() {
    const el = pageRef.current;
    if (!el) return;
    const q = window.prompt("খুঁজুন:");
    if (!q) return;
    el.focus();
    let found = false;
    try {
      // window.find ব্রাউজার-নির্ভর (non-standard) — না থাকলে false
      const win = window as unknown as { find?: (q: string) => boolean };
      found = win.find ? win.find(q) : false;
    } catch {
      found = false;
    }
    if (!found) {
      setMsg(`"${q}" পাওয়া যায়নি।`);
      return;
    }
    const r = window.prompt(`"${q}" এর বদলে কী লিখবেন? (খালি রাখলে শুধু খোঁজা হবে)`);
    if (r) {
      try {
        document.execCommand("insertText", false, r);
      } catch {
        /* noop */
      }
      setMsg("বদলানো হয়েছে।");
    } else {
      setMsg("পাওয়া গেছে।");
    }
    updateWordCount();
  }
  // Text-To-Speech (সিলেকশন বা পুরো পেজ পড়ে শোনাই)
  function speak() {
    const el = pageRef.current;
    const sel = window.getSelection()?.toString() || "";
    const text = sel.trim() || el?.innerText || "";
    if (!text.trim()) {
      setMsg("পড়ার মতো টেক্সট নেই।");
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "bn-BD";
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      setMsg("পড়ে শোনানো হচ্ছে…");
    } catch {
      setMsg("Text-To-Speech চালানো যায়নি।");
    }
  }
  function selectAllText() {
    exec("selectAll");
  }

  // Insert helpers
  function insertToc() {
    runCommand("insertHTML", "<p><b>সূচিপত্র</b></p><p>১. </p><p>২. </p><p>৩. </p>");
  }
  function insertShape() {
    runCommand(
      "insertHTML",
      `<span style="display:inline-block;width:120px;height:60px;border:2px solid #1f6fd9;border-radius:10px;">&nbsp;</span><p></p>`,
    );
  }
  function insertLink() {
    const url = window.prompt("লিংক URL দিন:");
    if (url) runCommand("createLink", url);
  }
  function insertBookmark() {
    const name = window.prompt("বুকমার্কের নাম:");
    if (name) runCommand("insertHTML", `<a name="${esc(name)}">🔖 ${esc(name)}</a>`);
  }
  function insertComment() {
    runCommand("insertHTML", `<span style="background:#fef08a;">[মন্তব্য] </span>`);
  }
  function insertFootnote() {
    runCommand("insertHTML", "<sup>[১]</sup>");
  }
  function insertEndnote() {
    runCommand("insertHTML", "<sup>[টীকা]</sup>");
  }
  function insertHeaderLine() {
    runCommand("insertHTML", `<p style="text-align:center"><b>শিরোনাম</b></p>`);
  }
  function insertFooterLine() {
    runCommand("insertHTML", `<p style="text-align:center;color:#666">— পৃষ্ঠা শেষ —</p>`);
  }
  function insertSectionBreak() {
    runCommand("insertHTML", "<hr/>");
  }

  // Design: থিম ঘুরিয়ে বদলাই
  function cycleTheme() {
    const next = (themeIdx + 1) % PAGE_THEMES.length;
    setThemeIdx(next);
    const el = pageRef.current;
    if (el) {
      el.style.backgroundColor = PAGE_THEMES[next].bg;
      el.style.color = PAGE_THEMES[next].color;
    }
    setMsg(`থিম: ${PAGE_THEMES[next].name}`);
  }
  function setPageColor(c: string) {
    const el = pageRef.current;
    if (el) el.style.backgroundColor = c;
  }
  function toggleWatermark() {
    setWatermark((w) => !w);
    setMsg(watermark ? "Watermark বন্ধ।" : "Watermark চালু।");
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
      {/* ১. টপ নেভিগেশন বার — WPS নীল বার, ট্যাব পিল ড্রপডাউন */}
      <header className="de-top-navbar">
        <div className="de-nav-left">
          <span className="de-menu-icon">☰</span>
          <div className="de-tab-picker">
            <button
              className="de-tab-selector"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              title="ট্যাব বদলান"
            >
              {TABS.find((t) => t.id === tab)?.label} <span className="caret">▼</span>
            </button>
            {menuOpen && (
              <>
                <button
                  className="de-tab-menu-backdrop"
                  aria-label="মেনু বন্ধ করুন"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="de-tab-menu" role="listbox">
                  {TABS.map((t) => (
                    <button
                      key={t.id}
                      className={`de-tab-menu-item ${tab === t.id ? "active" : ""}`}
                      onClick={() => {
                        switchTab(t.id);
                        setMenuOpen(false);
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </>
            )}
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

      {/* স্মার্ট হেডার (প্রশ্নপত্র হেডার ফিল্ড) */}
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

      {/* ২. ডাইনামিক টুলবার (ট্যাব ভিত্তিক রিবন) */}
      <div className="de-toolbar-container">
        {/* HOME */}
        {tab === "home" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <select className="de-tool-select de-font-select" value={font} onChange={(e) => setFontName(e.target.value)}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select className="de-tool-select de-size-select" value={size} onChange={(e) => setFontSize(e.target.value)}>
                {SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s} pt
                  </option>
                ))}
              </select>
              <button className="de-tool-btn de-step-btn" onClick={() => fontSizeStep(-1)} title="ফন্ট ছোট করুন">
                −
              </button>
              <button className="de-tool-btn de-step-btn" onClick={() => fontSizeStep(1)} title="ফন্ট বড় করুন">
                +
              </button>
              <button className="de-tool-btn" onClick={cycleFont} title="ফন্ট বদলান">
                <span className="de-aa">Aa</span>
              </button>
              <button className="de-tool-btn" onClick={clearFormat} title="Clear formatting">
                🧹
                <span>Clear</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className={`de-tool-btn ${fmt.bold ? "active" : ""}`} onClick={() => exec("bold")} title="Bold">
                <b>B</b>
              </button>
              <button className={`de-tool-btn ${fmt.italic ? "active" : ""}`} onClick={() => exec("italic")} title="Italic">
                <i>I</i>
              </button>
              <button
                className={`de-tool-btn ${fmt.underline ? "active" : ""}`}
                onClick={() => exec("underline")}
                title="Underline"
              >
                <u>U</u>
              </button>
              <button className="de-tool-btn" onClick={() => exec("strikeThrough")} title="Strikethrough">
                <s>S</s>
              </button>
              <button className="de-tool-btn" onClick={() => exec("subscript")} title="Subscript">
                X₂
              </button>
              <button className="de-tool-btn" onClick={() => exec("superscript")} title="Superscript">
                X²
              </button>
              <button className="de-tool-btn" onClick={() => highlight("#fde68a")} title="Highlight">
                🖍️
              </button>
              <label className="de-tool-btn de-color-tool" title="Font color">
                <span className="de-color-a" style={{ borderBottomColor: colorVal }}>
                  a
                </span>
                <input
                  type="color"
                  value={colorVal}
                  onChange={(e) => {
                    setColorVal(e.target.value);
                    setColor(e.target.value);
                  }}
                />
              </label>
              <button
                className="de-tool-btn"
                onClick={() => setMsg("Text Effects: এই এডিটরে এখনো নেই।")}
                title="Text Effects"
              >
                <span className="de-textfx">
                  A<span className="de-gear">⚙</span>
                </span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => exec("insertUnorderedList")} title="Bullet list">
                <List size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("insertOrderedList")} title="Numbered list">
                <ListOrdered size={20} />
              </button>
              <button
                className="de-tool-btn"
                onClick={() => runCommand("insertHTML", "<ol><li><ol><li>&nbsp;</li></ol></li><li>&nbsp;</li></ol>")}
                title="Multilevel list"
              >
                <ListTree size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("outdent")} title="Indent কমান">
                <IndentDecrease size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("indent")} title="Indent বাড়ান">
                <IndentIncrease size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyLeft")} title="Left">
                <AlignLeft size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyCenter")} title="Center">
                <AlignCenter size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyRight")} title="Right">
                <AlignRight size={20} />
              </button>
              <button className="de-tool-btn" onClick={() => exec("justifyFull")} title="Justify">
                <AlignJustify size={20} />
              </button>
              <button className="de-tool-btn" onClick={cycleLineSpacing} title="Line spacing">
                ↕️
              </button>
              <button
                className={`de-tool-btn ${showMarks ? "active" : ""}`}
                onClick={toggleMarks}
                title="Formatting চিহ্ন দেখান/লুকান"
              >
                <Pilcrow size={20} />
              </button>
              <button
                className="de-tool-btn"
                onClick={() => setMsg("Paragraph সেটিংস: পেজ padding স্টাইলে নিয়ে নেওয়া হয়েছে।")}
                title="Paragraph settings"
              >
                ⚙️
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn de-style-btn" onClick={applyNormalStyle} title="Normal style">
                <span className="de-style-a">A</span>
                <span>Normal</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={findReplace} title="Find & Replace">
                <Search size={20} />
                <span>Find &amp; Replace</span>
              </button>
              <button className="de-tool-btn" onClick={speak} title="Text-To-Speech">
                <Volume2 size={20} />
                <span>Text-To-Speech</span>
              </button>
              <button className="de-tool-btn" onClick={selectAllText} title="Select All">
                🔲
                <span>Select All</span>
              </button>
            </div>
          </div>
        )}

        {/* INSERT */}
        {tab === "insert" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={insertToc}>
                📑
                <span>Table of Contents</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertTable()}>
                📊
                <span>Table</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertImage()}>
                🖼️
                <span>Picture</span>
              </button>
              <button className="de-tool-btn" onClick={insertShape}>
                ⬜
                <span>Shape</span>
              </button>
              <button
                className="de-tool-btn"
                onClick={() => setMsg("Free Draw: বর্তমানে টেক্সট ডকুমেন্টে অনুপযোগ্য।")}
              >
                ✏️
                <span>Free Draw</span>
              </button>
              <button className="de-tool-btn" onClick={insertLink}>
                🔗
                <span>Link</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={insertBookmark}>
                🔖
                <span>Bookmark</span>
              </button>
              <button className="de-tool-btn" onClick={insertComment}>
                💬
                <span>Comment</span>
              </button>
              <button className="de-tool-btn" onClick={insertFootnote}>
                📝
                <span>Footnote</span>
              </button>
              <button className="de-tool-btn" onClick={insertEndnote}>
                📖
                <span>Endnote</span>
              </button>
              <button className="de-tool-btn" onClick={insertHeaderLine}>
                ⬆️
                <span>Header</span>
              </button>
              <button className="de-tool-btn" onClick={insertFooterLine}>
                ⬇️
                <span>Footer</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={() => insertBlankPage()}>
                📄
                <span>Blank Page</span>
              </button>
              <button className="de-tool-btn" onClick={() => insertPageNo()}>
                <Hash size={18} />
                <span>Page No</span>
              </button>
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
              <button className="de-tool-btn" onClick={() => setMsg("Columns: প্রশ্নপত্রে এক কলাম ব্যবহার হয়।")}>
                📰
                <span>Columns</span>
              </button>
              <button className="de-tool-btn" onClick={toggleDirection}>
                ↔️
                <span>Text Direction</span>
              </button>
              <button className="de-tool-btn" onClick={() => setMsg("Page Setup: A4 portrait স্ট্যান্ডার্ড।")}>
                ⚙️
                <span>Page Setup</span>
              </button>
              <button className="de-tool-btn" onClick={insertSectionBreak}>
                §
                <span>Section Breaks</span>
              </button>
            </div>
            <div className="de-tool-group">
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

        {/* DESIGN */}
        {tab === "design" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={cycleTheme}>
                🎨
                <span>Themes</span>
              </button>
              <label className="de-tool-btn de-color-tool" title="Page Color">
                🖌️
                <span>Page Color</span>
                <input type="color" defaultValue="#ffffff" onChange={(e) => setPageColor(e.target.value)} />
              </label>
              <button className={`de-tool-btn ${watermark ? "active" : ""}`} onClick={toggleWatermark}>
                💧
                <span>Watermark</span>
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
          className={`de-page${showMarks ? " show-marks" : ""}${watermark ? " has-watermark" : ""}`}
          contentEditable
          suppressContentEditableWarning
          onInput={updateWordCount}
          onMouseUp={refreshFmt}
          onKeyUp={refreshFmt}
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
