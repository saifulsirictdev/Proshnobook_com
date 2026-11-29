"use client";
import { useState } from "react";
import { FileText } from "lucide-react";

export default function PaperCover({ id, title }: { id: string; title: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <span className={`rp-book-cover rp-book-cover-${state}`}>
      {state !== "ready" && (
        <span className="rp-book-placeholder" aria-hidden="true">
          <FileText size={46} strokeWidth={1.25} />
          <strong>{title}</strong>
          <small>{state === "failed" ? "PDF প্রশ্নপত্র" : "প্রথম পৃষ্ঠা লোড হচ্ছে…"}</small>
        </span>
      )}
      {state !== "failed" && (
        <img
          src={`/api/ready-papers/${encodeURIComponent(id)}/cover`}
          alt={`${title} — PDF-এর প্রথম পৃষ্ঠা`}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      )}
    </span>
  );
}
