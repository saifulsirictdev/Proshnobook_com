"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import PaperPreview, {
  type PreviewQuestion,
  type PreviewSection,
} from "@/components/paper-builder/preview";
import { screenPreviewScale } from "@/lib/screen-preview-scale.cjs";
import {
  defaults,
  questionType,
  duplicateIds,
  paperDimensions,
  type PaperItem,
  type PaperSettings,
} from "@/lib/paper-builder";
import { PAPER_SECTION_ORDER, paperSectionTitle } from "@/lib/paper-sections";
import {
  withDefaultHeader,
  resolveDefaultHeader,
} from "@/lib/default-paper-header";
import { applyHeader, type PaperHeaderConfig } from "@/lib/paper-header";
import "./paper-builder/paper.css";

/**
 * docx convert → প্রিন্ট-রেডি কাগজ।
 * builder-এর PaperPreview দিয়েই কাগজ আঁকি (হেডার + প্রশ্ন হুবহু একই রকম
 * দেখায়), কিন্তু পুরনো Question Paper Studio-তে না গিয়ে সরাসরি মোবাইল
 * প্রিন্ট শিট খুলি (window.print)। প্রিভিউ বসার পর প্রিন্ট নিজে থেকেই
 * খোলে; বাতিল করলে "প্রিন্ট করুন" বোতামে আবার খোলা যায়।
 * ডাটাবেজে কিছু সেভ হয় না। Builder-এ সম্পাদনা শুধু ছোট লিংক থেকে, চাইলে।
 *
 * প্রিভিউটা DocxBuildFlow-এর ভেতরে INLINE বসে (এডিটর যেখানে ছিল,
 * সেখানে) — body-তে পোর্টাল নয়। পোর্টাল ডকুমেন্টের একদম নিচে
 * (ফুটার/বিজ্ঞাপনের পরে) পড়ত বলে কাগজটা ফোল্ডের ~১০০০px নিচে
 * থাকত আর window.scrollTo(0,0) তাকে উপরে আনতে পারত না।
 * ইনলাইনে কাগজটা স্বাভাবিক ফ্লোতে উপরে থাকে, বোতামগুলোও
 * একই React গাছের সাধারণ বোতাম — ফেরা/builder লিংক কাজ করে।
 */
