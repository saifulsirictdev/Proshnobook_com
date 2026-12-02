// বিজ্ঞাপন configuration — কোনো তৃতীয় পক্ষের কোড সোর্সে হার্ডকোড করা হয়নি;
// সব পাবলিশার কোড Vercel env ভেরিয়েবল হিসেবে যায় যাতে সোর্স পরিবর্তন ছাড়াই
// অ্যাড নেটওয়ার্ক বদল/রোটেশন করা যায়।
// চালু করতে: Vercel env NEXT_PUBLIC_ADS_ENABLED=1 এবং (AdSense হলে)
// NEXT_PUBLIC_ADS_CLIENT=ca-pub-XXXXXXXX + নিচের AD_UNITS-এ slot id বসান।
// অন্য যেকোনো প্ল্যাটফর্ম (Adsterra ইত্যাদি) হলে তাদের HTML snippet
// স্লট-অনুযায়ী env-এ দিন (নিচে দেখুন)। slot id খালি থাকলে snippet ব্যবহার হবে।
export type AdSlotName = "content-top" | "home-mid" | "sticky";

export const ADS_ENABLED = process.env.NEXT_PUBLIC_ADS_ENABLED === "1";
export const AD_SCRIPT =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";
export const AD_CLIENT = process.env.NEXT_PUBLIC_ADS_CLIENT ?? "";
export const AD_UNITS: Record<AdSlotName, string> = {
  "content-top": "",
  "home-mid": "",
  sticky: "",
};

// গ্লোবাল স্নিপেট (পুরনো single-slot সেটআপের জন্য fallback)।
export const AD_SNIPPET_HTML = process.env.NEXT_PUBLIC_AD_SNIPPET_HTML ?? "";

// প্রতি-স্লট Adsterra/অন্য প্ল্যাটফর্ম HTML snippet (env-চালিত)।
// content-top/home-mid ভিন্ন পেজে থাকে বলে native banner-এর container id
// ডুপ্লিকেট হওয়ার ঝুঁকি নেই।
export const AD_SNIPPETS: Record<AdSlotName, string> = {
  "content-top": process.env.NEXT_PUBLIC_AD_SNIPPET_CONTENT_TOP ?? "",
  "home-mid": process.env.NEXT_PUBLIC_AD_SNIPPET_HOME_MID ?? "",
  sticky: process.env.NEXT_PUBLIC_AD_SNIPPET_STICKY ?? "",
};

// সাইটওয়াইড ফ্লোটিং Social bar (ফ্রি ইউজারদের জন্য) — Adsterra ড্যাশবোর্ডে
// পজিশন (top/side) সেট করতে হবে যাতে নিচের sticky বারের সাথে না মেশে।
export const AD_SOCIAL_BAR_HTML = process.env.NEXT_PUBLIC_AD_SOCIAL_BAR_HTML ?? "";

// Popunder (Adsterra ইত্যাদি) — শুধুমাত্র “ad দেখুন” বাটন চাপলে খুলবে,
// সাইটের অন্য কোথাও স্বয়ংক্রিয়ভাবে নয়।
// NEXT_PUBLIC_AD_POPUNDER_URL (সরাসরি লিংক) অথবা
// NEXT_PUBLIC_AD_POPUNDER_SRC (script URL) — যেকোনো একটা দিলেই চলবে।
export const AD_POPUNDER_SRC = process.env.NEXT_PUBLIC_AD_POPUNDER_SRC ?? "";
export const AD_POPUNDER_URL = process.env.NEXT_PUBLIC_AD_POPUNDER_URL ?? "";

// ad দেখার অপেক্ষার সময় (সেকেন্ড) — ৩–৩০ এর মধ্যে সীমাবদ্ধ
const watchSeconds = Number(process.env.NEXT_PUBLIC_AD_WATCH_SECONDS);
export const AD_WATCH_SECONDS = Number.isFinite(watchSeconds)
  ? Math.min(30, Math.max(3, Math.round(watchSeconds)))
  : 10;

export type PopunderResult = "opened" | "blocked" | "unavailable";

/** Popunder খোলে। শুধুমাত্র client-side থেকে ডাকুন। */
export function openPopunder(): PopunderResult {
  if (typeof window === "undefined" || !ADS_ENABLED) return "unavailable";
  if (AD_POPUNDER_URL) {
    const w = window.open(AD_POPUNDER_URL, "_blank", "noopener,noreferrer");
    return w ? "opened" : "blocked";
  }
  if (AD_POPUNDER_SRC) {
    const s = document.createElement("script");
    s.src = AD_POPUNDER_SRC;
    s.async = true;
    s.setAttribute("data-cfasync", "false");
    document.head.appendChild(s);
    return "opened";
  }
  return "unavailable";
}

// ad-watch ফ্লোর জন্য: popunder খোলার পর ad লোড হওয়া নিশ্চিত করুন, তার পর কেন
// countdown শুরু করুন। মূল সমস্যা: আগের ফ্লোতে ১০ সেকেন্ডের countdown ad লোড হওয়ার
// আগেই শুরু হয়ে যেত, তাই ad আসার আগেই unlock দেওয়া হত। এখন ad টা আসার পরই
// কেন ১০ সেকেন্ড দেখা হবে; ad লোড না হলে unlock দেওয়া হবে না।
export const AD_POPUNDER_OPEN_TIMEOUT_MS = 5000;
export const AD_LOAD_GRACE_MS = 6000;

export type PopunderOpen =
  | { ok: true; win: Window | null; via: "url" | "script" }
  | { ok: false; reason: "blocked" | "unavailable" | "timeout" };

/**
 * Popunder খুলে window handle তির্যক্ত করে দেয়।
 * - URL মোডে window.open-এর ফল সরাসরি তির্যক্ত হয়।
 * - script মোডে (Adsterra) window.open-কে আটকে script দিয়ে খোলা টেবিলটি
 *   তির্যক্ত করা হয়, তার পর load event-এর জন্য অপেক্ষা করে ad-watch।
 * timeout-এর পর যদি window খুলে না তবে { ok:false, reason:"timeout" } দেয়।
 */
export function openPopunderWithHandle(
  timeoutMs: number = AD_POPUNDER_OPEN_TIMEOUT_MS,
): Promise<PopunderOpen> {
  return new Promise(resolve => {
    if (typeof window === "undefined" || !ADS_ENABLED) {
      resolve({ ok: false, reason: "unavailable" });
      return;
    }

    if (AD_POPUNDER_URL) {
      const w = window.open(AD_POPUNDER_URL, "_blank", "noopener,noreferrer");
      if (w) resolve({ ok: true, win: w, via: "url" });
      else resolve({ ok: false, reason: "blocked" });
      return;
    }

    if (AD_POPUNDER_SRC) {
      const origOpen = window.open.bind(window);
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (res: PopunderOpen) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try {
          window.open = origOpen;
        } catch {
          // restore ব্যর্থ হলেও resolve করো
        }
        resolve(res);
      };

      timer = setTimeout(() => finish({ ok: false, reason: "timeout" }), timeoutMs);

      // Script দিয়ে খোলা টেবিলটি আটকে তুলো।
      window.open = function (
        ...args: Parameters<typeof origOpen>
      ): ReturnType<typeof origOpen> {
        const w = origOpen(...args);
        if (w) finish({ ok: true, win: w, via: "script" });
        return w;
      } as typeof window.open;

      const s = document.createElement("script");
      s.src = AD_POPUNDER_SRC;
      s.async = true;
      s.setAttribute("data-cfasync", "false");
      document.head.appendChild(s);
      return;
    }

    resolve({ ok: false, reason: "unavailable" });
  });
}
