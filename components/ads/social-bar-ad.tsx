"use client";

import { useEffect } from "react";
import { ADS_ENABLED, AD_SOCIAL_BAR_HTML } from "@/lib/ads-config";

// সাইটওয়াইড ফ্লোটিং Social bar (Adsterra ইত্যাদি) — শুধু ফ্রি ইউজারদের জন্য।
// পজিশন Adsterra ড্যাশবোর্ডে কন্ট্রোল করা হয়; নিচের sticky অ্যাড-বারের সাথে
// না মেশে রাখতে top/side সেট করার পরামর্শ দেওয়া হয়েছে।
const ROOT_ID = "qm-social-bar-root";

export default function SocialBarAd({
  showAds,
  socialBarEnabled = true,
}: {
  showAds: boolean;
  socialBarEnabled?: boolean;
}) {
  const show = ADS_ENABLED && showAds && socialBarEnabled;

  useEffect(() => {
    if (!show || !AD_SOCIAL_BAR_HTML) return;
    // ইতিমধ্যে ইনজেক্ট করা হয়ে থাকলে আবার করব না।
    const existing = document.getElementById(ROOT_ID);
    if (existing) return;

    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("data-noprint", "");
    root.innerHTML = AD_SOCIAL_BAR_HTML;

    // innerHTML-এ থাকা <script> চলে না — তাই নতুন ট্যাগ বানিয়ে চালাতে হয়।
    for (const old of Array.from(root.querySelectorAll("script"))) {
      const s = document.createElement("script");
      for (const a of Array.from(old.attributes)) s.setAttribute(a.name, a.value);
      s.textContent = old.textContent;
      old.replaceWith(s);
    }
    document.body.appendChild(root);

    return () => {
      root.remove();
    };
  }, [show]);

  return null;
}
