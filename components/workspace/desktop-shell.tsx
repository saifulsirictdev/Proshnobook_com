"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Database,
  FilePlus2,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useEffect, useState } from "react";
import ThemeToggle from "@/components/theme-toggle";
import AdSlot from "@/components/ads/ad-slot";

export function isDesktopWorkspace(path: string) {
  return (
    path === "/" ||
    path === "/question-builder" ||
    path.startsWith("/question-builder/") ||
    path === "/ready-papers" ||
    path.startsWith("/ready-papers/")
  );
}

const primary = [
  { href: "/", label: "হোমপেজ", icon: Home },
  { href: "/question-builder", label: "ডাটাবেজ থেকে প্রশ্ন", icon: Database },
  { href: "/ready-papers", label: "PDF থেকে প্রশ্ন", icon: FileText },
];
const secondary = [
  {
    href: "/question-builder/saved",
    label: "আমার ডাটাবেজ প্রশ্ন",
    icon: BookOpen,
  },
  { href: "/ready-papers/saved", label: "আমার PDF প্রশ্নপত্র", icon: Layers },
  { href: "/ready-papers/upload", label: "নিজের PDF আপলোড", icon: FilePlus2 },
];

/** Desktop chrome only. Children remain server-rendered and keep their own data/auth boundaries. */
export default function DesktopShell({
  children,
  showAds = false,
  adTopEnabled = true,
}: {
  children: React.ReactNode;
  showAds?: boolean;
  adTopEnabled?: boolean;
}) {
  const path = usePathname() ?? "";
  const [compact, setCompact] = useState(false);
  const [desktopView, setDesktopView] = useState(false);
  const workspace = isDesktopWorkspace(path);
  useEffect(() => {
    try { setDesktopView(sessionStorage.getItem("qm-desktop-view") === "1"); } catch {}
  }, []);
  useEffect(() => {
    if (!workspace || !desktopView) return;
    const originals = new Map<HTMLMetaElement, string | null>();
    let created: HTMLMetaElement | null = null;
    // Next can refresh head metadata after client-side navigation. Reapply
    // only this tab's explicit choice, without changing server metadata.
    // টাইপের সময় auto-zoom ঠেকাতে docx এডিটর data-prevent-focus-zoom ফ্ল্যাগ
    // বসায় — তখন shell-ও একই লক করা viewport লেখে (plain width=1280 লিখে
    // ফ্ল্যাগের সঙ্গে লড়াই করে না)। স্কেলটা ফ্ল্যাগের সঙ্গেই dataset-এ থাকে।
    function viewportContent() {
      if (document.documentElement.dataset.preventFocusZoom === "1") {
        const n = Number(document.documentElement.dataset.preventFocusZoomScale);
        const scale = Number.isFinite(n) && n > 0 ? n : 1;
        return `width=1280, maximum-scale=${scale}`;
      }
      return "width=1280";
    }
    function applyViewport() {
      let metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]'));
      if (!metas.length) {
        const meta = document.createElement("meta");
        meta.name = "viewport";
        created = meta;
        document.head.appendChild(meta);
        metas = [meta];
      }
      // Streaming navigation can briefly render more than one viewport tag.
      // Browsers may honor the last one, so update and restore every tag.
      const content = viewportContent();
      for (const meta of metas) {
        if (meta.content !== content) {
          const cur = meta.getAttribute("content");
          // আমাদের নিজের viewport মানগুলো "আসল" হিসেবে সংরক্ষণ করি না —
          // নইলে cleanup-এ width=1280-ই ফিরে যেত (mobile view-তে আটকে থাকত)।
          if (
            cur !== "width=1280" &&
            !(cur && cur.startsWith("width=1280, maximum-scale="))
          ) {
            originals.set(meta, cur);
          }
          // A real viewport activates media queries, not PDF scaling.
          meta.content = content;
        }
      }
    }
    applyViewport();
    const observer = new MutationObserver(applyViewport);
    observer.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] });
    return () => {
      observer.disconnect();
      for (const [meta, original] of originals) {
        if (original === null) meta.removeAttribute("content");
        else meta.content = original;
      }
      created?.remove();
    };
  }, [workspace, desktopView, path]);
  function toggleDesktopView() {
    const next = !desktopView;
    setDesktopView(next);
    try { sessionStorage.setItem("qm-desktop-view", next ? "1" : "0"); } catch {}
  }
  if (!workspace) return <>{children}</>;
  const section = path.startsWith("/question-builder")
    ? "ডাটাবেজ থেকে প্রশ্ন"
    : path.startsWith("/ready-papers")
      ? "PDF থেকে প্রশ্ন"
      : "হোমপেজ";
  function active(href: string) {
    if (href === "/") return path === "/";
    // A saved/upload destination must not also highlight its parent.
    const specific = secondary.find(
      (item) => path === item.href || path.startsWith(item.href + "/"),
    );
    return specific
      ? href === specific.href
      : path === href || path.startsWith(href + "/");
  }
  return (
    <div className={`ws-shell${compact ? " ws-shell-compact" : ""}`} data-desktop-view={desktopView ? "true" : undefined}>
      <button
        type="button"
        className="ws-view-switch"
        aria-pressed={desktopView}
        onClick={toggleDesktopView}
      >
        {desktopView ? "Mobile view-তে ফিরুন" : "Desktop view দেখুন"}
      </button>
      <a href="#workspace-content" className="ws-skip ws-chrome">
        মূল কনটেন্টে যান
      </a>
      <aside className="ws-sidebar ws-chrome" aria-label="প্রশ্নবুক নেভিগেশন">
        <Link href="/" className="ws-brand" aria-label="প্রশ্নবুক হোমপেজ">
          <span className="ws-brand-mark">প্র</span>
          <span className="ws-nav-copy">
            <strong>
              প্রশ্নবুক<span>.কম</span>
            </strong>
            <small>শিক্ষকের ডিজিটাল সহকারী</small>
          </span>
        </Link>
        <div className="ws-nav-group">
          <p className="ws-nav-copy">আপনার কর্মক্ষেত্র</p>
          <nav aria-label="প্রধান নেভিগেশন">
            {primary.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                title={label}
                aria-current={active(href) ? "page" : undefined}
              >
                <Icon size={19} aria-hidden="true" />
                <span className="ws-nav-copy">{label}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="ws-nav-group">
          <p className="ws-nav-copy">প্রশ্নপত্র ব্যবস্থাপনা</p>
          <nav aria-label="সংরক্ষিত প্রশ্নপত্র">
            {secondary.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                title={label}
                aria-current={active(href) ? "page" : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="ws-nav-copy">{label}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="ws-sidebar-bottom">
          <Link href="/question-paper-guide" title="ব্যবহারের নির্দেশিকা">
            <HelpCircle size={19} aria-hidden="true" />
            <span className="ws-nav-copy">ব্যবহারের নির্দেশিকা</span>
          </Link>
          <Link href="/model-test" title="লাইভ মডেল টেস্ট">
            <GraduationCap size={19} aria-hidden="true" />
            <span className="ws-nav-copy">লাইভ মডেল টেস্ট</span>
          </Link>
          <Link href="/dashboard" title="আমার অ্যাকাউন্ট">
            <LayoutDashboard size={19} aria-hidden="true" />
            <span className="ws-nav-copy">আমার অ্যাকাউন্ট</span>
          </Link>
          <p className="ws-nav-copy">যত্নে সাজান, আত্মবিশ্বাসে শেখান।</p>
        </div>
      </aside>
      <div className="ws-main">
        <header className="ws-topbar ws-chrome">
          <div className="ws-topbar-heading">
            <button
              type="button"
              className="ws-icon-button"
              aria-label={compact ? "নেভিগেশন বড় করুন" : "নেভিগেশন ছোট করুন"}
              aria-expanded={!compact}
              onClick={() => setCompact((v) => !v)}
            >
              {compact ? (
                <PanelLeftOpen size={19} />
              ) : (
                <PanelLeftClose size={19} />
              )}
            </button>
            <div>
              <span className="ws-breadcrumb">
                আপনার কর্মক্ষেত্র <span aria-hidden="true">/</span>{" "}
                <b>{section}</b>
              </span>
              <strong>
                {path === "/"
                  ? "স্বাগতম, আপনার পরের প্রশ্নপত্র শুরু হোক এখানেই"
                  : "আপনার প্রশ্নপত্র, আপনার মতো করে"}
              </strong>
            </div>
          </div>
          <div className="ws-topbar-actions">
            <ThemeToggle />
            <Link href="/question-paper-guide" className="ws-guide">
              <HelpCircle size={17} aria-hidden="true" /> সহায়িকা
            </Link>
            <Link
              href="/dashboard"
              className="ws-account"
              aria-label="আমার অ্যাকাউন্ট"
            >
              <LayoutDashboard size={18} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div id="workspace-content" className="ws-content" tabIndex={-1}>
          {workspace ? <AdSlot slot="content-top" showAds={showAds && adTopEnabled} /> : null}
          {children}
        </div>
        <footer className="ws-footer ws-chrome">
          <span>প্রশ্নবুক · শিক্ষকের সময়, শিক্ষার্থীর ভবিষ্যৎ</span>
          <Link href="/contact-us">সাহায্য প্রয়োজন?</Link>
        </footer>
      </div>
    </div>
  );
}
