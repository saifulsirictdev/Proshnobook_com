"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isDesktopWorkspace } from "@/components/workspace/desktop-shell";
import AdSlot from "@/components/ads/ad-slot";

// নিচে স্থায়ী বিজ্ঞাপন — শুধু ফ্রি ইউজার ও কর্মক্ষেত্রের পাতায়।
// body-তে ক্লাস যোগ করে bottom nav ও desktop-view বাটন উপরে সরিয়ে দেয়।
export default function StickyAd({
  showAds,
  stickyEnabled = true,
}: {
  showAds: boolean;
  stickyEnabled?: boolean;
}) {
  const path = usePathname() ?? "";
  const show = showAds && stickyEnabled && isDesktopWorkspace(path);

  useEffect(() => {
    document.body.classList.toggle("qm-sticky-ad", show);
    return () => document.body.classList.remove("qm-sticky-ad");
  }, [show]);

  if (!show) return null;
  return (
    <div className="qm-ad-sticky-bar" data-noprint>
      <AdSlot slot="sticky" showAds={showAds} />
    </div>
  );
}
