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
 * দেখায় আর মোবাইল প্রিন্ট শিট খুলে দেয় — পুরনো Question Paper Studio-তে
 * যায় না। Builder-এ সম্পাদনা শুধু প্রিভিউর ছোট লিংক থেকে, চাইলে।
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

  if (mode === "builder" && items) {
    return (
      <QbBuilder
        initialItems={items}
        initialHeader={header ?? undefined}
        skipSelectionLoad
        supportHref={supportHref}
        tutorialHref={tutorialHref}
      />
    );
  }

  if (mode === "print" && items) {
    return (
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
    );
  }

  return <DocxEditor onConvert={handleConvert} />;
}
