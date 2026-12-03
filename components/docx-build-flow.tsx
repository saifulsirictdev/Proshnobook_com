"use client";

import { useState } from "react";
import DocxEditor from "@/components/docx-editor";
import QbBuilder from "@/components/qb-builder";
import { newHeader, type PaperHeaderConfig } from "@/lib/paper-header";
import type { PaperItem } from "@/lib/paper-builder";

/**
 * docx editor → প্রশ্নপত্র builder ফ্লো।
 * Editor-এ Word-মতো ডকুমেন্ট সম্পাদনা, তারপর "প্রশ্নপত্র বানান" বাটনে
 * parsed items + smart header নিয়ে builder খুলে দেয়।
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

  // editor-এর header field গুলো → PaperHeaderConfig তে ম্যাপ
  function buildHeader(h: Record<string, string>): PaperHeaderConfig {
    const base = newHeader();
    const fields = { ...base.fields };
    if (h.institution) fields.institute = { ...fields.institute, value: h.institution, enabled: true };
    if (h.exam) fields.program = { ...fields.program, value: h.exam, enabled: true };
    if (h.class) fields.class = { ...fields.class, value: h.class, enabled: true };
    if (h.subject) fields.subject = { ...fields.subject, value: h.subject, enabled: true };
    if (h.date) {
      fields.extraInfo = {
        ...fields.extraInfo,
        value: fields.extraInfo.value ? `${fields.extraInfo.value} | তারিখ: ${h.date}` : `তারিখ: ${h.date}`,
        enabled: true,
      };
    }
    return {
      ...base,
      enabled: true,
      mode: "smart",
      layout: "header",
      name: h.title || "",
      fields,
    };
  }

  function handleConvert(converted: PaperItem[], h: Record<string, string>) {
    setItems(converted);
    setHeader(buildHeader(h));
  }

  if (items && header) {
    return (
      <QbBuilder
        initialItems={items}
        initialHeader={header}
        skipSelectionLoad
        supportHref={supportHref}
        tutorialHref={tutorialHref}
      />
    );
  }

  return <DocxEditor onConvert={handleConvert} />;
}
