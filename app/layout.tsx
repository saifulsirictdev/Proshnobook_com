import { websiteIdentity } from "@/lib/site-identity";
import { jsonLd } from "@/lib/seo";
import { PUBLIC_SITE_ORIGIN } from "@/lib/brand";
import "./globals.css";
import "@/components/arabic-font.css";
import "@/components/ui-typography.css";
import "@/components/design-system.css";
import "@/components/compact-workspace.css";
import "@/components/desktop-polish.css";
import "@/components/desktop-features.css";
import "@/components/home/mobile-home.css";
import "@/components/ready-papers/studio-responsive.css";
import "@/components/desktop-reference.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { MessageCircle } from "lucide-react";
import { auth, signOut } from "@/auth";
import { publicNotice } from "@/lib/public-shell-data";
import { getSite } from "@/lib/site";
import { uiBangla, uiLatin } from "@/lib/ui-fonts";
import { arabicFont } from "@/lib/arabic-fonts";
import { qkHead, qkBody } from "@/lib/qk-fonts";
import PathGate from "@/components/proshnoday/shell/path-gate";
import SiteHeader from "@/components/site-header";
import SiteFooter from "@/components/site-footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import InstallPrompt from "@/components/InstallPrompt";
import { SessionProvider } from "next-auth/react";
import DesktopShell from "@/components/workspace/desktop-shell";
import StickyAd from "@/components/ads/sticky-ad";
import SocialBarAd from "@/components/ads/social-bar-ad";
import { getShowAds } from "@/lib/ads";
import { getAdToggles } from "@/app/actions/ads-control";
import "@/components/workspace/desktop-workspace.css";

// Search metadata uses the canonical public domain, not deployment or OAuth URLs.
// Keep native pinch zoom available; never force a desktop-width viewport.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  userScalable: true,
};

const SITE_URL = PUBLIC_SITE_ORIGIN;

// 🎯 ১. আদর্শলিপিতে শুধুমাত্র বাংলা ইউনিকোড রেঞ্জ (প্রশ্নপত্র ছাপার জন্য)
const bn = localFont({
  src: "./fonts/AdorshoLipi.ttf",
  variable: "--font-bn",
  display: "swap",
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0980-09FF, U+200C-200D",
    },
  ],
});

// 🎯 ২. ইংরেজি ও গণিতের ফন্টের জন্য Tinos (Times New Roman)
const en = localFont({
  src: [
    {
      path: "../public/fonts/Tinos-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    { path: "../public/fonts/Tinos-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-en",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${site.siteName} | ${site.tagline}`,
      template: `%s | ${site.siteName}`,
    },
    description: site.metaDescription,
    alternates: { types: { "application/rss+xml": "/feed.xml" } },
  };
}

const themeScript =
  "try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}";

async function logout() {
  "use server";
  await signOut({ redirectTo: "/" });
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [n, u, site, showAds, adToggles] = await Promise.all([
    publicNotice(),
    auth().then((s) => s?.user),
    getSite(),
    getShowAds(),
    getAdToggles(),
  ]);
  const wa = site.social.find((s) => s.name === "WhatsApp")?.url;

  return (
    <html
      lang="bn"
      className={`${bn.variable} ${en.variable} ${qkHead.variable} ${qkBody.variable} ${uiBangla.variable} ${uiLatin.variable} ${arabicFont.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="icon"
          href="/proshnobook-p-favicon.png"
          sizes="32x32"
          type="image/png"
        />
        {/* Stable, crawlable square icon for search engines and high-DPI clients. */}
        <link
          rel="icon"
          href="/proshnobook-p-192.png"
          sizes="192x192"
          type="image/png"
        />
        <link
          rel="apple-touch-icon"
          href="/proshnobook-p-apple.png"
          sizes="180x180"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />

        {/* 🎯 গুগল ব্র্যান্ড স্কিমা */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd(websiteIdentity()),
          }}
        />

        {/* 🎯 KaTeX গাণিতিক ফর্মুলার অফিসিয়াল স্টাইলশিট */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css"
          crossOrigin="anonymous"
        />
      </head>

      <body
        className="qm-app pb-16 md:pb-0"
        style={{
          fontFamily:
            'var(--font-en), "Times New Roman", var(--font-bn), serif',
        }}
      >
        <SessionProvider>
          {/* Homepage shares the site header; dashboard keeps its own workspace header. */}
          <PathGate showOnHome>
            <SiteHeader
              user={u ? { name: u.name, role: u.role } : null}
              logout={logout}
              notice={n?.text ?? `স্বাগতম ${site.siteName}-এ`}
            />
          </PathGate>

          <main><DesktopShell showAds={showAds} adTopEnabled={adToggles.contentTop}>{children}</DesktopShell></main>

          <PathGate>
            <SiteFooter />
          </PathGate>

          {/* মোবাইলের নিচের স্মার্ট অ্যাপ বার */}
          <MobileBottomNav user={u ? { name: u.name, role: u.role } : null} />

          {/* ফ্রি ইউজারের জন্য নিচে স্থায়ী বিজ্ঞাপন; প্রিমিয়ামে লুকানো */}
          <StickyAd showAds={showAds} stickyEnabled={adToggles.sticky} />

          {/* ফ্রি ইউজারের জন্য সাইটওয়াইড ফ্লোটিং Social bar (Adsterra ইত্যাদি) */}
          <SocialBarAd showAds={showAds} socialBarEnabled={adToggles.socialBar} />

          {wa && (
            <PathGate>
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="qm-whatsapp-float fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg md:bottom-6 hover:scale-105 transition-transform"
              >
                <MessageCircle size={26} />
              </a>
            </PathGate>
          )}

          <InstallPrompt />
          <Analytics />
        </SessionProvider>
      </body>
    </html>
  );
}

// ===== ফাইল শেষ =====
