"use client";
import { useEffect, useRef, useState } from "react";
import { AD_WATCH_SECONDS, openPopunder } from "@/lib/ads-config";
import { grantAdUnlock } from "@/lib/ad-unlock";
import "@/components/ads/ad-watch.css";

/**
 * “ad দেখুন” ভিউ — বাটন চাপলে popunder খুলে countdown শুরু হয়।
 * সময় শেষ হলে এই প্রশ্নপত্রের জন্য unlock দিয়ে onUnlocked ডাকে
 * (parent তখন সেটআপ পেজ দেখায়, কোনো টাকা কাটে না)।
 */
export default function AdWatch({
  ids,
  onUnlocked,
  onBack,
}: {
  ids: string[];
  onUnlocked: () => void;
  onBack: () => void;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  const timer = useRef<number | null>(null);
  const done = useRef(false);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearInterval(timer.current);
    },
    [],
  );

  function start() {
    if (remaining !== null || done.current) return;
    const result = openPopunder();
    if (result === "blocked") {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    let left = AD_WATCH_SECONDS;
    setRemaining(left);
    timer.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (timer.current !== null) window.clearInterval(timer.current);
        timer.current = null;
        done.current = true;
        grantAdUnlock(ids);
        onUnlocked();
      } else {
        setRemaining(left);
      }
    }, 1000);
  }

  const pct =
    remaining === null
      ? 0
      : Math.round(((AD_WATCH_SECONDS - remaining) / AD_WATCH_SECONDS) * 100);

  return (
    <div className="ad-watch">
      <h2>ad দেখে ফ্রি সেটআপ করুন</h2>
      <p>
        “ad দেখুন” চাপলে ad নতুন ট্যাবে খুলবে। ad দেখা শেষ হলে এই প্রশ্নপত্রের
        জন্য সেটআপ পেজে নিয়ে যাওয়া হবে — কোনো টাকা কাটা হবে না।
      </p>
      {remaining === null ? (
        <button type="button" className="ad-watch-start" onClick={start}>
          ad দেখুন
        </button>
      ) : (
        <div className="ad-watch-progress" role="status">
          <div className="ad-watch-bar">
            <span style={{ width: `${pct}%` }} />
          </div>
          <p>ad দেখা হচ্ছে… {remaining} সেকেন্ড বাকি</p>
          <small>ad-এর ট্যাবটি বন্ধ করবেন না।</small>
        </div>
      )}
      {blocked && (
        <p role="alert" className="ad-watch-blocked">
          পপআপ ব্লকার ad-টি আটকে দিয়েছে। ব্রাউজারের পপআপ অনুমতি দিয়ে আবার
          চেষ্টা করুন।
        </p>
      )}
      <button type="button" className="ad-watch-back" onClick={onBack}>
        ফিরে যান
      </button>
    </div>
  );
}
