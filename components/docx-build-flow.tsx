"use client";

import { useState } from "react";
import DocxEditor from "@/components/docx-editor";
import QbBuilder from "@/components/qb-builder";
import DocxPrintPreview from "@/components/docx-print-preview";
import type { PaperHeaderConfig } from "@/lib/paper-header";
import type { PaperItem } from "@/lib/paper-builder";

/**
 * docx editor → প্রিন্ট ফ্লো।
 * Editor-এ Word-মতো ডকুমেন্ট সম্পাদনা, তারপর "প্রশ্নপত্র বানান" বাটনে
 * parsed items + নির্বাচিত Smart/Dynamic হেডার দিয়ে প্রিন্ট-রেডি কাগজ
 * দেখায় — প্রিন্ট শিট নিজে থেকে খোলে না, "প্রিন্ট করুন" চাপলে খোলে
 * (auto-print পাতা modal করে ফেরার বোতাম অচল করে দিত)। Builder-এ
 * সম্পাদনা শুধু প্রিভিউর ছোট লিংক থেকে, চাইলে। এডিটর সব মোডে মাউন্টেড
 * থাকে (লুকানো অবস্থায়), তাই ফিরলে লেখা অটুট থাকে।
 * হেডার কিছু না বাছা থাকলে null যায় — প্রিভিউ তখন অটো ডিফল্ট হেডার বসায়।
 * ডাটাবেজে কিছু সেভ হয় না।
 */
export default function DocxBuildFlow({
  supportHref,
  tutorialHref,
}: {
  supportHref?: string;
  tutorialHref?: string;
}) {
  const [mode, setMode] = useState<"editor" | "print" | "builder">("editor");
  const [items, setItems] = useState<PaperItem[] | null>(null);
  const [header, setHeader] = useState<PaperHeaderConfig | null>(null);

  function handleConvert(converted: PaperItem[], h: PaperHeaderConfig | null) {
    setItems(converted);
    setHeader(h);
    setMode("print");
  }

  // এডিটরকে সব মোডে মাউন্টেড রাখি, প্রিন্ট/builder মোডে শুধু লুকিয়ে রাখি
  // (display:none) — নইলে প্রিভিউ থেকে ফিরলে এডিটর নতুন করে মাউন্ট হয়
  // আর টাইপ করা লেখা মুছে যায় (live-এ যাচাইয়ে এটাই দেখা গেছে: ফেরার
  // বোতাম কাজ করলেও পাতা খালি, word count 0)। মাউন্টেড থাকলে লেখা,
  // সিলেকশন, আঁকা আর হেডার-নির্বাচন — সব আগের মতোই থাকে।
  return (
    <>
      <div style={{ display: mode === "editor" ? "contents" : "none" }}>
        <DocxEditor onConvert={handleConvert} />
      </div>
      {mode === "print" && items && (
        <DocxPrintPreview
          items={items}
          header={header}
          onBack={() => {
            // এডিটরে ফিরলে উপরে তুলি — নইলে টুলবার ফোল্ডের নিচে থাকে
            setMode("editor");
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
          }}
          onEditInBuilder={() => setMode("builder")}
        />
      )}
      {mode === "builder" && items && (
        <QbBuilder
          initialItems={items}
          initialHeader={header ?? undefined}
          skipSelectionLoad
          supportHref={supportHref}
          tutorialHref={tutorialHref}
        />
      )}
    </>
  );
}
