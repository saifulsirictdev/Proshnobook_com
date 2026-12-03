"use client";

import { useState } from "react";
import DocxEditor from "@/components/docx-editor";
import QbBuilder from "@/components/qb-builder";
import type { PaperHeaderConfig } from "@/lib/paper-header";
import type { PaperItem } from "@/lib/paper-builder";

/**
 * docx editor → প্রশ্নপত্র builder ফ্লো।
 * Editor-এ Word-মতো ডকুমেন্ট সম্পাদনা, তারপর "প্রশ্নপত্র বানান" বাটনে
 * parsed items + নির্বাচিত Smart/Dynamic হেডার নিয়ে builder খুলে দেয়।
 * হেডার কিছু না বাছা থাকলে null যায় — builder তখন অটো ডিফল্ট হেডার বসায়।
 */
export default function DocxBuildFlow({
  supportHref,
  tutorialHref,
}: {
  supportHref?: string;
  tutorialHref?: string;
}) {
  const [items, setItems] = useState<PaperItem[] | null>(null);
  const [header, setHeader] = useState<PaperHeaderConfig | null>(null);

  function handleConvert(converted: PaperItem[], h: PaperHeaderConfig | null) {
    setItems(converted);
    setHeader(h);
  }

  if (items) {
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

  return <DocxEditor onConvert={handleConvert} />;
}
