/** Wait for the committed, off-screen print tree, never the screen review raster. */
export async function waitForReadyPrint(
  root: HTMLElement | null,
  expectedSheets?: number,
  timeoutMs = 30000,
): Promise<void> {
  if (!root) throw Error("প্রিন্টের পৃষ্ঠাগুলো পাওয়া যায়নি। আবার চেষ্টা করুন।");
  const sheets = root.querySelectorAll(".rp-print-sheet");
  if (!sheets.length || (expectedSheets !== undefined && sheets.length !== expectedSheets))
    throw Error("নির্বাচিত সব পৃষ্ঠা প্রস্তুত হয়নি। আবার চেষ্টা করুন।");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(root.querySelectorAll("img"), (img) => img.decode()));
        // React has committed; allow image layout and the final A4 geometry to settle.
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error("প্রিন্ট প্রস্তুত হতে বেশি সময় লাগছে। আবার চেষ্টা করুন।")), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
