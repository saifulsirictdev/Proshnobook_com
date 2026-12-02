// বিজ্ঞাপন configuration — কোনো তৃতীয় পক্ষের কোড এখনো বসানো হয়নি।
// চালু করতে: Vercel env NEXT_PUBLIC_ADS_ENABLED=1 এবং (AdSense হলে)
// NEXT_PUBLIC_ADS_CLIENT=ca-pub-XXXXXXXX + নিচের AD_UNITS-এ slot id বসান।
// অন্য যেকোনো প্ল্যাটফর্ম (Adsterra ইত্যাদি) হলে তাদের HTML snippet
// AD_SNIPPET_HTML-এ দিন — slot id খালি থাকলে snippet ব্যবহার হবে।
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
export const AD_SNIPPET_HTML = "";
