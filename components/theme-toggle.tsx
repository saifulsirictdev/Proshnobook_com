"use client";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains("dark"));
    sync();
    // Multiple desktop/mobile controls always reflect the same document theme.
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    function storage(event: StorageEvent) {
      if (event.key !== "theme" && event.key !== null) return;
      const next = event.newValue === "dark" || (!event.newValue && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", next);
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function systemChange() {
      try { if (localStorage.getItem("theme")) return; } catch { return; }
      document.documentElement.classList.toggle("dark", media.matches);
    }
    media.addEventListener("change", systemChange);
    window.addEventListener("storage", storage);
    return () => { observer.disconnect(); window.removeEventListener("storage", storage); media.removeEventListener("change", systemChange); };
  }, []);
  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
  }
  return (
    <button type="button" onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "লাইট মোড" : "ডার্ক মোড"} aria-pressed={dark}
      className="qm-theme-toggle shrink-0 rounded-full border border-amber-200 bg-amber-50 p-2 text-amber-600 hover:bg-amber-100">
      {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  );
}
