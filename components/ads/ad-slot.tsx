"use client";

import { useEffect, useRef } from "react";
import "@/components/ads/ads.css";
import {
  ADS_ENABLED,
  AD_CLIENT,
  AD_SCRIPT,
  AD_SNIPPET_HTML,
  AD_SNIPPETS,
  AD_UNITS,
  type AdSlotName,
} from "@/lib/ads-config";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

// সার্ভার-সাইড গেটিং: showAds=false হলে একটি ডম নোডও রেন্ডার হয় না,
// তাই প্রিমিয়াম ইউজারের ব্রাউজারে বিজ্ঞাপনের স্ক্রিপ্ট লোডই হয় না।
export default function AdSlot({
  slot,
  showAds,
}: {
  slot: AdSlotName;
  showAds: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const unit = AD_UNITS[slot];
  const html = !unit ? (AD_SNIPPETS[slot] || AD_SNIPPET_HTML) : "";
  const show = ADS_ENABLED && showAds;

  useEffect(() => {
    if (!show || !boxRef.current) return;
    if (html) {
      // innerHTML-এ থাকা <script> চলে না — তাই নতুন ট্যাগ বানিয়ে চালাতে হয়।
      boxRef.current.innerHTML = html;
      for (const old of Array.from(boxRef.current.querySelectorAll("script"))) {
        const s = document.createElement("script");
        for (const a of Array.from(old.attributes)) s.setAttribute(a.name, a.value);
        s.textContent = old.textContent;
        old.replaceWith(s);
      }
      return;
    }
    if (!unit || !AD_CLIENT) return;
    if (!document.querySelector(`script[src="${AD_SCRIPT}?client=${AD_CLIENT}"]`)) {
      const s = document.createElement("script");
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `${AD_SCRIPT}?client=${AD_CLIENT}`;
      document.head.appendChild(s);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // বিজ্ঞাপন না এলে ব্যবহারকারীর জন্য কোনো সমস্যা নেই।
    }
  }, [show, html, unit]);

  if (!show) return null;
  return (
    <div
      ref={boxRef}
      className="qm-ad"
      data-noprint
      data-ad-slot={slot}
      aria-label="বিজ্ঞাপন"
    >
      <span className="qm-ad-label" aria-hidden="true">
        বিজ্ঞাপন
      </span>
      {unit && AD_CLIENT ? (
        <ins
          className="adsbygoogle"
          data-ad-client={AD_CLIENT}
          data-ad-slot={unit}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : null}
    </div>
  );
}
