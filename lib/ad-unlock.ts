// প্রতি প্রশ্নপত্রে ad দেখে unlock — sessionStorage-এ fingerprint দিয়ে রাখা হয়।
// নতুন প্রশ্ন নির্বাচন = নতুন fingerprint = আবার ad দেখতে হবে।

/** নির্বাচিত প্রশ্নের ID-গুলো থেকে স্থির fingerprint (ক্রম নির্বিশেষে একই)। */
export function paperFingerprint(ids: string[]): string {
  const sorted = [...ids].sort().join(",");
  let h = 5381;
  for (let i = 0; i < sorted.length; i++) {
    h = ((h << 5) + h + sorted.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

export function adUnlockKey(ids: string[]): string {
  return `qb:ad-unlock:${paperFingerprint(ids)}`;
}

/** এই প্রশ্নপত্রের জন্য ad দেখা হয়ে গেছে কিনা। */
export function hasAdUnlock(ids: string[]): boolean {
  try {
    return !!sessionStorage.getItem(adUnlockKey(ids));
  } catch {
    return false;
  }
}

/** ad দেখা সম্পন্ন হলে এই প্রশ্নপত্রের জন্য unlock রাখে। */
export function grantAdUnlock(ids: string[]): void {
  try {
    sessionStorage.setItem(adUnlockKey(ids), String(Date.now()));
  } catch {
    // sessionStorage ব্যবহার না করা গেলে unlock টিকে থাকবে না — gate আবার দেখাবে
  }
}
