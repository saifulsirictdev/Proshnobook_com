import localFont from "next/font/local";

// Self-hosted Arabic (Noto Naskh Arabic) font for madrasa/Arabic question
// rendering in the editor and paper preview. Follows the repo's self-hosted
// font pattern: CSS variable + unicode-range so only Arabic codepoints use it
// and Latin/Bangla fall through to their own fonts.
export const arabicFont = localFont({
  src: [
    { path: "../public/fonts/NotoNaskhArabic-400.woff2", weight: "400" },
    { path: "../public/fonts/NotoNaskhArabic-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  variable: "--qm-arabic",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0600-06FF, U+0750-077F, U+0870-089F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF",
    },
  ],
});
