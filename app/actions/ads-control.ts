"use server";

import { db } from "@/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";

// বিজ্ঞাপনগুলোর runtime on/off toggle — Setting টেবিলে JSON আকারে থাকে,
// তাই অ্যাডমিন প্যানেল থেকে on/off করলে রিডিপ্লোই ছাড়াই লাইভ আপডেট হয়
// (build-time NEXT_PUBLIC_ADS_ENABLED env এর বদলে runtime control)।
export type AdToggleKey = "contentTop" | "sticky" | "socialBar" | "adWatch";
export type AdToggles = Record<AdToggleKey, boolean>;

// Setting টেবিলে toggle state JSON আকারে থাকে এই key-এ।
const AD_TOGGLE_KEY = "ad_toggles";

// সব বিজ্ঞাপন default on — কোনো সেটিং না থাকলে আগের ব্যবহার (ADS_ENABLED + showAds) বজায় থাকে।
const defaultAdToggles: AdToggles = {
  contentTop: true,
  sticky: true,
  socialBar: true,
  adWatch: true,
};

async function ensureSettingTable() {
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Setting" (
      "key" TEXT PRIMARY KEY,
      "value" TEXT NOT NULL
    );
  `).catch(() => null);
}

function normalize(input: unknown): AdToggles {
  const o = (input ?? {}) as Partial<AdToggles>;
  return {
    contentTop: !!o.contentTop,
    sticky: !!o.sticky,
    socialBar: !!o.socialBar,
    adWatch: !!o.adWatch,
  };
}

// ১. toggle ফেচ করা (server component আর client component উভয়ই ডাকতে পারে)
export async function getAdToggles(): Promise<AdToggles> {
  try {
    await ensureSettingTable();
    const setting = await db.setting.findUnique({
      where: { key: AD_TOGGLE_KEY },
    }).catch(() => null);
    if (!setting || !setting.value) return defaultAdToggles;
    return normalize(JSON.parse(setting.value));
  } catch (err) {
    console.error("Error fetching ad toggles:", err);
    return defaultAdToggles;
  }
}

// ২. toggle সেভ করা (শুধু ADMIN)
export async function saveAdToggles(data: AdToggles) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return { success: false, error: "অননুমোদিত: আপনি অ্যাডমিন হিসেবে লগইন নেই।" };
    }

    const next = normalize(data);
    const jsonValue = JSON.stringify(next);

    await ensureSettingTable();
    try {
      await db.setting.upsert({
        where: { key: AD_TOGGLE_KEY },
        update: { value: jsonValue },
        create: { key: AD_TOGGLE_KEY, value: jsonValue },
      });
    } catch {
      await db.$executeRawUnsafe(
        `INSERT INTO "Setting" ("key", "value") VALUES ($1, $2)
         ON CONFLICT ("key") DO UPDATE SET "value" = $2;`,
        AD_TOGGLE_KEY,
        jsonValue,
      );
    }

    try {
      revalidatePath("/", "layout");
      revalidatePath("/admin/ads");
    } catch {}

    return { success: true };
  } catch (err: any) {
    console.error("Save ad toggles error:", err);
    return { success: false, error: err?.message || "ডাটাবেজে সেভ হতে ব্যর্থ হয়েছে।" };
  }
}
