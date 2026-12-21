// Display-only cleanup for ready-paper card titles. Stored titles come from
// uploaded file names, so they can carry ".pdf" and known typos. This never
// changes stored data; it only makes cards readable.
export function cleanReadyPaperTitle(title: string): string {
  return title
    .replace(/\.pdf(?=\s*(?:·|$))/i, "")
    .replace(/\bWnd\b/g, "2nd")
    .replace(/\s{2,}/g, " ")
    .trim();
}
