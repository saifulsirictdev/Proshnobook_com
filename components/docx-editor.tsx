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
  Printer,
} from "lucide-react";
import { docxFileToHtml } from "@/lib/docx-to-text";
import { parseQuestionsEngine, toPaperItems } from "@/lib/question-parse";
import { defaults, type PaperItem, type PaperSettings } from "@/lib/paper-builder";
import { withDefaultHeader } from "@/lib/default-paper-header";
import type { PaperHeaderConfig } from "@/lib/paper-header";
import { docxHeaderRepository } from "@/lib/docx-paper-headers";
import HeaderManager from "@/components/paper-builder/header-manager";
import HeaderPreview from "@/components/paper-builder/header-preview";
import "@/components/paper-builder/header.css";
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

const FONTS = [
  "Times New Roman",
  // বাংলা
  "Kalpurush",
  "Nikosh",
  "NikoshBan",
  "Noto Serif Bengali",
  "Noto Sans Bengali",
  "Hind Siliguri",
  "Baloo Da 2",
  "Tiro Bangla",
  "Anek Bangla",
  "Atma",
  "Galada",
  "Mina",
  // লাতিন
  "Arial",
  "Georgia",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Courier New",
  "Palatino Linotype",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Poppins",
  "Playfair Display",
  "Merriweather",
];
const SIZES = ["11", "12", "14", "16", "18"];
const LINE_HEIGHTS = [1.6, 1.15, 1.5, 2];
const PAGE_THEMES = [
  { name: "সাদা", bg: "#ffffff", color: "#000000" },
  { name: "উষ্ণ", bg: "#fff8e7", color: "#000000" },
  { name: "নীলচে", bg: "#eef4ff", color: "#000000" },
];

// পেজের মাপ (96dpi: 1 ইঞ্চি = 96px) ও মার্জিন
const PAGE_SIZES = [
  { name: "A4", w: 794, h: 1123 },
  { name: "Letter", w: 816, h: 1056 },
  { name: "Legal", w: 816, h: 1344 },
];
const MARGINS = [
  { name: "Narrow", px: 48 },
  { name: "Normal", px: 96 },
  { name: "Wide", px: 144 },
];
// Text Effects: 0=None, 1=Shadow, 2=Outline, 3=Spaced
const TEXT_FX = [
  { name: "None", style: "" },
  { name: "Shadow", style: "text-shadow:4px 4px 6px rgba(0,0,0,0.7);" },
  { name: "Outline", style: "-webkit-text-stroke:2px #000;color:transparent;" },
  { name: "Spaced", style: "letter-spacing:2px;" },
];

