import { getCurrentUserId, hasPremium } from "@/lib/premium";

// ফ্রি ইউজার (অ্যাকাউন্ট ছাড়া বা প্যাকেজ ছাড়া) বিজ্ঞাপন দেখবেন;
// APPROVED ও মেয়াদ চলা প্যাকেজের ইউজার কোনো বিজ্ঞাপন দেখবেন না।
export async function getShowAds(): Promise<boolean> {
  const userId = await getCurrentUserId();
  if (!userId) return true;
  return !(await hasPremium(userId));
}
