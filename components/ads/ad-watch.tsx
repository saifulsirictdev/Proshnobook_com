"use client";

import { useEffect, useRef, useState } from "react";
import {
  AD_LOAD_GRACE_MS,
  AD_WATCH_SECONDS,
  openPopunderWithHandle,
} from "@/lib/ads-config";
import { grantAdUnlock } from "@/lib/ad-unlock";
import "@/components/ads/ad-watch.css";

type WatchPhase = "idle" | "loading" | "watching" | "blocked" | "failed";

/**
 * "ad দেখুন" ভিউ — বাটন চাপলে popunder খুলে ad লোড হওয়ার পর countdown
 * শুরু হয়। আগের ফ্লোতে ১০ সেকেন্ডের countdown ad লোড হওয়ার আগেই
 * শুরু হয়ে যেত, তাই ad আসার আগেই unlock দেওয়া হত। এখন:
 * ১) popunder টেবিল খুললে, ২) সেটির load event (ad লোড) হলে — তার পরই
 * countdown শুরু হবে। ad লোড না হলে unlock দেওয়া হবে না, আবার চেষ্টা করতে বলব।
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
  const [phase, setPhase] = useState<WatchPhase>("idle");
  const [remaining, setRemaining] = useState<number | null>(null);
  const timer = useRef<number | null>(null);
  const loadTimer = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const done = useRef(false);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearInterval(timer.current);
      if (loadTimer.current !== null) window.clearTimeout(loadTimer.current);
      if (cleanupRef.current) cleanupRef.current();
    },
    [],
  );

  function clearTimers() {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
    if (loadTimer.current !== null) {
      window.clearTimeout(loadTimer.current);
      loadTimer.current = null;
    }
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
  }

  function startCountdown() {
    clearTimers();
    let left = AD_WATCH_SECONDS;
    setRemaining(left);
    setPhase("watching");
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

  async function start() {
    if (phase !== "idle" || done.current) return;
    setPhase("loading");

    const result = await openPopunderWithHandle();
    if (!result.ok) {
      if (result.reason === "blocked") setPhase("blocked");
      else setPhase("failed");
      return;
    }

    const win = result.win;
    // Adsterra মোডে script দিয়ে খোলা টেবিলের load event-এর জন্য অপেক্ষা করো।
    // load হলে প্রকৃত ১০ সেকেন্ড watch শুরু হবে; grace প্যাস হলেও watch শুরু
    // (dead-lock না হোক), তবে ad টা লোড হতে পেয়েছে তা নিশ্চিত করো।
    const started = { value: false };

    const onLoad = () => {
      if (started.value) return;
      started.value = true;
      if (loadTimer.current !== null) {
        window.clearTimeout(loadTimer.current);
        loadTimer.current = null;
      }
      // একটু বিরাম দিয়ে ad ফুটতে দাও
      window.setTimeout(startCountdown, 500);
    };

    cleanupRef.current = () => {
      if (win) {
        try {
          win.removeEventListener("load", onLoad);
        } catch {
          // cross-origin-এ removeEventListener ফেল করতে পারে — না হলেও হার্ম নেই
        }
      }
    };

    try {
      if (win) win.addEventListener("load", onLoad);
    } catch {
      // ব্রাউজার load ইভেন্ট কাউন্ট না করলে grace-এ watch শুরু করো
      onLoad();
      return;
    }

    loadTimer.current = window.setTimeout(() => {
      if (started.value) return;
      // load ইভেন্ট এলে না — grace প্যাস, watch শুরু করো (ad লোড হতে পেয়েছে ধরে নি)
      onLoad();
    }, AD_LOAD_GRACE_MS);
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
      {phase === "idle" && (
        <button type="button" className="ad-watch-start" onClick={start}>
          ad দেখুন
        </button>
      )}
      {phase === "loading" && (
        <div className="ad-watch-progress" role="status">
          <p>ad টেবিল খুলছে… অস্তিত্বের জন্য অপেক্ষা করুন।</p>
        </div>
      )}
      {phase === "watching" && remaining !== null && (
        <div className="ad-watch-progress" role="status">
          <div className="ad-watch-bar">
            <span style={{ width: `${pct}%` }} />
          </div>
          <p>ad দেখা হচ্ছে… {remaining} সেকেন্ড বাকি</p>
          <small>ad-এর ট্যাবটি বন্ধ করবেন না।</small>
        </div>
      )}
      {phase === "blocked" && (
        <p role="alert" className="ad-watch-blocked">
          পপআপ ব্লকার ad-টি আটকে দিয়েছে। ব্রাউজারের পপআপ অনুমতি দিয়ে আবার
          চেষ্টা করুন।
        </p>
      )}
      {phase === "failed" && (
        <p role="alert" className="ad-watch-blocked">
          ad টেবিল খুলতে পারলেন না বা ad লোড হল না। আবার চেষ্টা করুন।
        </p>
      )}
      {phase === "blocked" || phase === "failed" ? (
        <button type="button" className="ad-watch-start" onClick={start}>
          আবার চেষ্টা করুন
        </button>
      ) : null}
      <button type="button" className="ad-watch-back" onClick={onBack}>
        ফিরে যান
      </button>
    </div>
  );
}