export default function DocxEditor({
  initialText,
  onConvert,
}: {
  initialText?: string;
  onConvert: (items: PaperItem[], header: PaperHeaderConfig | null) => void;
}) {
  const [tab, setTab] = useState<TabId>("home");
  const pageRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [font, setFont] = useState("Times New Roman");
  const [size, setSize] = useState("11");
  const [zoom, setZoom] = useState(1);
  const [wordCount, setWordCount] = useState(0);
  // প্রশ্নের হেডার — মূল builder-এর Smart/Dynamic Header সিস্টেম।
  // HeaderManager-এর settings: ডিফল্ট হেডার দিয়ে শুরু; নির্বাচিত
  // হেডারটি settings.header-এ থাকে, convert-এ সেটিই প্রশ্নপত্রে যায়।
  const [hbSettings, setHbSettings] = useState<PaperSettings>(() =>
    withDefaultHeader(defaults()),
  );
  // লাইভ হেডার প্রিভিউ — convert-এ যে হেডার যাবে, পেজের ওপরেও সেটিই দেখাই
  // (কিছু না বাছা থাকলে null — তখন শুধু হালকা হিন্ট দেখাই)
  const liveHeader = hbSettings.header.enabled ? hbSettings.header : null;
  const [busy, setBusy] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false });
  const [showMarks, setShowMarks] = useState(false);
  const [watermark, setWatermark] = useState(false);
  const [themeIdx, setThemeIdx] = useState(0);
  const [lineHeightIdx, setLineHeightIdx] = useState(0);
  const [colorVal, setColorVal] = useState("#000000");
  // পেজ জ্যামিতি (Layout): সাইজ / ওরিয়েন্টেশন / মার্জিন / কলাম
  const [pageSizeIdx, setPageSizeIdx] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const [marginIdx, setMarginIdx] = useState(0);
  const [colCount, setColCount] = useState(1);
  // Page Setup প্যানেল (অস্থায়ী মান — Apply চাপলে তবেই বদলায়)
  const [showPageSetup, setShowPageSetup] = useState(false);
  const [psSizeIdx, setPsSizeIdx] = useState(0);
  const [psLandscape, setPsLandscape] = useState(false);
  const [psMarginIdx, setPsMarginIdx] = useState(0);
  // Paragraph প্যানেল
  const [showParaPanel, setShowParaPanel] = useState(false);
  const [paraLineHeight, setParaLineHeight] = useState("1.6");
  const [paraBefore, setParaBefore] = useState(0);
  const [paraAfter, setParaAfter] = useState(15);
  // Text Effects চক্র: 0=None, 1=Shadow, 2=Outline, 3=Spaced
  const [fxIdx, setFxIdx] = useState(0);
  // সিলেকশন সংরক্ষণ — টুলবার ক্লিকে ক্যারেট হারানো রোধে
  const savedRangeRef = useRef<Range | null>(null);
  // ইনলাইন প্যানেল (prompt-এর বদলে)
  const [showFindPanel, setShowFindPanel] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findReplaceText, setFindReplaceText] = useState("");
  // বর্তমানে সিলেক্ট করা মিলের নম্বর (-1 = এখনো কোনো মিল সিলেক্ট হয়নি)
  const [currentMatchIdx, setCurrentMatchIdx] = useState(-1);
  const [showShapePanel, setShowShapePanel] = useState(false);
  const [showFootnotePanel, setShowFootnotePanel] = useState(false);
  const [footnoteText, setFootnoteText] = useState("");
  const [showEndnotePanel, setShowEndnotePanel] = useState(false);
  const [endnoteText, setEndnoteText] = useState("");
  const [showCommentPanel, setShowCommentPanel] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [showBookmarkPanel, setShowBookmarkPanel] = useState(false);
  const [bookmarkName, setBookmarkName] = useState("");
  const [showImagePanel, setShowImagePanel] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [clearArmed, setClearArmed] = useState(false);
  // Free Draw / Pen ক্যানভাস
  const [drawActive, setDrawActive] = useState(false);
  const [drawMode, setDrawMode] = useState<"free" | "pen">("free");
  const [drawColor, setDrawColor] = useState("#1f6fd9");
  const [drawMounted, setDrawMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<{ x: number; y: number } | null>(null);

  // বর্তমান পেজের মাপ বের করি (landscape হলে প্রস্থ/উচ্চতা উল্টে যায়)
  const pg = PAGE_SIZES[pageSizeIdx];
  const pageW = landscape ? pg.h : pg.w;
  const pageH = landscape ? pg.w : pg.h;
  const marginPx = MARGINS[marginIdx].px;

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

  // ড্র ক্যানভাস পেজের মাপে বসাই — আগের আঁকা থাকলে তা ধরে রেখে
  useEffect(() => {
    if (!drawMounted) return;
    sizeDrawCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawMounted, drawActive, pageW, pageH, marginPx, zoom]);

  // সিলেকশন বদলালেই সংরক্ষণ করি (কীবোর্ড/মাউস দুভাবেই)
  useEffect(() => {
    const onSel = () => saveSelection();
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // আনমাউন্টে ফোকাস-জুম লক খুলে দিই (ফ্ল্যাগ আটকে থাকলে pinch-zoom বন্ধ থাকত)
  useEffect(() => {
    return () => unlockFocusZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateWordCount() {
    const el = pageRef.current;
    if (!el) return;
    const text = el.innerText || "";
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
  }

  // পেজের ভেতরের সিলেকশন সংরক্ষণ করি
  function saveSelection() {
    const el = pageRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }
  // সংরক্ষিত সিলেকশন ফিরিয়ে আনি (পেজে ফোকাসসহ)
  function restoreSelection(): boolean {
    const el = pageRef.current;
    const range = savedRangeRef.current;
    if (!el || !range) return false;
    try {
      if (!el.contains(range.commonAncestorContainer)) return false;
      el.focus();
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range.cloneRange());
      return true;
    } catch {
      return false;
    }
  }
  // পেজে ফোকাস — লাইভ সিলেকশন পেজের ভেতরে থাকলে সেটাই রাখি (সংরক্ষিত
  // স্ন্যাপশট দিয়ে ওভাররাইট করি না, সেটা পুরনো হতে পারে); নইলে সংরক্ষিত
  // ক্যারেট ফিরিয়ে আনি
  function focusPage() {
    const el = pageRef.current;
    if (!el) return;
    const sel = window.getSelection();
    const liveInPage =
      !!sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer);
    if (liveInPage) {
      el.focus();
      return;
    }
    if (!restoreSelection()) el.focus();
  }
  // প্যানেল খোলার মুহূর্তে ক্যারেটের স্ন্যাপশট নিই — Apply চাপার সময়
  // সিলেকশন আর পেজে থাকে না, তাই খোলার সময়েরটাই ভরসা
  function snapshotCaret() {
    saveSelection();
  }
  // ---- Desktop view-তে টাইপের সময় Chrome-এর auto-zoom ঠেকানো ----
  // width=1280 viewport-এ ফোনের স্ক্রিনে পেজ ~0.31 স্কেলে রেন্ডার হয়, তাই
  // এডিটেবল পেজে ট্যাপ করে টাইপ করতে গেলে Chrome নিজে থেকে জুম করে ফেলে
  // (Bvcc-র স্ক্রিনশটের মতো)। ফোকাস পড়ার আগেই (pointerdown) বর্তমান
  // স্কেলে maximum-scale লক করি; ফোকাস পেজ ছাড়লেই খুলে দিই। মোবাইল
  // view-এ কিছুই করি না। pinch-zoom শুধু টাইপের সময়টুকু লক থাকে।
  function isDesktopViewActive() {
    try {
      return sessionStorage.getItem("qm-desktop-view") === "1";
    } catch {
      return false;
    }
  }
  function lockFocusZoom() {
    if (!isDesktopViewActive()) return;
    const scale = window.visualViewport?.scale ?? 1;
    const safe =
      Number.isFinite(scale) && scale > 0
        ? Math.round(scale * 10000) / 10000
        : 1;
    const root = document.documentElement;
    root.dataset.preventFocusZoom = "1";
    root.dataset.preventFocusZoomScale = String(safe);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (meta) meta.content = `width=1280, maximum-scale=${safe}`;
  }
  function unlockFocusZoom() {
    const root = document.documentElement;
    if (root.dataset.preventFocusZoom !== "1") return;
    root.removeAttribute("data-prevent-focus-zoom");
    root.removeAttribute("data-prevent-focus-zoom-scale");
    // Desktop view এখনো চালু থাকলে shell-এর মান ফিরিয়ে দিই (shell-এর
    // observer-ও একই কাজ করবে); বন্ধ থাকলে cleanup আসল viewport ফেরাবে।
    if (isDesktopViewActive()) {
      const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
      if (meta) meta.content = "width=1280";
    }
  }
  // পেজের লেখায় ট্যাপ/স্পর্শ হলেই লক করি (ফোকাস পড়ার আগে pointerdown-ই
  // আসে — focusin ততক্ষণে দেরি)। হেডার প্রিভিউ/ক্যানভাসে ট্যাপে লক করি
  // না — ওখানে ফোকাস যায় না, লক আটকে যেত।
  function handlePagePointerDown(e: React.PointerEvent | React.TouchEvent) {
    const el = pageRef.current;
    if (!el) return;
    if (el.contains(e.target as Node)) lockFocusZoom();
  }
  // ফোকাস পুরো পেজ ছাড়লেই আনলক (বাইরে ট্যাপ করে pinch-zoom করা যায়)
  // React-এ onBlur বাবল করে (DOM-এর focusout-ই) — তাই wrap-এ একটাই
  // হ্যান্ডলার যথেষ্ট
  function handlePageBlur(e: React.FocusEvent) {
    const next = e.relatedTarget as unknown as Node | null;
    if (!next || !e.currentTarget.contains(next)) unlockFocusZoom();
  }
  // ক্যারেটের ঠিক পরে ক্যারেট বসাই — নির্বাচন যেন নোডটিকে না ঢাকে
  function collapseAfter(node: Node) {
    const after = document.createRange();
    after.setStartAfter(node);
    after.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(after);
    savedRangeRef.current = after.cloneRange();
  }
  // ক্যারেটে DOM নোড সরাসরি বসাই (execCommand insertHTML নয় — এতে
  // অ্যাট্রিবিউট হারায় না, আর নির্বাচিত লেখা বদলে যায় না): প্রথমে লাইভ
  // সিলেকশন (পেজের ভেতরে থাকলে), তারপর সংরক্ষিত স্ন্যাপশট, নইলে পেজের শেষ।
  // বসানোর পর ক্যারেট নোডের ঠিক পরে বসিয়ে সংরক্ষণ করি, যাতে পরের insert
  // আগেরটিকে বদলে দিতে না পারে।
  function insertNodeAtCaret(node: Node): boolean {
    const el = pageRef.current;
    if (!el) return false;
    let range: Range | null = null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) range = r.cloneRange();
    }
    if (!range && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      range = savedRangeRef.current.cloneRange();
    }
    el.focus();
    try {
      if (range) {
        range.collapse(false);
        range.insertNode(node);
      } else {
        el.appendChild(node);
      }
      collapseAfter(node);
      updateWordCount();
      return true;
    } catch {
      try {
        el.appendChild(node);
        collapseAfter(node);
        updateWordCount();
        return true;
      } catch {
        return false;
      }
    }
  }
  // পেজে সিলেকশন বদলালে ফরম্যাট চিহ্ন + সংরক্ষণ দুটোই
  function handlePageSelect() {
    refreshFmt();
    saveSelection();
  }
  // টুলবার বোতামে ক্লিক করলে ফোকাস পেজ থেকে সরে না যায়
  function keepPageFocus(e: React.MouseEvent) {
    const t = e.target as HTMLElement;
    if (t.closest("button")) e.preventDefault();
  }
  // সব ইনলাইন প্যানেল একসাথে বন্ধ করি। প্যানেল খোলার বোতামগুলোও এটাই ডাকে,
  // তাই খোলার মুহূর্তে ক্যারেটের স্ন্যাপশট এখানেই নিয়ে নিই — Apply চাপার
  // সময় সিলেকশন আর পেজে থাকে না।
  function closeAllPanels() {
    snapshotCaret();
    setShowPageSetup(false);
    setShowParaPanel(false);
    setShowFindPanel(false);
    setShowShapePanel(false);
    setShowFootnotePanel(false);
    setShowEndnotePanel(false);
    setShowCommentPanel(false);
    setShowLinkPanel(false);
    setShowBookmarkPanel(false);
    setShowImagePanel(false);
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
    focusPage();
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
    focusPage();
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
    closeAllPanels();
    setClearArmed(false);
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
    setSize("11");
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

  // Find & Replace — DOM ভিত্তিক খোঁজা (সব আধুনিক ব্রাউজারে চলে)
  type TextMatch = { node: Text; index: number; length: number };
  function findMatches(el: HTMLElement, q: string): TextMatch[] {
    const out: TextMatch[] = [];
    const lower = q.toLowerCase();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node: Text | null;
    while ((node = walker.nextNode() as Text | null)) {
      const low = node.data.toLowerCase();
      let i = low.indexOf(lower);
      while (i !== -1) {
        out.push({ node, index: i, length: q.length });
        i = low.indexOf(lower, i + q.length);
      }
    }
    return out;
  }
  function selectMatch(m: TextMatch) {
    const el = pageRef.current;
    if (!el) return;
    const range = document.createRange();
    range.setStart(m.node, m.index);
    range.setEnd(m.node, m.index + m.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    el.focus();
    (m.node.parentElement as HTMLElement | null)?.scrollIntoView({ block: "nearest" });
  }
  // Find & Replace প্যানেল — DOM ভিত্তিক খোঁজা/বদলানো
  function findNext() {
    const el = pageRef.current;
    if (!el) return;
    const q = findQuery.trim();
    if (!q) {
      setMsg("খুঁজতে কী লিখবেন?");
      return;
    }
    const matches = findMatches(el, q);
    if (!matches.length) {
      setMsg(`"${q}" পাওয়া যায়নি।`);
      setCurrentMatchIdx(-1);
      return;
    }
    const idx = (currentMatchIdx + 1) % matches.length;
    selectMatch(matches[idx]);
    setCurrentMatchIdx(idx);
    saveSelection();
    setMsg(`"${q}" — ${bn(matches.length)}টি মিল, ${bn(idx + 1)} নম্বরটি দেখানো হচ্ছে।`);
  }
  function replaceCurrent() {
    const el = pageRef.current;
    if (!el) return;
    const q = findQuery.trim();
    const r = findReplaceText;
    if (!q) {
      setMsg("খুঁজতে কী লিখবেন?");
      return;
    }
    if (!r) {
      setMsg("বদলে কী লিখবেন?");
      return;
    }
    let matches = findMatches(el, q);
    if (!matches.length) {
      setMsg(`"${q}" পাওয়া যায়নি।`);
      setCurrentMatchIdx(-1);
      return;
    }
    // খুঁজুন দিয়ে যেটি সিলেক্ট করা হয়েছে সেটাই বদলাই — সবসময় প্রথমটি নয়
    let target: TextMatch | null = null;
    if (currentMatchIdx >= 0 && currentMatchIdx < matches.length) {
      target = matches[currentMatchIdx];
    } else {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        target =
          matches.find((m) => m.node === range.startContainer && m.index === range.startOffset) ?? null;
      }
      if (!target) target = matches[0];
    }
    const replacedIdx = matches.indexOf(target);
    target.node.replaceData(target.index, target.length, r);
    updateWordCount();
    // আবার খুঁজি; বদলানো জায়গার পরের মিলটিই এখন বর্তমান মিল
    matches = findMatches(el, q);
    if (!matches.length) {
      setCurrentMatchIdx(-1);
      setMsg("১টি বদলানো হয়েছে — আর মিল নেই।");
      return;
    }
    const nextIdx = Math.min(replacedIdx, matches.length - 1);
    selectMatch(matches[nextIdx]);
    setCurrentMatchIdx(nextIdx);
    saveSelection();
    setMsg("১টি বদলানো হয়েছে।");
  }
  function replaceAll() {
    const el = pageRef.current;
    if (!el) return;
    const q = findQuery.trim();
    const r = findReplaceText;
    if (!q) {
      setMsg("খুঁজতে কী লিখবেন?");
      return;
    }
    if (!r) {
      setMsg("বদলে কী লিখবেন?");
      return;
    }
    const matches = findMatches(el, q);
    if (!matches.length) {
      setMsg(`"${q}" পাওয়া যায়নি।`);
      setCurrentMatchIdx(-1);
      return;
    }
    for (let i = matches.length - 1; i >= 0; i--) {
      matches[i].node.replaceData(matches[i].index, matches[i].length, r);
    }
    updateWordCount();
    setCurrentMatchIdx(-1);
    setMsg(`${bn(matches.length)}টি বদলানো হয়েছে।`);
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
  // ডকুমেন্টের শিরোনাম (h1/h2/h3 বা বোল্ড শুরুর লাইন) খুঁজে বের করি
  function collectHeadings(el: HTMLElement): string[] {
    const heads: string[] = [];
    el.querySelectorAll("h1,h2,h3,p,div").forEach((node) => {
      const t = (node.textContent || "").trim();
      if (!t) return;
      const htmlEl = node as HTMLElement;
      // সূচিপত্র/টীকা ব্লক ও হেডার-ফুটারের ভেতরের লাইন শিরোনাম নয়
      if (htmlEl.closest("[data-toc],[data-notes],[data-page-header],[data-page-footer],.de-page-break")) return;
      const tag = node.tagName;
      if (tag === "H1" || tag === "H2" || tag === "H3") {
        heads.push(t);
        return;
      }
      if ((tag === "P" || tag === "DIV") && t.length <= 80) {
        const first = node.firstElementChild;
        if (first && (first.tagName === "B" || first.tagName === "STRONG") && (first.textContent || "").trim() === t) {
          heads.push(t);
        }
      }
    });
    return heads;
  }
  function insertToc() {
    const el = pageRef.current;
    if (!el) return;
    // শিরোনাম আগে সংগ্রহ করি — বসানোর পরে নয়
    const heads = collectHeadings(el);
    const toc = document.createElement("div");
    toc.setAttribute("data-toc", "");
    if (heads.length === 0) {
      toc.innerHTML = `<p><b>সূচিপত্র</b></p><p>১. </p><p>২. </p><p>৩. </p>`;
    } else {
      const items = heads.map((h, i) => `<p>${bn(i + 1)}. ${esc(h)}</p>`).join("");
      toc.innerHTML = `<p><b>সূচিপত্র</b></p>${items}`;
    }
    // ক্যারেটের ব্লকের পরে বসাই — শিরোনামের ভেতরে কখনো নয় (নইলে শিরোনাম
    // নষ্ট হয়ে "বাংলাদেশেসূচিপত্র" হয়ে যায়)
    const block = currentBlock();
    if (block) {
      block.insertAdjacentElement("afterend", toc);
    } else {
      el.insertAdjacentElement("afterbegin", toc);
    }
    collapseAfter(toc);
    el.focus();
    updateWordCount();
    setMsg(
      heads.length === 0
        ? "কোনো শিরোনাম পাওয়া যায়নি — খালি সূচিপত্র বসানো হয়েছে।"
        : `সূচিপত্র: ${bn(heads.length)}টি শিরোনাম পাওয়া গেছে।`,
    );
  }
  function insertShapeKind(kind: "rect" | "circle" | "triangle" | "line") {
    const span = document.createElement("span");
    span.setAttribute("data-shape", kind);
    if (kind === "circle") {
      span.setAttribute(
        "style",
        "display:inline-block;width:80px;height:80px;border:2px solid #1f6fd9;border-radius:50%;",
      );
      span.innerHTML = "&nbsp;";
    } else if (kind === "triangle") {
      span.setAttribute(
        "style",
        "display:inline-block;width:0;height:0;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:100px solid #1f6fd9;",
      );
    } else if (kind === "line") {
      span.setAttribute("style", "display:inline-block;width:160px;border-top:3px solid #1f6fd9;");
    } else {
      span.setAttribute(
        "style",
        "display:inline-block;width:120px;height:60px;border:2px solid #1f6fd9;border-radius:10px;",
      );
      span.innerHTML = "&nbsp;";
    }
    const ok = insertNodeAtCaret(span);
    setShowShapePanel(false);
    setMsg(ok ? "আকৃতি যোগ হয়েছে।" : "আকৃতি যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
  }
  function addLink() {
    const url = linkUrl.trim();
    if (!url) {
      setMsg("লিংক URL দিন।");
      return;
    }
    const el = pageRef.current;
    if (!el) return;
    // DOM দিয়ে সরাসরি wrap করি — execCommand("createLink") কোলাপ্সড
    // সিলেকশনে খালি <a> বসাতো, সেটাই আগের বাগ (লিংকের টেক্সট হারাতো)
    let range: Range | null = null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      range = sel.getRangeAt(0).cloneRange();
    } else if (
      savedRangeRef.current &&
      !savedRangeRef.current.collapsed &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      range = savedRangeRef.current.cloneRange();
    }
    if (!range || range.toString().trim() === "") {
      setMsg("প্রথমে লিংকের টেক্সট সিলেক্ট করুন।");
      return;
    }
    const anchor = document.createElement("a");
    anchor.setAttribute("href", url);
    el.focus();
    try {
      anchor.appendChild(range.extractContents());
      range.insertNode(anchor);
    } catch {
      setMsg("লিংক যোগ হয়নি — টেক্সট আবার সিলেক্ট করে চেষ্টা করুন।");
      return;
    }
    // যাচাই: anchor-এ আসল কন্টেন্ট গেল কি না — একদম খালি হলে সরিয়ে ফেলি,
    // সাফল্যের মেসেজ দেখাই না (খালি anchor-ই ছিল আগের বাগ)
    if (anchor.childNodes.length === 0) {
      anchor.remove();
      setMsg("প্রথমে লিংকের টেক্সট সিলেক্ট করুন।");
      return;
    }
    // ক্যারেট লিংকের ঠিক পরে বসাই — পরের insert যাতে লিংকের
    // টেক্সটকে না বদলায়
    collapseAfter(anchor);
    setLinkUrl("");
    setShowLinkPanel(false);
    setMsg("লিংক যোগ হয়েছে।");
  }
  function addBookmark() {
    const name = bookmarkName.trim();
    if (!name) {
      setMsg("বুকমার্কের নাম দিন।");
      return;
    }
    const a = document.createElement("a");
    a.setAttribute("name", name);
    a.textContent = `🔖 ${name}`;
    const ok = insertNodeAtCaret(a);
    setBookmarkName("");
    setShowBookmarkPanel(false);
    setMsg(ok ? "বুকমার্ক যোগ হয়েছে।" : "বুকমার্ক যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
  }
  function addComment() {
    const text = commentText.trim();
    if (!text) {
      setMsg("মন্তব্য লিখুন।");
      return;
    }
    const span = document.createElement("span");
    span.setAttribute("style", "background:#fef08a;");
    span.setAttribute("data-comment", "1");
    span.textContent = `[মন্তব্য: ${text}]`;
    const ok = insertNodeAtCaret(span);
    setCommentText("");
    setShowCommentPanel(false);
    setMsg(ok ? "মন্তব্য যোগ হয়েছে।" : "মন্তব্য যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
  }
  // টীকা নম্বর: পেজে আগের যতগুলো আছে তার পরেরটি
  function noteNumber(kind: "footnote" | "endnote"): number {
    const el = pageRef.current;
    if (!el) return 1;
    return el.querySelectorAll(`sup[data-${kind}]`).length + 1;
  }
  // টীকার লেখা পেজের শেষে টীকা ব্লকে জমা করি
  function appendNote(kind: "footnote" | "endnote", n: number, text: string) {
    const el = pageRef.current;
    if (!el) return;
    const title = kind === "footnote" ? "টীকা:" : "শেষ টীকা:";
    let block = el.querySelector(`div[data-notes="${kind}"]`);
    if (!block) {
      block = document.createElement("div");
      block.setAttribute("data-notes", kind);
      block.innerHTML = `<hr/><p><b>${title}</b></p>`;
      el.appendChild(block);
    }
    const p = document.createElement("p");
    p.innerHTML = `<sup>[${bn(n)}]</sup> ${esc(text)}`;
    block.appendChild(p);
  }
  function addFootnote() {
    const el = pageRef.current;
    if (!el) return;
    const text = footnoteText.trim();
    if (!text) {
      setMsg("Footnote-এ কী লিখবেন?");
      return;
    }
    const n = noteNumber("footnote");
    const sup = document.createElement("sup");
    sup.setAttribute("data-footnote", String(n));
    sup.textContent = `[${bn(n)}]`;
    const ok = insertNodeAtCaret(sup);
    if (!ok) {
      setMsg("Footnote যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
      return;
    }
    appendNote("footnote", n, text);
    setFootnoteText("");
    setShowFootnotePanel(false);
    setMsg(`Footnote ${bn(n)} যোগ হয়েছে।`);
  }
  function addEndnote() {
    const el = pageRef.current;
    if (!el) return;
    const text = endnoteText.trim();
    if (!text) {
      setMsg("Endnote-এ কী লিখবেন?");
      return;
    }
    const n = noteNumber("endnote");
    const sup = document.createElement("sup");
    sup.setAttribute("data-endnote", String(n));
    sup.textContent = `[${bn(n)}]`;
    const ok = insertNodeAtCaret(sup);
    if (!ok) {
      setMsg("Endnote যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
      return;
    }
    appendNote("endnote", n, text);
    setEndnoteText("");
    setShowEndnotePanel(false);
    setMsg(`Endnote ${bn(n)} যোগ হয়েছে।`);
  }
  function insertHeaderLine() {
    const el = pageRef.current;
    if (!el) return;
    if (el.querySelector("[data-page-header]")) {
      setMsg("হেডার ইতিমধ্যে দেওয়া আছে।");
      return;
    }
    el.insertAdjacentHTML("afterbegin", `<p data-page-header style="text-align:center"><b>শিরোনাম</b></p>`);
    setMsg("হেডার পেজের ওপরে যোগ হয়েছে।");
  }
  function insertFooterLine() {
    const el = pageRef.current;
    if (!el) return;
    if (el.querySelector("[data-page-footer]")) {
      setMsg("ফুটার ইতিমধ্যে দেওয়া আছে।");
      return;
    }
    el.insertAdjacentHTML("beforeend", `<p data-page-footer style="text-align:center;color:#666">— পৃষ্ঠা শেষ —</p>`);
    el.querySelector("[data-page-footer]")?.scrollIntoView({ block: "nearest" });
    setMsg("ফুটার পেজের নিচে যোগ হয়েছে।");
  }
  // Section Break — সংরক্ষিত ক্যারেটে সরাসরি DOM দিয়ে বসাই (execCommand নয়)
  function insertSectionBreak() {
    const el = pageRef.current;
    if (!el) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = `<div class="de-page-break" contenteditable="false"><p>— নতুন পৃষ্ঠা —</p></div><p><br/></p>`;
    const nodes = Array.from(wrap.childNodes);
    let ok = false;
    for (const n of nodes) {
      if (insertNodeAtCaret(n)) ok = true;
    }
    if (!ok) {
      el.insertAdjacentHTML(
        "beforeend",
        `<div class="de-page-break" contenteditable="false"><p>— নতুন পৃষ্ঠা —</p></div><p><br/></p>`,
      );
      updateWordCount();
    }
    setMsg("Section Break যোগ হয়েছে।");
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

  // ---- Layout: Margins / Orientation / Size / Columns ----
  function cycleMargins() {
    const next = (marginIdx + 1) % MARGINS.length;
    setMarginIdx(next);
    setMsg(`Margins: ${MARGINS[next].name} (${MARGINS[next].px}px)।`);
  }
  function toggleOrientation() {
    const next = !landscape;
    setLandscape(next);
    setMsg(next ? "Orientation: Landscape।" : "Orientation: Portrait।");
  }
  function cyclePageSize() {
    const next = (pageSizeIdx + 1) % PAGE_SIZES.length;
    setPageSizeIdx(next);
    setMsg(`Size: ${PAGE_SIZES[next].name} (${PAGE_SIZES[next].w}×${PAGE_SIZES[next].h})।`);
  }
  function cycleColumns() {
    const next = colCount >= 3 ? 1 : colCount + 1;
    setColCount(next);
    setMsg(`Columns: ${bn(next)}।`);
  }
  // Page Setup প্যানেল খুলি (বর্তমান মান দিয়ে ভরে)
  function openPageSetup() {
    setPsSizeIdx(pageSizeIdx);
    setPsLandscape(landscape);
    setPsMarginIdx(marginIdx);
    closeAllPanels();
    setShowPageSetup(true);
  }
  function applyPageSetup() {
    setPageSizeIdx(psSizeIdx);
    setLandscape(psLandscape);
    setMarginIdx(psMarginIdx);
    setShowPageSetup(false);
    setMsg(
      `Page Setup: ${PAGE_SIZES[psSizeIdx].name}, ${psLandscape ? "Landscape" : "Portrait"}, ${MARGINS[psMarginIdx].name}।`,
    );
  }

  // ---- Text Effects: Shadow → Outline → Spaced → None ----
  function unwrapFxSpans(root: HTMLElement) {
    root.querySelectorAll("span[data-fx]").forEach((s) => {
      const parent = s.parentNode;
      if (!parent) return;
      while (s.firstChild) parent.insertBefore(s.firstChild, s);
      parent.removeChild(s);
    });
  }
  // লেখা মেলাই — whitespace নরমালাইজ করে (ব্লক পেরিয়ে সিলেক্ট করলে
  // range.toString() আর textContent-এর newline আলাদা হতে পারে)
  function sameFxText(a: string, b: string): boolean {
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    const x = norm(a);
    const y = norm(b);
    return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
  }
  // span-এ আসল লেখা গেল কি না আর computed style-এ effect দেখা
  // যাচ্ছে কি না — দুটোই যাচাই করি (আগে খালি span থাকলেও
  // self-check ভুল করে পাস করতো)
  function fxApplied(span: HTMLSpanElement, fxName: string, expectedText: string): boolean {
    if (!span.isConnected) return false;
    if (!sameFxText(span.textContent || "", expectedText)) return false;
    const cs = window.getComputedStyle(span);
    if (fxName === "Shadow") return cs.textShadow !== "none" && cs.textShadow !== "";
    if (fxName === "Outline") {
      const w = (cs as CSSStyleDeclaration & { webkitTextStrokeWidth?: string }).webkitTextStrokeWidth;
      return w === undefined || w === "" || w !== "0px";
    }
    if (fxName === "Spaced") {
      return cs.letterSpacing !== "normal" && cs.letterSpacing !== "0px" && cs.letterSpacing !== "";
    }
    return true;
  }
  function wrapSelectionFx(style: string, name: string, expectedText: string) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    if (range.collapsed) return false;
    const span = document.createElement("span");
    span.setAttribute("data-fx", name);
    span.setAttribute("style", style);
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch {
      return false;
    }
    if (!fxApplied(span, name, expectedText)) {
      // যাচাই পাস করেনি — span খুলে লেখা আগের জায়গায় ফিরিয়ে দিই
      // (span.remove() করলে লেখাটাই হারাতো)
      const parent = span.parentNode;
      if (parent) {
        while (span.firstChild) parent.insertBefore(span.firstChild, span);
        parent.removeChild(span);
      }
      return false;
    }
    sel.removeAllRanges();
    const r2 = document.createRange();
    r2.selectNodeContents(span);
    sel.addRange(r2);
    return true;
  }
  // পুরো পেজের লেখায় effect বসাই (কিছু সিলেক্ট করা না থাকলে বা wrap ব্যর্থ হলে)
  function applyFxToWholePage(el: HTMLElement, fx: { name: string; style: string }) {
    unwrapFxSpans(el);
    const span = document.createElement("span");
    span.setAttribute("data-fx", fx.name);
    span.setAttribute("style", fx.style);
    while (el.firstChild) span.appendChild(el.firstChild);
    el.appendChild(span);
  }
  function cycleTextFx() {
    const el = pageRef.current;
    if (!el) return;
    const next = (fxIdx + 1) % TEXT_FX.length;
    setFxIdx(next);
    if (next === 0) {
      unwrapFxSpans(el);
      setMsg("Text Effects: None।");
      return;
    }
    const fx = TEXT_FX[next];
    // ১) আগের সব effect সরাই (শুধু intersecting গুলো নয় — আংশিক
    // unwrap রেঞ্জ বদলে দিয়ে পরের wrap-কে খালি span বানাতো);
    // ২) unwrap-এর পর রেঞ্জ আবার নিই — লাইভ সিলেকশন, নইলে সংরক্ষিত
    // স্ন্যাপশট, নইলে পুরো পেজ
    unwrapFxSpans(el);
    let expectedText = "";
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      expectedText = sel.getRangeAt(0).toString();
    } else if (
      savedRangeRef.current &&
      !savedRangeRef.current.collapsed &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      restoreSelection();
      const sel2 = window.getSelection();
      if (sel2 && sel2.rangeCount > 0 && !sel2.isCollapsed) {
        expectedText = sel2.getRangeAt(0).toString();
      }
    }
    let ok = false;
    if (expectedText.trim() !== "") {
      ok = wrapSelectionFx(fx.style, fx.name, expectedText);
    }
    if (!ok) {
      // সিলেকশনে বসেনি — পুরো পেজে বসাই, আবার যাচাই করি
      applyFxToWholePage(el, fx);
      const whole = el.querySelector("span[data-fx]") as HTMLSpanElement | null;
      ok = !!whole && fxApplied(whole, fx.name, el.textContent || "");
    }
    if (ok) {
      saveSelection();
      setMsg(`Text Effects: ${fx.name}।`);
    } else {
      // কিছুই বসেনি — ভুল span রেখে সাফল্য দেখাই না
      unwrapFxSpans(el);
      setFxIdx(0);
      setMsg("Text Effects যোগ হয়নি — আবার চেষ্টা করুন।");
    }
  }

  // ---- Paragraph সেটিংস ----
  // ক্যারেটের ব্লক: প্রথমে লাইভ সিলেকশন, তারপর সংরক্ষিত ক্যারেট,
  // তারপর পেজের প্রথম ব্লক (Chrome <div>-এ টাইপ করে — তাই div-ও ধরি)
  function currentBlock(): HTMLElement | null {
    const el = pageRef.current;
    if (!el) return null;
    const fromRange = (r: Range | null): HTMLElement | null => {
      if (!r) return null;
      let node: Node | null = r.startContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const block = (node as HTMLElement | null)?.closest?.("p,h1,h2,h3,li,div");
      if (block && block !== el && el.contains(block)) return block as HTMLElement;
      return null;
    };
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const live = fromRange(sel.getRangeAt(0));
      if (live) return live;
    }
    const saved = fromRange(savedRangeRef.current);
    if (saved) return saved;
    return el.querySelector("p,h1,h2,h3,li,div") as HTMLElement | null;
  }
  function openParaPanel() {
    focusPage();
    const b = currentBlock();
    if (b) {
      try {
        const cs = window.getComputedStyle(b);
        const lh = parseFloat(cs.lineHeight);
        const fs = parseFloat(cs.fontSize);
        if (lh > 0 && fs > 0) {
          const ratio = lh / fs;
          const opts = [1, 1.15, 1.5, 1.6, 2];
          const nearest = opts.reduce((a, c) => (Math.abs(c - ratio) < Math.abs(a - ratio) ? c : a));
          setParaLineHeight(String(nearest));
        }
        setParaBefore(Math.max(0, Math.min(48, Math.round(parseFloat(cs.marginTop) || 0))));
        setParaAfter(Math.max(0, Math.min(48, Math.round(parseFloat(cs.marginBottom) || 0))));
      } catch {
        /* ডিফল্ট মানই থাকবে */
      }
    }
    closeAllPanels();
    setShowParaPanel(true);
  }
  function applyParaSettings() {
    const b = currentBlock();
    if (!b) {
      setMsg("Paragraph পাওয়া যায়নি।");
      return;
    }
    b.style.lineHeight = paraLineHeight;
    b.style.marginTop = `${paraBefore}px`;
    b.style.marginBottom = `${paraAfter}px`;
    setShowParaPanel(false);
    setMsg("Paragraph সেটিংস প্রয়োগ হয়েছে।");
  }

  // ---- Free Draw / Pen: পেজের ওপরে স্বচ্ছ ক্যানভাস ----
  function sizeDrawCanvas() {
    const c = canvasRef.current;
    const el = pageRef.current;
    if (!c || !el) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w <= 0 || h <= 0) return;
    if (c.width === Math.round(w * dpr) && c.height === Math.round(h * dpr)) return;
    // মাপ বদলালে আগের আঁকা মুছে যায় — তাই আগে কপি করে রাখি
    let saved: HTMLCanvasElement | null = null;
    if (c.width > 0 && c.height > 0) {
      saved = document.createElement("canvas");
      saved.width = c.width;
      saved.height = c.height;
      saved.getContext("2d")?.drawImage(c, 0, 0);
    }
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      if (saved) ctx.drawImage(saved, 0, 0, w, h);
    }
  }
  function toggleDraw(mode: "free" | "pen") {
    if (drawActive && drawMode === mode) {
      setDrawActive(false);
      setMsg("আঁকা বন্ধ — আঁকাটি পেজেই থাকবে, তবে টেক্সটের সাথে সেভ হবে না।");
      return;
    }
    setDrawMode(mode);
    setDrawMounted(true);
    setDrawActive(true);
    setMsg(
      mode === "pen"
        ? "Pen চালু — পেজের ওপর আঁকুন। আঁকাটি টেক্সটের সাথে সেভ হবে না।"
        : "Free Draw চালু — পেজের ওপর আঁকুন। আঁকাটি টেক্সটের সাথে সেভ হবে না।",
    );
  }
  function drawStart(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current;
    if (!c) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    drawingRef.current = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
  }
  function drawMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current;
    const p = drawingRef.current;
    if (!c || !p) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = drawMode === "pen" ? 1.5 : 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    drawingRef.current = { x, y };
  }
  function drawEnd() {
    drawingRef.current = null;
  }

  // আপলোড docx
  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg("");
    try {
      // মূল DOCX ফাইলটি অপরিবর্তিত রেখে কাঠামোসহ HTML প্রিভিউ তৈরি করি।
      // এতে টেবিল, এমবেড করা ছবি, তালিকা ও সাধারণ inline formatting থাকে।
      const html = await docxFileToHtml(file);
      const el = pageRef.current;
      if (!el) throw Error("ডকুমেন্ট এডিটর পাওয়া যায়নি।");
      el.innerHTML = html;
      updateWordCount();
      setMsg("DOCX লোড হয়েছে—টেবিল, ছবি ও সমর্থিত ফরম্যাটিং রাখা হয়েছে।");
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
      localStorage.setItem(
        "docx:header",
        JSON.stringify(hbSettings.header.enabled ? hbSettings.header : null),
      );
      setMsg("সেভ হয়েছে।");
    } catch {
      setMsg("সেভ হয়নি।");
    }
  }

  // DOCX-কে আলাদা browser tab-এ পাঠিয়ে native print চালাই।
  // Android-এর embedded browser-এ বর্তমান React view থেকে window.print()
  // অনেক সময় নীরবে ব্যর্থ হয়; click-এর ভেতরেই tab খুললে popup blocker-ও
  // সাধারণত সেটিকে user-initiated হিসেবে গ্রহণ করে।
  function printDocument() {
    const sheet = pageRef.current?.parentElement;
    if (!sheet) {
      setMsg("প্রিন্ট করার ডকুমেন্ট পাওয়া যায়নি। DOCX আবার আপলোড করুন।");
      return;
    }
    setMsg("");
    setPrintHtml(sheet.innerHTML);
  }

  function printPreviewInNewTab() {
    const sheet = document.querySelector(".de-standalone-print-root .de-page-sheet");
    if (!sheet) {
      setMsg("প্রিন্টের ডকুমেন্ট পাওয়া যায়নি। সম্পাদনায় ফিরে আবার চেষ্টা করুন।");
      return;
    }

    // window.open অবশ্যই click handler-এর synchronous অংশে করতে হবে।
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setMsg("নতুন প্রিন্ট ট্যাব খোলা যায়নি। ব্রাউজারের Pop-ups অনুমতি দিন অথবা Chrome-এ খুলুন।");
      return;
    }

    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => (node as HTMLElement).outerHTML)
      .join("\\n");
    const documentHtml = sheet.innerHTML;
    const printPage = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <base href="${window.location.origin}/" />
  <title>প্রশ্নবুক — Print</title>
  ${styles}
  <style>
    html, body { margin: 0; padding: 0; background: #eef2f7; }
    .print-tab-actions { position: sticky; top: 0; z-index: 9999; display:flex; justify-content:flex-end; padding:10px 16px; background:#fff; border-bottom:1px solid #ddd; }
    .print-tab-actions button { min-height:44px; padding:0 18px; border:0; border-radius:8px; background:#2563eb; color:#fff; font-size:15px; font-weight:600; }
    @media print {
      @page { size: A4 portrait; margin: 0; }
      html, body { width:210mm !important; margin:0 !important; padding:0 !important; background:#fff !important; }
      .print-tab-actions { display:none !important; }
      .de-root.de-standalone-print-root { min-height:0 !important; background:#fff !important; }
      .de-document-area { padding:0 !important; overflow:visible !important; }
      .de-page-wrap { width:210mm !important; max-width:none !important; }
      .de-page-sheet { width:210mm !important; min-height:297mm !important; margin:0 !important; box-shadow:none !important; }
    }
  </style>
</head>
<body>
  <div class="print-tab-actions"><button type="button" onclick="window.focus(); window.print()">প্রিন্ট করুন</button></div>
  <div class="de-root de-standalone-print-root">
    <main class="de-document-area">
      <div class="de-page-wrap"><div class="de-page-sheet">${documentHtml}</div></div>
    </main>
  </div>
</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(printPage);
    printWindow.document.close();

    // ছবি ও ফন্ট লোড হওয়ার পর native print dialog চালু করি।
    const startPrint = async () => {
      try {
        await printWindow.document.fonts?.ready;
        await Promise.all(
          Array.from(printWindow.document.images).map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((resolve) => {
                  img.onload = () => resolve();
                  img.onerror = () => resolve();
                }),
          ),
        );
        printWindow.focus();
        printWindow.print();
      } catch {
        // নতুন ট্যাবে থাকা দৃশ্যমান Print button ব্যবহারকারী নিজে চাপতে পারবেন।
      }
    };
    printWindow.addEventListener("load", () => { void startPrint(); }, { once: true });
  }

  // প্রশ্নপত্রে রূপান্তর — callback async হলেও সম্পন্ন হওয়া পর্যন্ত loading রাখি।
  async function convert() {
    const el = pageRef.current;
    if (!el) {
      setMsg("ডকুমেন্ট এডিটর পাওয়া যায়নি। পেজটি Refresh করে আবার চেষ্টা করুন।");
      return;
    }
    const raw = el.innerText || "";
    if (!raw.trim()) {
      setMsg("প্রশ্ন লিখুন বা DOCX আপলোড করুন।");
      return;
    }
    setBusy(true);
    setMsg("প্রশ্নপত্র তৈরি হচ্ছে…");
    try {
      const { mcqs, shorts, cqs } = parseQuestionsEngine(raw);
      const items = toPaperItems({ mcqs, shorts, cqs }, `docx-${Date.now().toString(36)}`);
      if (!items.length) {
        setMsg("প্রশ্ন আলাদা করা যায়নি। MCQ/সংক্ষিপ্ত/সৃজনশীল প্রশ্নের নম্বর ও ফরম্যাট পরীক্ষা করুন।");
        return;
      }
      save();
      await Promise.resolve(onConvert(items, hbSettings.header.enabled ? hbSettings.header : null));
      setMsg(`সফল! ${items.length}টি প্রশ্ন প্রশ্নপত্রে পাঠানো হয়েছে।`);
    } catch (err: any) {
      setMsg("প্রশ্নপত্র তৈরি করা যায়নি: " + (err?.message || "অজানা ত্রুটি"));
    } finally {
      setBusy(false);
    }
  }

  if (printHtml !== null) {
    return (
      <div className="de-root de-standalone-print-root">
        <div className="de-standalone-print-actions" data-noprint>
          <button type="button" onClick={() => setPrintHtml(null)}>← সম্পাদনায় ফিরুন</button>
          <strong>প্রিন্ট প্রিভিউ · A4</strong>
          {msg && <span role="status" className="de-print-status">{msg}</span>}
          <button type="button" className="primary" onClick={printPreviewInNewTab}>
            <Printer size={18} /> প্রিন্ট করুন
          </button>
        </div>
        <main className="de-document-area">
          <div className="de-page-wrap">
            <div className="de-page-sheet" dangerouslySetInnerHTML={{ __html: printHtml }} />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="de-root" onMouseDown={keepPageFocus}>
      {/* ১. টপ নেভিগেশন বার — WPS নীল বার, ট্যাব লাইন */}
      <header className="de-top-navbar">
        <div className="de-nav-left">
          <span className="de-menu-icon">☰</span>
          <div className="de-tab-strip" role="tablist" aria-label="ট্যাব">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`de-tab-strip-item ${tab === t.id ? "active" : ""}`}
                onClick={() => switchTab(t.id)}
              >
                {t.label}
              </button>
            ))}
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

      {/* প্রশ্নের হেডার — Smart / Dynamic Header (মূল builder-এর সিস্টেম) */}
      <div className="de-header-manager">
        <HeaderManager
          settings={hbSettings}
          update={setHbSettings}
          compact
          repository={docxHeaderRepository}
        />
      </div>

      {/* হেডারের ঠিক নিচে DOCX আপলোড ও প্রিন্ট শর্টকাট */}
      <div className="de-document-actions" role="toolbar" aria-label="ডকুমেন্ট অ্যাকশন">
        <button type="button" className="de-document-action-upload" onClick={() => uploadInputRef.current?.click()} disabled={busy}>
          <FileUp size={19} />
          <span>{busy ? "DOCX লোড হচ্ছে…" : "DOCX Upload"}</span>
        </button>
        <input ref={uploadInputRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={onUpload} />
        <button type="button" className="de-document-action-print" onClick={printDocument}>
          <Printer size={19} />
          <span>Print</span>
        </button>
      </div>

      {/* ২. ডাইনামিক টুলবার (ট্যাব ভিত্তিক রিবন) */}
      <div className="de-toolbar-container">
        {/* HOME */}
        {tab === "home" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <select className="de-tool-select de-font-select" value={font} onChange={(e) => setFontName(e.target.value)}>
                {FONTS.map((f) => (
                  <option key={f} style={{ fontFamily: f }}>
                    {f}
                  </option>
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
                className={`de-tool-btn ${fxIdx > 0 ? "active" : ""}`}
                onClick={cycleTextFx}
                title={`Text Effects: ${TEXT_FX[fxIdx].name}`}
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
                className={`de-tool-btn ${showParaPanel ? "active" : ""}`}
                onClick={openParaPanel}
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
              <button className="de-tool-btn" onClick={() => runCommand("formatBlock", "h1")} title="Heading 1">
                <b>H1</b>
              </button>
              <button className="de-tool-btn" onClick={() => runCommand("formatBlock", "h2")} title="Heading 2">
                <b>H2</b>
              </button>
              <button className="de-tool-btn" onClick={() => runCommand("formatBlock", "h3")} title="Heading 3">
                <b>H3</b>
              </button>
            </div>
            <div className="de-tool-group">
              <button
                className={`de-tool-btn ${showFindPanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowFindPanel(true);
                }}
                title="Find & Replace"
              >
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
              <button
                className={`de-tool-btn ${showImagePanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowImagePanel(true);
                }}
              >
                🖼️
                <span>Picture</span>
              </button>
              <button
                className={`de-tool-btn ${showShapePanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowShapePanel(true);
                }}
              >
                ⬜
                <span>Shape</span>
              </button>
              <button
                className={`de-tool-btn ${drawActive && drawMode === "free" ? "active" : ""}`}
                onClick={() => toggleDraw("free")}
                title="Free Draw"
              >
                ✏️
                <span>Free Draw</span>
              </button>
              <button
                className={`de-tool-btn ${showLinkPanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowLinkPanel(true);
                }}
              >
                🔗
                <span>Link</span>
              </button>
            </div>
            <div className="de-tool-group">
              <button
                className={`de-tool-btn ${showBookmarkPanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowBookmarkPanel(true);
                }}
              >
                🔖
                <span>Bookmark</span>
              </button>
              <button
                className={`de-tool-btn ${showCommentPanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowCommentPanel(true);
                }}
              >
                💬
                <span>Comment</span>
              </button>
              <button
                className={`de-tool-btn ${showFootnotePanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowFootnotePanel(true);
                }}
              >
                📝
                <span>Footnote</span>
              </button>
              <button
                className={`de-tool-btn ${showEndnotePanel ? "active" : ""}`}
                onClick={() => {
                  closeAllPanels();
                  setShowEndnotePanel(true);
                }}
              >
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
              <button
                className={`de-tool-btn ${drawActive && drawMode === "pen" ? "active" : ""}`}
                onClick={() => toggleDraw("pen")}
                title="Pen"
              >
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
              <label className="de-tool-btn de-color-tool" title="আঁকার রং">
                🎨
                <span className="de-draw-dot" style={{ backgroundColor: drawColor }} />
                <span>Color</span>
                <input
                  type="color"
                  value={drawColor}
                  onChange={(e) => {
                    setDrawColor(e.target.value);
                    setMsg("আঁকার রং বদলানো হয়েছে।");
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* LAYOUT */}
        {tab === "layout" && (
          <div className="de-toolbar-content active">
            <div className="de-tool-group">
              <button className="de-tool-btn" onClick={cycleMargins} title="Margins">
                📏
                <span>Margins</span>
              </button>
              <button className="de-tool-btn" onClick={toggleOrientation} title="Orientation">
                🔄
                <span>Orientation</span>
              </button>
              <button className="de-tool-btn" onClick={cyclePageSize} title="Size">
                📄
                <span>Size</span>
              </button>
              <button className="de-tool-btn" onClick={cycleColumns} title="Columns">
                📰
                <span>Columns</span>
              </button>
              <button className="de-tool-btn" onClick={toggleDirection}>
                ↔️
                <span>Text Direction</span>
              </button>
              <button
                className={`de-tool-btn ${showPageSetup ? "active" : ""}`}
                onClick={openPageSetup}
                title="Page Setup"
              >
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
              <button
                className={`de-tool-btn ${clearArmed ? "active" : ""}`}
                onClick={() => clearDoc()}
                title={clearArmed ? "আবার চাপলে মুছে যাবে" : "Clear"}
              >
                🗑️
                <span>{clearArmed ? "নিশ্চিত করুন?" : "Clear"}</span>
              </button>
              <button
                className="de-tool-btn"
                onClick={() => window.print()}
                title="ডকুমেন্ট প্রিন্ট করুন"
                aria-label="ডকুমেন্ট প্রিন্ট করুন"
              >
                <Printer size={20} />
                <span>Print</span>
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
              <button className="de-tool-btn" onClick={() => window.print()}>
                🖨️
                <span>Print</span>
              </button>
            </div>
          </div>
        )}

        {/* Page Setup প্যানেল (Layout) */}
        {showPageSetup && (
          <div className="de-panel">
            <strong>Page Setup</strong>
            <label>
              Size:
              <select value={psSizeIdx} onChange={(e) => setPsSizeIdx(Number(e.target.value))}>
                {PAGE_SIZES.map((s, i) => (
                  <option key={s.name} value={i}>
                    {s.name} ({s.w}×{s.h})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Orientation:
              <select
                value={psLandscape ? "landscape" : "portrait"}
                onChange={(e) => setPsLandscape(e.target.value === "landscape")}
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label>
              Margins:
              <select value={psMarginIdx} onChange={(e) => setPsMarginIdx(Number(e.target.value))}>
                {MARGINS.map((m, i) => (
                  <option key={m.name} value={i}>
                    {m.name} ({m.px}px)
                  </option>
                ))}
              </select>
            </label>
            <button className="de-panel-btn" onClick={applyPageSetup}>
              Apply
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowPageSetup(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Paragraph প্যানেল (Home) */}
        {showParaPanel && (
          <div className="de-panel">
            <strong>Paragraph</strong>
            <label>
              Line spacing:
              <select value={paraLineHeight} onChange={(e) => setParaLineHeight(e.target.value)}>
                <option value="1">1.0</option>
                <option value="1.15">1.15</option>
                <option value="1.5">1.5</option>
                <option value="1.6">1.6</option>
                <option value="2">2.0</option>
              </select>
            </label>
            <label>
              Space before (px):
              <input
                type="number"
                min={0}
                max={48}
                value={paraBefore}
                onChange={(e) => setParaBefore(Math.max(0, Math.min(48, Number(e.target.value) || 0)))}
              />
            </label>
            <label>
              Space after (px):
              <input
                type="number"
                min={0}
                max={48}
                value={paraAfter}
                onChange={(e) => setParaAfter(Math.max(0, Math.min(48, Number(e.target.value) || 0)))}
              />
            </label>
            <button className="de-panel-btn" onClick={applyParaSettings}>
              Apply
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowParaPanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Find & Replace প্যানেল (Home) */}
        {showFindPanel && (
          <div className="de-panel">
            <strong>Find &amp; Replace</strong>
            <label>
              খুঁজুন:
              <input
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setCurrentMatchIdx(-1);
                }}
                placeholder="যা খুঁজবেন"
              />
            </label>
            <label>
              বদলে লিখুন:
              <input
                type="text"
                value={findReplaceText}
                onChange={(e) => setFindReplaceText(e.target.value)}
                placeholder="নতুন লেখা"
              />
            </label>
            <button className="de-panel-btn" onClick={findNext}>
              খুঁজুন
            </button>
            <button className="de-panel-btn" onClick={replaceCurrent}>
              বদলান
            </button>
            <button className="de-panel-btn" onClick={replaceAll}>
              সব বদলান
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowFindPanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Shape প্যানেল (Insert) */}
        {showShapePanel && (
          <div className="de-panel">
            <strong>Shape</strong>
            <button className="de-panel-btn" onClick={() => insertShapeKind("rect")}>
              আয়তক্ষেত্র
            </button>
            <button className="de-panel-btn" onClick={() => insertShapeKind("circle")}>
              বৃত্ত
            </button>
            <button className="de-panel-btn" onClick={() => insertShapeKind("triangle")}>
              ত্রিভুজ
            </button>
            <button className="de-panel-btn" onClick={() => insertShapeKind("line")}>
              রেখা
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowShapePanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Footnote প্যানেল (Insert) */}
        {showFootnotePanel && (
          <div className="de-panel">
            <strong>Footnote</strong>
            <label>
              লেখা:
              <input
                type="text"
                value={footnoteText}
                onChange={(e) => setFootnoteText(e.target.value)}
                placeholder="Footnote-এ কী লিখবেন?"
              />
            </label>
            <button className="de-panel-btn" onClick={addFootnote}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowFootnotePanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Endnote প্যানেল (Insert) */}
        {showEndnotePanel && (
          <div className="de-panel">
            <strong>Endnote</strong>
            <label>
              লেখা:
              <input
                type="text"
                value={endnoteText}
                onChange={(e) => setEndnoteText(e.target.value)}
                placeholder="Endnote-এ কী লিখবেন?"
              />
            </label>
            <button className="de-panel-btn" onClick={addEndnote}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowEndnotePanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Comment প্যানেল (Insert) */}
        {showCommentPanel && (
          <div className="de-panel">
            <strong>Comment</strong>
            <label>
              মন্তব্য:
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="মন্তব্য লিখুন"
              />
            </label>
            <button className="de-panel-btn" onClick={addComment}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowCommentPanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Link প্যানেল (Insert) */}
        {showLinkPanel && (
          <div className="de-panel">
            <strong>Link</strong>
            <label>
              URL:
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://…"
              />
            </label>
            <button className="de-panel-btn" onClick={addLink}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowLinkPanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Bookmark প্যানেল (Insert) */}
        {showBookmarkPanel && (
          <div className="de-panel">
            <strong>Bookmark</strong>
            <label>
              নাম:
              <input
                type="text"
                value={bookmarkName}
                onChange={(e) => setBookmarkName(e.target.value)}
                placeholder="বুকমার্কের নাম"
              />
            </label>
            <button className="de-panel-btn" onClick={addBookmark}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowBookmarkPanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}

        {/* Picture প্যানেল (Insert) */}
        {showImagePanel && (
          <div className="de-panel">
            <strong>Picture</strong>
            <label>
              ইমেজ URL:
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://…/ছবি.jpg"
              />
            </label>
            <button className="de-panel-btn" onClick={addImage}>
              যোগ করুন
            </button>
            <button className="de-panel-btn ghost" onClick={() => setShowImagePanel(false)}>
              বন্ধ করুন
            </button>
          </div>
        )}
      </div>

      {/* ৩. ডকুমেন্ট এরিয়া (A4 পেজ) */}
      <main className="de-document-area">
        <div
          className="de-page-wrap"
          style={{ transform: `scale(${zoom})`, transformOrigin: "top center", width: pageW, maxWidth: "100%" }}
          onPointerDown={handlePagePointerDown}
          onTouchStart={handlePagePointerDown}
          onBlur={handlePageBlur}
        >
          <div className="de-page-sheet">
            {liveHeader ? (
              <div
                className="de-live-header"
                contentEditable={false}
                style={{ padding: `${marginPx}px ${marginPx}px 0` }}
              >
                <HeaderPreview header={liveHeader} />
              </div>
            ) : (
              <div
                className="de-live-header-hint"
                contentEditable={false}
                style={{ padding: `24px ${marginPx}px 12px` }}
              >
                হেডার এখানে দেখা যাবে — উপরে Smart / Dynamic Header থেকে নির্বাচন করুন
              </div>
            )}
            <div
              ref={pageRef}
              className={`de-page${showMarks ? " show-marks" : ""}${watermark ? " has-watermark" : ""}`}
              contentEditable
              suppressContentEditableWarning
              onInput={updateWordCount}
              onMouseUp={handlePageSelect}
              onKeyUp={handlePageSelect}
              style={{
                width: "100%",
                maxWidth: "none",
                minHeight: pageH,
                padding: marginPx,
                columnCount: colCount,
              }}
            />
          </div>
          {drawMounted && (
            <canvas
              ref={canvasRef}
              className="de-draw-canvas"
              style={{ pointerEvents: drawActive ? "auto" : "none" }}
              onPointerDown={drawStart}
              onPointerMove={drawMove}
              onPointerUp={drawEnd}
              onPointerLeave={drawEnd}
            />
          )}
        </div>
      </main>

      {/* এক্সপোর্ট/কনভার্ট বার */}
      <div className="de-convert-bar">
        <span className="de-convert-msg">
          {msg || `Word count: ${wordCount}`}
        </span>
        <button type="button" onClick={convert} disabled={busy}>
          {busy ? "প্রক্রিয়া চলছে…" : "প্রশ্নপত্র বানান →"}
        </button>
      </div>
    </div>
  );

  // ---- Insert/utility helpers ----
  function insertBlankPage() {
    const el = pageRef.current;
    if (!el) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = `<div class="de-page-break" contenteditable="false"><p>— নতুন পৃষ্ঠা —</p></div><p><br/></p>`;
    const nodes = Array.from(wrap.childNodes);
    let ok = false;
    for (const n of nodes) {
      if (insertNodeAtCaret(n)) ok = true;
    }
    if (!ok) {
      el.insertAdjacentHTML(
        "beforeend",
        `<div class="de-page-break" contenteditable="false"><p>— নতুন পৃষ্ঠা —</p></div><p><br/></p>`,
      );
      updateWordCount();
    }
    setMsg("নতুন পৃষ্ঠা যোগ হয়েছে।");
  }
  function insertTable() {
    const el = pageRef.current;
    if (!el) return;
    const table = document.createElement("table");
    table.setAttribute("border", "1");
    table.setAttribute("style", "border-collapse:collapse;width:100%");
    table.innerHTML = "<tr><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr>";
    // টেবিল ব্লক এলিমেন্ট — ক্যারেটের ব্লকের পরে বসাই
    const block = currentBlock();
    if (block) {
      block.insertAdjacentElement("afterend", table);
    } else {
      el.insertAdjacentElement("afterbegin", table);
    }
    collapseAfter(table);
    el.focus();
    updateWordCount();
    setMsg("টেবিল যোগ হয়েছে।");
  }
  function addImage() {
    const el = pageRef.current;
    if (!el) return;
    const url = imageUrl.trim();
    if (!url) {
      setMsg("ইমেজ URL দিন।");
      return;
    }
    const img = document.createElement("img");
    img.setAttribute("src", url);
    img.setAttribute("style", "max-width:100%");
    const ok = insertNodeAtCaret(img);
    setImageUrl("");
    setShowImagePanel(false);
    setMsg(ok ? "ছবি যোগ হয়েছে।" : "ছবি যোগ হয়নি — পেজে ক্যারেট বসিয়ে আবার চেষ্টা করুন।");
  }
  function insertPageNo() {
    const el = pageRef.current;
    if (!el) return;
    const n = el.querySelectorAll("[data-page-no]").length + 1;
    const span = document.createElement("span");
    span.setAttribute("data-page-no", "");
    span.setAttribute("style", "display:block;text-align:center");
    span.textContent = `পৃষ্ঠা ${bn(n)}`;
    const ok = insertNodeAtCaret(span);
    setMsg(ok ? `পৃষ্ঠা নম্বর ${bn(n)} যোগ হয়েছে।` : "পৃষ্ঠা নম্বর যোগ হয়নি।");
  }
  function pasteFromClipboard() {
    navigator.clipboard
      ?.readText()
      .then((t) => onPasteText(t))
      .catch(() => setMsg("ক্লিপবোর্ড পড়তে পারলে ম্যানুয়াল পেস্ট করুন।"));
  }
  // Clear — দুই ধাপে: প্রথম চাপে সতর্ক, দ্বিতীয় চাপে মোছা
  function clearDoc() {
    const el = pageRef.current;
    if (!el) return;
    if (!clearArmed) {
      setClearArmed(true);
      setMsg("আবার চাপলে ডকুমেন্ট মুছে যাবে।");
      return;
    }
    setClearArmed(false);
    el.innerHTML = "";
    updateWordCount();
    setMsg("ডকুমেন্ট পরিষ্কার হয়েছে।");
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

// সংখ্যা বাংলায় (১, ২, ৩…)
const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
function bn(n: number): string {
  return String(n)
    .split("")
    .map((d) => BN_DIGITS[Number(d)] ?? d)
    .join("");
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
