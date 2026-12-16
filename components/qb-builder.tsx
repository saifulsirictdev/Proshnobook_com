"use client";
import {
  applyEnglishTextEdits,
  resolveEnglishField,
} from "@/lib/english/editable-text";
import { autoModelSections } from "@/lib/auto-model-paper";
import { arabicSectionPaperItems } from "@/lib/madrasa-arabic-model";
import { screenPreviewScale } from "@/lib/screen-preview-scale.cjs";
import { loadEnglishPaper } from "@/app/actions/english-paper";
import {
  PAPER_SECTION_ORDER,
  paperSectionTitle,
  cqDivisionGroups,
} from "@/lib/paper-sections";
import RichPaperText from "@/components/paper-builder/rich-paper-text";
import WalletCheckout from "@/components/wallet-checkout";
import { checkPurchasedPaperAccess } from "@/app/actions/purchased-paper-access";
import {
  checkQuestionAccess,
  checkSelectionAccess,
} from "@/app/actions/wallet";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  lazy,
  Suspense,
} from "react";
import { deckSignature, slideQuestion } from "@/lib/question-slides";
const QuestionDownloads = lazy(() => import("./question-slides/studio"));
import { Download, Shuffle, Plus, AlertCircle, FileUp } from "lucide-react";
import HeaderManager from "@/components/paper-builder/header-manager";
import DefaultHeaderEditor from "@/components/paper-builder/default-header-editor";
import DocxQuestionImport from "@/components/docx-question-import";
import {
  paperClassLabel,
  resolveDefaultHeader,
  withDefaultHeader,
} from "@/lib/default-paper-header";
import { currentHeader, applyHeader, type PaperHeaderConfig } from "@/lib/paper-header";
import PaperSettingsPanel from "@/components/paper-builder/settings";
import PaperPreview, {
  type PreviewQuestion,
} from "@/components/paper-builder/preview";
import {
  defaults,
  restoreSettings,
  paperDimensions,
  bookletOrder,
  duplicateIds,
  questionType,
  shuffled,
  safeImage,
  type PaperSettings,
  type PaperItem,
} from "@/lib/paper-builder";
import "katex/dist/katex.min.css";
import "./paper-builder/paper.css";
import "./paper-builder/inline-workspace.css";
export default function QbBuilder({
  supportHref = "/contact-us",
  tutorialHref,
  purchased,
  english,
  initialItems,
  initialHeader,
  skipSelectionLoad,
}: {
  english?: {
    key: string;
    items: PaperItem[];
    settings: PaperSettings;
    useDefaultHeader?: boolean;
    saveSettings?: (
      s: PaperSettings,
    ) => Promise<{ ok: boolean; error?: string }>;
    onSettings: (s: PaperSettings) => void;
    onExchange?: (id: string, settings: PaperSettings) => void;
  };
  purchased?: { id: string; items: PaperItem[]; settings: PaperSettings };
  supportHref?: string;
  tutorialHref?: string;
  initialItems?: PaperItem[];
  initialHeader?: PaperHeaderConfig;
  /** docx editor পথে DB selection load বাদ (কোনো error আসবে না) */
  skipSelectionLoad?: boolean;
}) {
  const [items, setItems] = useState<PaperItem[]>([]),
    [s, setSettings] = useState<PaperSettings>(() =>
      withDefaultHeader(defaults()),
    ),
    [loading, setLoading] = useState(true),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [missingCount, setMissingCount] = useState(0);
  const [downloadChoices, setDownloadChoices] = useState(false);
  const [edit, setEdit] = useState(false),
    [division, setDivision] = useState(""),
    [storageError, setStorageError] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const [newDivision, setNewDivision] = useState("");
  const [headerEditRequest, requestHeaderEdit] = useState(0);
  const [divisionQuestion, setDivisionQuestion] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [exchanging, setExchanging] = useState(false);
  const [alternatives, setAlternatives] = useState<{
    originalId: string;
    choices: {
      id: string;
      label: string;
      subject: string;
      topic: string;
      type: string;
      locked: boolean;
      item?: PaperItem;
    }[];
  } | null>(null);
  const [checkoutAlternative, setCheckoutAlternative] = useState("");
  // নিজের docx/লেখা থেকে প্রশ্ন import মোডাল খোলা রাখার state
  const [importOpen, setImportOpen] = useState(false);
  const alternativesRef = useRef<HTMLElement>(null);
  function chooseAlternative(originalId: string, replacement: PaperItem) {
    if (
      !items.some((q) => q.id === originalId) ||
      items.some((q) => q.id === replacement.id)
    )
      return;
    const next = items.map((q) => (q.id === originalId ? replacement : q));
    try {
      localStorage.setItem(
        "qb:selected",
        JSON.stringify(next.map((q) => q.id)),
      );
    } catch {
      setStorageError(true);
    }
    update({ ...s });
    setItems(next);
    setAlternatives(null);
    setCheckoutAlternative("");
    setActionMessage(
      "আপনার বাছাই করা একই অধ্যায় ও ধরনের বিকল্প প্রশ্ন বসানো হয়েছে।",
    );
  }
  async function questionAction(
    id: string,
    action: "remove" | "reset" | "exchange",
  ) {
    setActionMessage("");
    if (action === "reset") {
      const edits = { ...s.edits };
      delete edits[id];
      update({ ...s, edits });
      return;
    }
    if (action === "remove") {
      if (!window.confirm("এই প্রশ্নপত্র থেকে প্রশ্নটি সরাবেন?")) return;
      update({ ...s, excludedIds: [...s.excludedIds, id] });
      return;
    }
    if (english) {
      english.onExchange?.(id.split(":flow:")[0], s);
      return;
    }
    if (purchased) {
      setActionMessage(
        "কেনা প্রশ্নপত্রে প্রশ্নের লেখা সম্পাদনা করতে পারবেন। প্রশ্নব্যাংক থেকে নতুন প্রশ্ন নিতে আলাদা নির্বাচন ও checkout প্রয়োজন।",
      );
      return;
    }
    if (exchanging) return;
    setExchanging(true);
    try {
      const res = await fetch("/api/qb/replacement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, exclude: items.map((q) => q.id) }),
      });
      const result = await res.json();
      if (!res.ok || !result.alternatives?.length)
        throw Error(result.error || "বিকল্প পাওয়া যায়নি।");
      setAlternatives({ originalId: id, choices: result.alternatives });
      requestAnimationFrame(() =>
        alternativesRef.current?.scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        }),
      );
    } catch (e) {
      setActionMessage(
        e instanceof Error ? e.message : "প্রশ্ন বদলানো যায়নি।",
      );
    } finally {
      setExchanging(false);
    }
  }
  useEffect(() => {
    // docx editor থেকে আনা প্রশ্ন সরাসরি বসাই (ডাটাবেজ load করব না)
    if (initialItems && initialItems.length) {
      setItems(initialItems);
      let baseSettings = withDefaultHeader(defaults());
      if (initialHeader) {
        try {
          baseSettings = applyHeader(baseSettings, initialHeader);
        } catch {
          /* হেডার অবৈধ হলে default রাখি */
        }
      }
      setSettings(baseSettings);
      setDivision(baseSettings.cfg.divisionFilter);
      setReady(true);
      setLoading(false);
      return;
    }
    if (english) {
      setItems(english.items);
      setSettings(
        english.useDefaultHeader
          ? withDefaultHeader(english.settings, true)
          : english.settings,
      );
      setDivision(english.settings.cfg.divisionFilter);
      setReady(true);
      setLoading(false);
      return;
    }
    if (purchased) {
      setItems(purchased.items);
      setSettings(purchased.settings);
      setDivision(purchased.settings.cfg.divisionFilter);
      setReady(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    try {
      const restored = restoreSettings(
        JSON.parse(localStorage.getItem("qb:settings") || "{}"),
      );
      setSettings(withDefaultHeader(restored));
      setDivision(restored.cfg.divisionFilter);
    } catch {}
    setReady(true);
    if (skipSelectionLoad) {
      setReady(true);
      setLoading(false);
      return;
    }
    // Premade (admin-imported) model: items are stored directly in
    // localStorage, not in the question-bank DB. Load them as-is and skip
    // the /api/qb/questions fetch.
    try {
      const premadeRaw = localStorage.getItem("qb:premade-items");
      if (premadeRaw) {
        const premadeItems = JSON.parse(premadeRaw) as PaperItem[];
        if (Array.isArray(premadeItems) && premadeItems.length) {
          setItems(premadeItems);
          setReady(true);
          setLoading(false);
          return;
        }
      }
    } catch {}
    let ids: unknown = [];
    try {
      ids = JSON.parse(localStorage.getItem("qb:selected") || "[]");
    } catch {}
    const selectedIds = Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === "string")
      : [];
    // Premade (admin-imported) model: items are stored directly in
    // localStorage, not in the question-bank DB. Use only the premade
    // items that are part of the current selection; a later database,
    // saved paper, or quiz selection replaces qb:selected, and stale
    // premade items must never override that new selection. A paper may
    // also mix premade items with database questions appended later.
    const premadeById = new Map<string, PaperItem>();
    try {
      const premadeRaw = localStorage.getItem("qb:premade-items");
      if (premadeRaw) {
        const premadeItems = JSON.parse(premadeRaw) as PaperItem[];
        if (Array.isArray(premadeItems)) {
          for (const q of premadeItems)
            if (q && selectedIds.includes(q.id)) premadeById.set(q.id, q);
        }
        if (!premadeById.size) {
          localStorage.removeItem("qb:premade-items");
          localStorage.removeItem("qb:premade-model-id");
        }
      }
    } catch {}
    if (!selectedIds.length) {
      setLoading(false);
      return;
    }
    const dbIds = selectedIds.filter((id) => !premadeById.has(id));
    if (!dbIds.length) {
      setItems(selectedIds.map((id) => premadeById.get(id)!));
      setReady(true);
      setLoading(false);
      return;
    }
    fetch("/api/qb/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: dbIds }),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        const loaded: PaperItem[] = Array.isArray(d.items) ? d.items : [];
        const loadedById = new Map(loaded.map((q) => [q.id, q]));
        const mc = dbIds.filter((id) => !loadedById.has(id)).length;
        setItems(
          selectedIds.flatMap((id) => {
            const item = premadeById.get(id) ?? loadedById.get(id);
            return item ? [item] : [];
          }),
        );
        setMissingCount(mc);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError("প্রশ্ন লোড হয়নি। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!ready || purchased || english) return;
    try {
      localStorage.setItem("qb:settings", JSON.stringify(s));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [s, ready]);
  useEffect(() => {
    if (english && ready) english.onSettings(s);
  }, [s, ready]);
  const history = useRef<{
    past: { settings: PaperSettings; items: PaperItem[] }[];
    future: { settings: PaperSettings; items: PaperItem[] }[];
  }>({ past: [], future: [] });
  const liveItems = useRef(items);
  liveItems.current = items;
  const liveSettings = useRef(s);
  liveSettings.current = s;
  const [, setHistoryTick] = useState(0);
  useEffect(() => {
    if (!purchased && !english && ready && !loading && items.length) {
      try {
        localStorage.setItem(
          "qb:selected",
          JSON.stringify(items.map((q) => q.id)),
        );
      } catch {
        setStorageError(true);
      }
    }
  }, [items, ready, loading]);
  const undo = () => {
    const prev = history.current.past.pop();
    if (!prev) return;
    history.current.future.push({ settings: s, items });
    setSettings(prev.settings);
    setItems(prev.items);
    setHistoryTick((v) => v + 1);
  };
  const redo = () => {
    const next = history.current.future.pop();
    if (!next) return;
    history.current.past.push({ settings: s, items });
    setSettings(next.settings);
    setItems(next.items);
    setHistoryTick((v) => v + 1);
  };
  const update = useCallback((next: PaperSettings) => {
    history.current.past.push({
      settings: liveSettings.current,
      items: liveItems.current,
    });
    if (history.current.past.length > 60) history.current.past.shift();
    history.current.future = [];
    liveSettings.current = next;
    setHistoryTick((v) => v + 1);
    setSettings(next);
    try {
      if (!purchased && !english)
        localStorage.setItem("qb:settings", JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, []);
  // নিজের docx/লেখা থেকে import করা প্রশ্নগুলো প্রশ্নপত্রে যুক্ত করা।
  // ডাটাবেজ প্রশ্নের সাথে id দ্বন্দ্ব না হয় — নতুন id গুলো আগে থেকে নেওয়া হয়।
  function addImportedItems(incoming: PaperItem[]) {
    if (!incoming.length) return;
    const existingIds = new Set(items.map((q) => q.id));
    const fresh = incoming.filter((q) => !existingIds.has(q.id));
    if (!fresh.length) return;
    history.current.past.push({
      settings: liveSettings.current,
      items: liveItems.current,
    });
    if (history.current.past.length > 60) history.current.past.shift();
    history.current.future = [];
    setItems((prev) => [...prev, ...fresh]);
    setHistoryTick((v) => v + 1);
    setActionMessage(
      `নিজের docx/লেখা থেকে ${fresh.length}টি প্রশ্ন প্রশ্নপত্রে যুক্ত হয়েছে।`,
    );
  }
  async function saveDefaultHeader(next: PaperSettings) {
    if (english) {
      if (!english.saveSettings)
        return {
          ok: false,
          error: "প্রশ্নপত্র সেভ করার ব্যবস্থা পাওয়া যায়নি।",
        };
      const result = await english.saveSettings(next);
      if (!result.ok) return result;
    } else {
      try {
        localStorage.setItem("qb:settings", JSON.stringify(next));
        setStorageError(false);
      } catch {
        setStorageError(true);
        return {
          ok: false,
          error:
            "ব্রাউজারে হেডার সেভ হয়নি। স্টোরেজ পরীক্ষা করে আবার চেষ্টা করুন।",
        };
      }
    }
    update(next);
    return { ok: true };
  }
  const data = useMemo(
    () =>
      items
        .filter((q) => !s.excludedIds.includes(q.id))
        .map((q) =>
          applyEnglishTextEdits(
            { ...q, ...s.edits[q.id] },
            s.edits[q.id]?.englishText,
          ),
        ),
    [items, s.edits, s.excludedIds],
  );
  const counts = useMemo(
    () => ({
      MCQ: data.filter((q) => questionType(q) === "MCQ").length,
      CQ: data.filter((q) => questionType(q) === "CQ").length,
      SHORT: data.filter((q) => questionType(q) === "SHORT").length,
    }),
    [data],
  );
  const duplicates = useMemo(() => duplicateIds(data), [data]);
  const divisions = Array.from(
    new Set(
      data
        .filter((q) => questionType(q) === "CQ")
        .map((q) => s.attachments[q.id]?.division || q.topic || "সাধারণ বিভাগ"),
    ),
  );
  const inline = edit
    ? {
        editable: true,
        resolve(q: PaperItem, path: string): string | null {
          const base = data.find((x) => x.id === q.id.split(":flow:")[0]) ?? q;
          if (path === "text") return base.text;
          if (path === "stimulus") return base.stimulus || "";
          if (path.startsWith("sub:"))
            return (
              base.subQuestions?.[
                path.slice(4) as keyof NonNullable<PaperItem["subQuestions"]>
              ] ?? ""
            );
          if (path.startsWith("opt:"))
            return base.options?.[path.slice(4)] ?? "";
          if (base.englishGroup)
            return resolveEnglishField(base.englishGroup, path)?.value ?? null;
          return null;
        },
        save(q: PaperItem, path: string, value: string) {
          const baseId = q.id.split(":flow:")[0];
          const base = data.find((x) => x.id === baseId);
          if (!base) return;
          if (path === "text") return questionEdit(base, { text: value });
          if (path === "stimulus")
            return questionEdit(base, { stimulus: value });
          if (path.startsWith("sub:")) {
            const key = path.slice(4);
            return questionEdit(base, {
              subQuestions: { ...base.subQuestions!, [key]: value },
            });
          }
          if (path.startsWith("opt:")) {
            const key = path.slice(4);
            return questionEdit(base, {
              options: { ...base.options!, [key]: value },
            });
          }
          const resolved = base.englishGroup
            ? resolveEnglishField(base.englishGroup, path)
            : null;
          if (resolved)
            questionEdit(base, {
              englishText: {
                ...s.edits[baseId]?.englishText,
                [resolved.key]: value,
              },
            });
        },
        saveMarks(q: PaperItem, part: string | null, value: number) {
          const baseId = q.id.split(":flow:")[0];
          const base = data.find((x) => x.id === baseId);
          if (!base) return;
          if (part)
            questionEdit(base, {
              partMarks: { ...(base.partMarks ?? {}), [part]: value },
            });
          else questionEdit(base, { marks: value });
        },
        attachment(
          id: string,
          patch: Partial<PaperSettings["attachments"][string]>,
        ) {
          attachment(id.split(":flow:")[0], patch);
        },
      }
    : undefined;
  function attachment(
    id: string,
    patch: Partial<PaperSettings["attachments"][string]>,
  ) {
    const old = s.attachments[id] || {
      image: "",
      division: "",
      important: false,
    };
    update({
      ...s,
      attachments: { ...s.attachments, [id]: { ...old, ...patch } },
    });
  }
  function questionEdit(
    q: PaperItem,
    patch: Partial<PaperSettings["edits"][string]>,
  ) {
    update({
      ...s,
      edits: {
        ...s.edits,
        [q.id]: {
          ...{
            text: q.text,
            options: q.options,
            stimulus: q.stimulus,
            subQuestions: q.subQuestions,
          },
          ...s.edits[q.id],
          ...patch,
        },
      },
    });
  }
  const printCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => printCleanup.current?.(), []);
  async function authorizeDownload() {
    try {
      const access = english
        ? {
            ok: !!(await loadEnglishPaper(english.key)),
            error: "এই draft-এ প্রবেশাধিকার নেই।",
          }
        : purchased
          ? await checkPurchasedPaperAccess(purchased.id)
          : await (async () => {
              const allIds = data
                .filter((q) => q.source !== "docx_import")
                .map((q) => q.id);
              let premadeIds: string[] = [];
              let premadeModelId = "";
              try {
                const premadeRaw =
                  localStorage.getItem("qb:premade-items");
                if (premadeRaw) {
                  const premadeItems = JSON.parse(premadeRaw);
                  const premadeIdSet = new Set(
                    Array.isArray(premadeItems)
                      ? premadeItems.map(
                          (q: { id?: unknown }) => q?.id,
                        )
                      : [],
                  );
                  premadeIds = allIds.filter((id) =>
                    premadeIdSet.has(id),
                  );
                  premadeModelId =
                    localStorage.getItem("qb:premade-model-id") || "";
                }
              } catch {}
              if (premadeIds.length)
                return checkSelectionAccess({
                  dbIds: allIds.filter(
                    (id) => !premadeIds.includes(id),
                  ),
                  premadeModelId,
                  premadeIds,
                });
              if (!allIds.length) return { ok: true, error: "" };
              return checkQuestionAccess(allIds);
            })();
      if (!access.ok) {
        setActionMessage(access.error);
        return false;
      }
    } catch {
      setActionMessage("Payment যাচাই হয়নি। আবার চেষ্টা করুন।");
      return false;
    }
    return true;
  }
  function slideInputs() {
    if (data.some((q) => q.englishGroup))
      throw new Error(
        "Passage-সহ English গ্রুপ স্লাইডে এখনও সমর্থিত নয়। গ্রুপ ভাঙা হয়নি; Word বা PDF ব্যবহার করুন।",
      );
    const base = s.seed + (s.setName === "খ" ? 7919 : 0);
    const model = autoModelSections(data, s);
    // Arabic section paper: configured section order, never type order.
    const arabicOrdered = model ? null : arabicSectionPaperItems(data);
    const views = model
      ? model.flatMap((p) => p.questions)
      : arabicOrdered
        ? arabicOrdered.map((q) => ({
            q,
            opts: Object.entries(q.options || {}).filter(
              (v): v is [string, string] => typeof v[1] === "string",
            ),
          }))
        : PAPER_SECTION_ORDER.flatMap((type) =>
          shuffled(
            data.filter((q) => questionType(q) === type),
            base,
          ).map((q, i) => ({
            q,
            opts: shuffled(
              Object.entries(q.options || {}).filter(
                (v): v is [string, string] => typeof v[1] === "string",
              ),
              base ? base + i + 1 : 0,
            ),
          })),
        );
    return views.map((v, i) => slideQuestion(v.q, i + 1, v.opts, s));
  }
  async function print(mode: "normal" | "booklet" = "normal") {
    if (!(await authorizeDownload())) return;
    // Never let a cancelled/stale booklet session affect a normal PDF.
    printCleanup.current?.();
    await document.fonts.ready;
    await Promise.all(
      Array.from(
        document.querySelectorAll<HTMLImageElement>(".paper-sheet img"),
      ).map((img) => img.decode().catch(() => {})),
    );
    await new Promise((resolve) => setTimeout(resolve, 150));
    if (mode === "normal" && s.cfg.orientation !== "landscape") {
      window.print();
      return;
    }
    const sheets = Array.from(
      document.querySelectorAll<HTMLElement>("#paper .paper-sheet"),
    );
    if (!sheets.length) return;
    const output = document.createElement("div");
    output.className = "booklet-output";
    const [w, h] = paperDimensions(s),
      sw = Math.max(w, h),
      sh = Math.min(w, h),
      scale =
        s.cfg.orientation === "landscape" ? 1 : Math.min(sw / 2 / w, sh / h);
    // Do not clip an oversized image/question inside a folded half-sheet.
    if (
      s.cfg.orientation === "landscape" &&
      sheets.some(
        (sheet) =>
          Math.max(sheet.offsetHeight, sheet.scrollHeight) >
            (sh * 96) / 25.4 + 3 || sheet.scrollWidth > sheet.clientWidth + 3,
      )
    ) {
      setActionMessage(
        "বুকলেটের অর্ধপৃষ্ঠায় কিছু লেখা/ছবি ধরছে না। ফন্ট, মার্জিন বা ছবির আকার কমিয়ে আবার চেষ্টা করুন; কোনো প্রশ্ন কেটে প্রিন্ট করা হয়নি।",
      );
      return;
    }
    for (const side of bookletOrder(sheets.length)) {
      const row = document.createElement("div");
      row.className = "booklet-imposed";
      row.style.cssText = `width:${sw}mm;height:${sh}mm;display:flex;overflow:hidden;`;
      for (const index of side) {
        const cell = document.createElement("div");
        cell.style.cssText = `width:${sw / 2}mm;height:${sh}mm;overflow:hidden;display:flex;justify-content:center;align-items:center;`;
        if (index !== null) {
          const clone = sheets[index].cloneNode(true) as HTMLElement;
          clone
            .querySelectorAll("[data-noprint]")
            .forEach((node) => node.remove());
          clone.style.zoom = String(scale);
          clone.style.flexShrink = "0";
          cell.append(clone);
        }
        row.append(cell);
      }
      output.append(row);
    }
    const printStyle = document.createElement("style");
    printStyle.textContent = `@media print { @page {size:${sw}mm ${sh}mm;margin:0} body.booklet-print main,body.booklet-print header,body.booklet-print footer,body.booklet-print nav,body.booklet-print [data-noprint]{display:none!important} body.booklet-print .booklet-output{display:block!important} .booklet-imposed{break-after:page!important}.booklet-imposed:last-child{break-after:auto!important}.booklet-imposed .paper-sheet{break-after:auto!important;page-break-after:auto!important;} }`;
    const cleanup = () => {
      output.remove();
      printStyle.remove();
      document.body.classList.remove("booklet-print");
      window.removeEventListener("afterprint", cleanup);
      if (printCleanup.current === cleanup) printCleanup.current = null;
    };
    document.body.append(output, printStyle);
    document.body.classList.add("booklet-print");
    printCleanup.current = cleanup;
    window.addEventListener("afterprint", cleanup);
    window.print();
  }
  const enriched = {
    ...s,
    info: s.header.enabled
      ? s.info
      : {
          ...s.info,
          cls:
            paperClassLabel(s.info.cls) ||
            Array.from(
              new Set(
                data
                  .map((q) => q.category)
                  .filter(Boolean)
                  .map((category) => paperClassLabel(category as string)),
              ),
            ).join(", "),
          subject:
            s.info.subject ||
            Array.from(
              new Set(data.map((q) => q.subject).filter(Boolean)),
            ).join(", "),
          chapter:
            s.info.chapter ||
            Array.from(new Set(data.map((q) => q.topic).filter(Boolean))).join(
              ", ",
            ),
        },
  };
  const [pw, ph] = paperDimensions(s);
  const style = `@page { size: ${pw}mm ${ph}mm; margin: 0; }`;
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const calculate = () => setPreviewScale(
      screenPreviewScale(el.clientWidth - 8, pw, window.innerWidth),
    );
    const observer = new ResizeObserver(calculate);
    const desktop = window.matchMedia("(min-width: 1024px)");
    observer.observe(el);
    desktop.addEventListener("change", calculate);
    calculate();
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", calculate);
    };
  }, [pw, loading, items.length]);
  function sections(setName: string) {
    const base = s.seed + (setName === "খ" ? 7919 : 0);
    const types = PAPER_SECTION_ORDER;
    // Arabic section paper: one part in configured section order
    // (الف→ب→…), no generic ক/খ-বিভাগ heading, whatever the stored
    // SQ/CQ type of each section item. Other papers keep type grouping.
    const arabicOrdered = arabicSectionPaperItems(data);
    const parts =
      autoModelSections(data, s) ??
      (arabicOrdered
        ? [
            {
              type: "SHORT",
              title: "",
              instruction: "",
              questions: arabicOrdered.map((q) => {
                const opts = Object.entries(q.options || {}).filter(
                  (entry): entry is [string, string] =>
                    typeof entry[1] === "string",
                );
                return {
                  q,
                  opts,
                  ci: opts.findIndex(([key]) => key === q.correct),
                };
              }),
            },
          ]
        : types
        .flatMap((type) => {
          const selected = shuffled(
            data.filter((q) => questionType(q) === type),
            base,
          );
          const groups =
            type === "CQ"
              ? cqDivisionGroups(s.show.divisions, division, divisions)
              : [""];
          return groups.map((group) => {
            const qs = selected.filter(
              (q) =>
                !group ||
                (s.attachments[q.id]?.division || q.topic || "সাধারণ বিভাগ") ===
                  group,
            );
            if (!qs.length) return null;
            const views: PreviewQuestion[] = qs.map((q, i) => {
              const opts = shuffled(
                Object.entries(q.options || {}).filter(
                  (entry): entry is [string, string] =>
                    typeof entry[1] === "string",
                ),
                base ? base + i + 1 : 0,
              );
              return {
                q,
                opts,
                ci: opts.findIndex(([key]) => key === q.correct),
              };
            });
            return {
              type,
              title: english
                ? "English Question Paper"
                : paperSectionTitle(type, s.info.section, group),
              questions: views,
            };
          });
        })
            .filter((section) => section !== null));
    if (!parts.length) return null;
    // Preserve the mature single-section layout; mixed papers share one pagination pass.
    return (
      <div
        id={
          parts.length === 1 && setName === (s.show.autoSet ? "ক" : s.setName)
            ? `paper-section-${parts[0].type}`
            : undefined
        }
      >
        <PaperPreview
          s={enriched}
          defaultHeaderValues={resolveDefaultHeader(s, data)}
          defaultHeaderEditor={
            !purchased && setName === (s.show.autoSet ? "ক" : s.setName) ? (
              <DefaultHeaderEditor
                settings={s}
                items={data}
                editRequest={headerEditRequest}
                update={update}
                onSave={saveDefaultHeader}
                storageError={storageError}
              />
            ) : undefined
          }
          questions={parts[0].questions}
          type={parts[0].type}
          title={parts[0].title}
          sections={s.autoModel || parts.length > 1 ? parts : undefined}
          setName={setName}
          duplicate={duplicates}
          onQuestionAction={edit ? questionAction : undefined}
          inlineEdit={inline}
          previewScale={previewScale}
          onImageSize={(id, size) => attachment(id, { size })}
        />
      </div>
    );
  }
  if (loading)
    return <p className="py-12 text-center">প্রশ্নপত্র প্রস্তুত হচ্ছে…</p>;
  if (error)
    return (
      <div role="alert" className="rounded-xl bg-red-50 p-6 text-red-800">
        {error}
        <button
          onClick={() => window.location.reload()}
          className="ml-3 underline"
        >
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  if (!items.length) {
    // প্রশ্ন নির্বাচন করা থাকলে কিন্তু লোড হতে না পারলে স্পষ্ট জানিয়ে দিতে হবে,
    // না হলে সাধারণ এমপ্ট স্টেট দেখে বোঝা যায় না কেন প্রশ্ন আসছে না।
    if (missingCount > 0) {
      return (
        <div role="alert" className="rounded-2xl border bg-amber-50 px-6 py-16 text-center">
          <h2 className="text-xl font-bold text-amber-900">
            নির্বাচিত প্রশ্নগুলো লোড হয়নি
          </h2>
          <p className="my-3 text-amber-800">
            আপনি {missingCount}টি প্রশ্ন নির্বাচন করেছেন, কিন্তু সেগুলো এখন ব্যবহারযোগ্য নয়। হয়তো প্রশ্নগুলো অনুমোদন হয়নি, প্রাপ্ত হয়নি বা ডিলিট হয়েছে। আবার প্রশ্ন বাছাই করুন।
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              onClick={() => window.location.reload()}
              className="rounded-xl bg-amber-600 px-5 py-3 font-bold text-white"
            >
              আবার চেষ্টা করুন
            </button>
            <Link
              href="/question-builder"
              className="inline-flex rounded-xl bg-emerald-500 px-5 py-3 font-bold text-white"
            >
              + প্রশ্ন বাছাই করুন
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-2xl border bg-white px-6 py-16 text-center">
        <h2 className="text-xl font-bold">আপনার প্রশ্নপত্র তৈরি করুন</h2>
        <p className="my-3 text-slate-500">
          প্রথমে প্রশ্ন নির্বাচন করুন, তারপর হেডার ও পেজ সাজান।
        </p>
        <Link
          href="/question-builder"
          className="inline-flex rounded-xl bg-emerald-500 px-5 py-3 font-bold text-white"
        >
          + প্রশ্ন বাছাই করুন
        </Link>
      </div>
    );
  }
  return (
    <div className="paper-builder-root qb-inline-workspace">
      <style>{style}</style>
      {downloadChoices && (
        <Suspense
          fallback={
            <p data-noprint role="status">
              ডাউনলোডের অপশন লোড হচ্ছে…
            </p>
          }
        >
          <QuestionDownloads
            onClose={() => setDownloadChoices(false)}
            onPDF={() => {
              setDownloadChoices(false);
              void print("normal");
            }}
            authorize={authorizeDownload}
            questions={slideInputs}
            signature={deckSignature(data, s)}
            paperRoot={() => previewRef.current}
            title={s.info.exam || "আমার প্রশ্নপত্র"}
          />
        </Suspense>
      )}
      {missingCount > 0 && (
        <p
          role="alert"
          data-noprint
          className="mb-3 rounded-xl bg-amber-50 p-3 text-amber-900"
        >
          নির্বাচিত {missingCount}টি প্রশ্ন লোড হয়নি বা এখন ব্যবহারযোগ্য নয়।
          আবার প্রশ্ন বাছাই করুন।
        </p>
      )}
      {s.show.divisions && division && divisions.includes(division) && (
        <p
          data-noprint
          role="status"
          className="mb-3 rounded-xl bg-amber-50 p-3 text-amber-900"
        >
          CQ বিভাগ ফিল্টার সক্রিয়: {division}। সব সৃজনশীল প্রশ্ন দেখতে বিভাগ
          থেকে “সব বিভাগ” নির্বাচন করুন।
        </p>
      )}

      <div
        data-noprint
        className="mb-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
            Question paper studio
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            আপনার প্রশ্নপত্র, আপনার মতো
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {items.length}টি প্রশ্ন · {s.cfg.paper} · প্রিন্ট-রেডি প্রিভিউ
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setDownloadChoices(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 font-bold text-white"
          >
            <Download size={18} /> ডাউনলোড
          </button>
          {s.cfg.booklet && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    "এটি সাধারণ PDF নয়: প্রতি পাশে ২টি ছোট পৃষ্ঠা ও প্রয়োজনে ফাঁকা পৃষ্ঠা থাকবে। প্রিন্টে Landscape ও short-edge flip বেছে নিন। বুকলেট তৈরি করবেন?",
                  )
                )
                  void print("booklet");
              }}
              className="rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 font-bold text-amber-900"
            >
              বুকলেট প্রিন্ট (২ পৃষ্ঠা/পাশ)
            </button>
          )}
        </div>
      </div>
      {storageError && (
        <p
          data-noprint
          role="alert"
          className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
        >
          ব্রাউজারের স্টোরেজে সেটিংস রাখা যায়নি। সেভ করার আগে স্টোরেজের
          অনুমতি/খালি জায়গা পরীক্ষা করুন।
        </p>
      )}
      <div className="qb-workspace grid items-start gap-6 lg:grid-cols-[310px_minmax(0,1fr)]">
        <PaperSettingsPanel
          layout="sidebar"
          settings={s}
          update={update}
          edit={edit}
          setEdit={setEdit}
          open={false}
          onClose={() => {}}
          counts={counts}
          supportHref={supportHref}
          tutorialHref={tutorialHref}
          onPrint={() => setDownloadChoices(true)}
          onUndo={undo}
          onRedo={redo}
          canUndo={history.current.past.length > 0}
          canRedo={history.current.future.length > 0}
        />
        <div className="qb-workspace-preview min-w-0">
          <div
            data-noprint
            className="studio-toolbar mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2"
          >
            <span className="text-xs font-bold">সম্পূর্ণ প্রশ্নপত্র:</span>
            {(
              [
                ["bold", "B"],
                ["italic", "I"],
                ["underline", "U"],
                ["strike", "S"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                aria-label={`${key} প্রশ্নপত্র`}
                aria-pressed={s.cfg[key]}
                className="studio-choice"
                onClick={() =>
                  update({ ...s, cfg: { ...s.cfg, [key]: !s.cfg[key] } })
                }
              >
                {label}
              </button>
            ))}
            <label className="text-xs">
              রং{" "}
              <input
                aria-label="প্রশ্নের রং"
                type="color"
                value={s.cfg.ink}
                onChange={(e) =>
                  update({ ...s, cfg: { ...s.cfg, ink: e.target.value } })
                }
              />
            </label>
            <button
              className="studio-choice"
              disabled={!history.current.past.length}
              onClick={undo}
            >
              ↶
            </button>
            <button
              className="studio-choice"
              disabled={!history.current.future.length}
              onClick={redo}
            >
              ↷
            </button>
          </div>
          {(actionMessage || exchanging) && (
            <p
              data-noprint
              role="status"
              className="mb-3 rounded-xl bg-blue-50 p-3 text-sm"
            >
              {exchanging ? "বিকল্প প্রশ্ন খোঁজা হচ্ছে…" : actionMessage}
            </p>
          )}
          {alternatives && (
            <section
              ref={alternativesRef}
              data-noprint
              aria-label="সম্পর্কিত বিকল্প প্রশ্ন"
              className="mb-4 rounded-xl border border-emerald-200 bg-white p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold">সম্পর্কিত বিকল্প — আপনি বাছুন</h2>
                <button
                  type="button"
                  onClick={() => {
                    setAlternatives(null);
                    setCheckoutAlternative("");
                  }}
                >
                  বন্ধ করুন
                </button>
              </div>
              <p className="text-xs">
                একই বিষয়, অধ্যায় ও ধরন। নির্বাচন না করা পর্যন্ত বর্তমান প্রশ্ন
                বদলাবে না।
              </p>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                {alternatives.choices.map((candidate) => (
                  <article key={candidate.id} className="rounded border p-3">
                    <b>{candidate.label}</b>
                    <p className="text-xs">
                      {candidate.subject} · {candidate.topic} · {candidate.type}
                    </p>
                    {candidate.item ? (
                      <>
                        <RichPaperText
                          text={candidate.item.stimulus || candidate.item.text}
                        />
                        {candidate.item.subQuestions &&
                          Object.entries(candidate.item.subQuestions).map(
                            ([key, val]) => (
                              <p key={key}>
                                {key}) <RichPaperText text={val} />
                              </p>
                            ),
                          )}
                        {candidate.item.type === "MCQ" &&
                          Object.entries(candidate.item.options || {}).map(
                            ([key, val]) => (
                              <p key={key}>
                                {key}) <RichPaperText text={val} />
                              </p>
                            ),
                          )}
                        <button
                          type="button"
                          className="studio-choice"
                          onClick={() =>
                            chooseAlternative(
                              alternatives.originalId,
                              candidate.item!,
                            )
                          }
                        >
                          এই প্রশ্নটি নিন
                        </button>
                      </>
                    ) : (
                      <>
                        <p>
                          সম্পূর্ণ প্রশ্ন দেখতে আগে ব্যবহারাধিকার/checkout
                          প্রয়োজন।
                        </p>
                        <button
                          type="button"
                          className="studio-choice"
                          onClick={() => setCheckoutAlternative(candidate.id)}
                        >
                          মূল্য ও Checkout দেখুন
                        </button>
                      </>
                    )}
                  </article>
                ))}
              </div>
              {checkoutAlternative && (
                <div>
                  <WalletCheckout
                    key={checkoutAlternative}
                    ids={[checkoutAlternative]}
                  />
                  <button
                    type="button"
                    disabled={exchanging}
                    className="studio-choice"
                    onClick={() =>
                      questionAction(alternatives.originalId, "exchange")
                    }
                  >
                    Checkout শেষে বিকল্পগুলো আবার দেখুন
                  </button>
                </div>
              )}
            </section>
          )}
          <HeaderManager settings={s} update={update} compact />
          <div data-noprint className="mb-4 flex flex-wrap items-center gap-2">
            <Link
              href="/question-builder?append=1"
              className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-sm"
            >
              <Plus size={16} /> আরও প্রশ্ন যুক্ত করুন
            </Link>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-100"
            >
              <FileUp size={16} /> নিজের docx/লেখা থেকে প্রশ্ন যুক্ত করুন
            </button>
            {(["ক", "খ"] as const).map((name) => (
              <button
                key={name}
                aria-pressed={s.setName === name}
                onClick={() => {
                  const header = currentHeader(s);
                  header.fields.setCode.value = `সেট ${name}`;
                  update({ ...s, setName: name, header });
                }}
                className={`rounded-xl border px-4 py-2 text-sm ${s.setName === name ? "bg-slate-900 text-white" : "bg-white"}`}
              >
                সেট {name}
              </button>
            ))}
            <button
              onClick={() =>
                update({ ...s, seed: Math.floor(Math.random() * 999999) + 1 })
              }
              className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-sm"
            >
              <Shuffle size={15} /> এলোমেলো
            </button>
            {!purchased && s.header.enabled && (
              <button
                data-default-header-restore
                type="button"
                onClick={() => update(withDefaultHeader(s, true))}
                className="qm-action-link"
              >
                ডিফল্ট হেডারে ফিরুন
              </button>
            )}
            {!purchased && !s.header.enabled && (
              <button
                type="button"
                onClick={() => requestHeaderEdit((v) => v + 1)}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900"
              >
                ডিফল্ট হেডার এডিট করুন
              </button>
            )}
            {s.seed > 0 && (
              <button
                onClick={() => update({ ...s, seed: 0 })}
                className="text-sm underline"
              >
                ক্রম রিসেট
              </button>
            )}
          </div>
          {s.show.duplicates && duplicates.size > 0 && (
            <p
              data-noprint
              className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
            >
              <AlertCircle size={16} />
              {duplicates.size}টি পুনরাবৃত্ত প্রশ্ন চিহ্নিত হয়েছে।
            </p>
          )}
          <div
            className={`paper-preview-scroll ${s.cfg.format === "ans" ? "paper-answer-only" : ""}`}
            ref={previewRef}
            id="paper"
          >
            {s.show.answerSheet && (
              <div
                className="paper-page-viewport"
                style={{ zoom: previewScale }}
              >
                <div
                  className="paper-sheet"
                  style={{
                    width: `${pw}mm`,
                    minHeight: `${ph}mm`,
                    padding: `${s.cfg.marginTop}px ${s.cfg.marginRight}px ${s.cfg.marginBottom}px ${s.cfg.marginLeft}px`,
                  }}
                >
                  <h2 className="mb-5 text-center text-xl font-bold">
                    উত্তরপত্র
                  </h2>
                  <p>
                    নাম: ..................................... রোল:
                    ..................
                  </p>
                  <div
                    style={{
                      height: `${Math.max(100, (ph * 96) / 25.4 - s.cfg.marginTop - s.cfg.marginBottom - 100)}px`,
                      backgroundImage:
                        "repeating-linear-gradient(transparent,transparent 29px,#ccc 29px,#ccc 30px)",
                    }}
                  />
                </div>
              </div>
            )}
            {(s.show.autoSet ? ["ক", "খ"] : [s.setName]).map((name) => (
              <div key={name}>{sections(name)}</div>
            ))}
          </div>
          <p
            data-noprint
            className="mt-4 text-xs leading-relaxed text-slate-500"
          >
            PDF পেতে Print → Save as PDF বেছে নিন। Paper size: {s.cfg.paper},
            scale: 100%, margins: None, browser headers/footers: Off।
          </p>
        </div>
        <DocxQuestionImport
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onAdd={addImportedItems}
        />
      </div>
    </div>
  );
}
