"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  getAdToggles,
  saveAdToggles,
  type AdToggles,
} from "@/app/actions/ads-control";
import {
  Save,
  Megaphone,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  LayoutDashboard,
  PanelBottom,
  Users,
  MousePointerClick,
} from "lucide-react";

const initialToggles: AdToggles = {
  contentTop: true,
  sticky: true,
  socialBar: true,
  adWatch: true,
};

const adItems: {
  key: keyof AdToggles;
  title: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  {
    key: "contentTop",
    title: "উপরের বিজ্ঞাপন (content-top)",
    desc: "ডেস্কটপ workspace-এর উপরের native banner — ফ্রি ইউজারদের জন্য দেখাবে।",
    icon: LayoutDashboard,
  },
  {
    key: "sticky",
    title: "নিচের স্থায়ী বিজ্ঞাপন (sticky 320×50)",
    desc: "মোবাইলের নিচে স্থায়ী 320×50 banner — ফ্রি ইউজারদের জন্য দেখাবে।",
    icon: PanelBottom,
  },
  {
    key: "socialBar",
    title: "ফ্লোটিং Social bar",
    desc: "সাইটওয়াইড ফ্লোটিং social bar — ফ্রি ইউজারদের জন্য দেখাবে।",
    icon: Users,
  },
  {
    key: "adWatch",
    title: "ad দেখুন Popunder",
    desc: "প্রশ্নপত্র বিল্ডারে “ad দেখুন — ফ্রি” বাটন চাপলে খোলা popunder।",
    icon: MousePointerClick,
  },
];

export default function AdminAdsPage() {
  const [toggles, setToggles] = useState<AdToggles>(initialToggles);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    getAdToggles()
      .then((data) => {
        if (mounted) setToggles(data || initialToggles);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleChange = (key: keyof AdToggles, value: boolean) => {
    setToggles((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await saveAdToggles(toggles);
      if (res && res.success) {
        setMsg({
          type: "success",
          text: "সফলভাবে সেভ হয়েছে! বিজ্ঞাপনের on/off আপডেট লাইভ হয়েছে।",
        });
      } else {
        setMsg({ type: "error", text: res?.error || "সেভ ব্যর্থ হয়েছে।" });
      }
    } catch (err: any) {
      setMsg({ type: "error", text: err.message || "সার্ভার এরর হয়েছে।" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 font-sans">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <Megaphone className="text-blue-600" />
            বিজ্ঞাপন নিয়ন্ত্রণ (On / Off)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            প্রতিটি বিজ্ঞাপন আলাদাভাবে on/off করুন — রিডিপ্লোই ছাড়াই লাইভ আপডেট হবে
          </p>
        </div>
        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          <Eye size={15} /> সাইটে দেখুন
        </Link>
      </div>

      {msg && (
        <div
          className={`mb-6 flex items-center gap-2 rounded-2xl p-4 text-xs font-bold border ${
            msg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          {msg.type === "success" ? (
            <CheckCircle2 size={16} />
          ) : (
            <AlertCircle size={16} />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {adItems.map(({ key, title, desc, icon: Icon }) => (
          <div
            key={key}
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <Icon size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                <p className="text-xs text-slate-500 mt-0.5 max-w-xl">{desc}</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={toggles[key]}
                onChange={(e) => handleChange(key, e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-600">
                {toggles[key] ? "ON" : "OFF"}
              </span>
            </label>
          </div>
        ))}

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs text-amber-800">
          💡 বিজ্ঞাপন গুলো শুধুমাত্র ফ্রি ইউজাররা দেখেন। প্রিমিয়াম প্যাকেজ/ADMIN
          ইউজারদের জন্য সাথের showAds গেট আগেই বিজ্ঞাপন বন্ধ রাখে — এই
          toggle গুলো runtime-এ আরও নিয়ন্ত্রণ করে।
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 hover:bg-blue-700 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-500/25 transition disabled:opacity-60"
        >
          {saving ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Save size={18} />
          )}
          <span>{saving ? "সেভ হচ্ছে..." : "সেভ ও লাইভ আপডেট করুন"}</span>
        </button>
      </form>
    </div>
  );
}
