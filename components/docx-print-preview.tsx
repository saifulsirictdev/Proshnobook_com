"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  const [mounted, setMounted] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const previewRef = useRef<HTMLDivElement>(null);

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

  // পোর্টাল শুধু ক্লায়েন্টে বসাই (SSR-এ document নেই)
  useEffect(() => {
    setMounted(true);
  }, []);

  // প্রিভিউ খুললেই কাগজটা চোখের সামনে আনি — convert-এর পর এডিটরে
  // নিচে স্ক্রল করা থাকলে কাগজটা ফোল্ডের নিচে পড়ে যেত
  useEffect(() => {
    if (!mounted) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [mounted]);

  // ফোনের পর্দায় A4 কাগজটা পুরো দেখাতে builder-এর মতো স্কেল করি
  // (ছাপায় paper.css zoom:1 বাধ্যতামূলক, তাই স্কেল ছাপায় ধরে না)
  const [pw] = paperDimensions(s);
  useEffect(() => {
    if (!mounted) return;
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
  }, [mounted, pw]);

  // প্রিভিউ বসার পর মোবাইল প্রিন্ট শিট নিজে থেকেই খুলে দিই
  useEffect(() => {
    if (!mounted) return;
    const t = setTimeout(() => window.print(), 900);
    return () => clearTimeout(t);
  }, [mounted]);

  const first = parts[0];
  if (!mounted || !first) return null;

  return createPortal(
    <div className="de-print-portal">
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
        <button type="button" className="de-print-back" onClick={onBack}>
          ← সম্পাদনায় ফিরুন
        </button>
        <button
          type="button"
          className="de-print-builder-link"
          onClick={onEditInBuilder}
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
    </div>,
    document.body,
  );
}