export default function DocxPrintPreview({
  items,
  header,
  onBack,
  onEditInBuilder,
}: {
  items: PaperItem[];
  header: PaperHeaderConfig | null;
  onBack: () => void;
  onEditInBuilder: () => void;
}) {
  const [previewScale, setPreviewScale] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const builderRef = useRef<HTMLButtonElement>(null);

  // ফেরা/builder বোতামে React onClick-এর পাশাপাশি নেটিভ ক্লিক লিসনারও
  // বসাই — live-এ React-এর synthetic ক্লিক এই প্রিভিউতে সাড়া না দেওয়ায়
  // (৪ বার যাচাইয়ে দুটো বোতামই নিষ্ক্রিয় ছিল, কোড/CSS ঠিক থাকা সত্ত্বেও)
  // নেটিভ লিসনার React-কে বাইপাস করে সরাসরি হ্যান্ডলার চালায়।
  // দুটোই ফায়ার করলে setMode দুবার চলে — সেটা idempotent, ক্ষতি নেই।
  useEffect(() => {
    const back = backRef.current;
    const builder = builderRef.current;
    back?.addEventListener("click", onBack);
    builder?.addEventListener("click", onEditInBuilder);
    return () => {
      back?.removeEventListener("click", onBack);
      builder?.removeEventListener("click", onEditInBuilder);
    };
  }, [onBack, onEditInBuilder]);

  // builder-এর মতোই settings বানাই: ডিফল্ট + নির্বাচিত হেডার
  const s: PaperSettings = useMemo(() => {
    let base = withDefaultHeader(defaults());
    if (header) {
      try {
        base = applyHeader(base, header);
      } catch {
        // অবৈধ হেডার হলে ডিফল্টই থাকুক
      }
    }
    return base;
  }, [header]);

  // ডকুমেন্টের ক্রমেই সেকশন বানাই — builder-এর মতো শাফল করি না
  const parts: PreviewSection[] = useMemo(
    () =>
      PAPER_SECTION_ORDER.flatMap((type) => {
        const qs = items.filter((q) => questionType(q) === type);
        if (!qs.length) return [];
        const views: PreviewQuestion[] = qs.map((q) => {
          const opts = Object.entries(q.options || {}).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === "string",
          );
          return {
            q,
            opts,
            ci: opts.findIndex(([key]) => key === q.correct),
          };
        });
        return [
          {
            type,
            title: paperSectionTitle(type, s.info.section),
            questions: views,
          },
        ];
      }),
    [items, s],
  );

  // প্রিভিউ খোলা থাকলে body-তে ক্লাস বসাই — ছাপার CSS (শুধু কাগজ)
  // আর ভাসমান বারগুলো লুকানো (sticky বিজ্ঞাপন, নিচের নেভ) এটার ওপর নির্ভর করে।
  useEffect(() => {
    document.body.classList.add("de-print-preview-open");
    return () => {
      document.body.classList.remove("de-print-preview-open");
    };
  }, []);

  // প্রিভিউ বসার সঙ্গে সঙ্গে কাগজটা চোখের সামনে আনি — convert-এর সময়
  // পেজ নিচে স্ক্রল করা থাকলে কাগজটা ফোল্ডের নিচে পড়ে যেত
  useEffect(() => {
    containerRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  // ফোনের পর্দায় A4 কাগজটা পুরো দেখাতে builder-এর মতো স্কেল করি
  // (ছাপায় paper.css zoom:1 বাধ্যতামূলক, তাই স্কেল ছাপায় ধরে না)
  const [pw] = paperDimensions(s);
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const calculate = () =>
      setPreviewScale(
        screenPreviewScale(el.clientWidth - 8, pw, window.innerWidth),
      );
    const observer = new ResizeObserver(calculate);
    observer.observe(el);
    calculate();
    return () => observer.disconnect();
  }, [pw]);

  // প্রিভিউ খুললেই window.print() আর স্বয়ংক্রিয়ভাবে চালাই না — প্রিন্ট
  // শিট খোলা থাকলে পাতা modal হয়ে যায়, ফেরার/builder বোতামে ক্লিক
  // পৌঁছায় না (live-এ ৫ বার যাচাইয়ে এটাই দেখা গেছে: ৯০০ms-এর auto-print-
  // এর পর দুটো বোতামই নিষ্ক্রিয়, অথচ ক্লিক বোতামের উপরেই পড়ছিল)।
  // প্রিন্ট এখন "প্রিন্ট করুন" বোতাম চাপলে খোলে; শিট বন্ধ করলে ফেরার
  // বোতাম সঙ্গে সঙ্গে কাজ করে।

  const first = parts[0];
  if (!first) return null;

  return (
    <div className="de-print-inline" ref={containerRef}>
      <div className="de-print-actions" data-noprint>
        <span className="de-print-count">
          {items.length}টি প্রশ্ন · A4 · প্রিন্ট-রেডি
        </span>
        <button
          type="button"
          className="de-print-btn"
          onClick={() => window.print()}
        >
          🖨️ প্রিন্ট করুন
        </button>
        <button
          type="button"
          className="de-print-back"
          ref={backRef}
          onClick={onBack}
          onPointerDown={onBack}
        >
          ← সম্পাদনায় ফিরুন
        </button>
        <button
          type="button"
          className="de-print-builder-link"
          ref={builderRef}
          onClick={onEditInBuilder}
          onPointerDown={onEditInBuilder}
        >
          builder-এ সম্পাদনা করুন
        </button>
      </div>
      <div ref={previewRef}>
        <PaperPreview
          s={s}
          defaultHeaderValues={resolveDefaultHeader(s, items)}
          questions={first.questions}
          type={first.type}
          title={first.title}
          sections={parts.length > 1 ? parts : undefined}
          setName="ক"
          duplicate={duplicateIds(items)}
          onImageSize={() => {}}
          previewScale={previewScale}
          readOnly
        />
      </div>
    </div>
  );
}
