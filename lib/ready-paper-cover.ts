import "server-only";
import { join } from "node:path";
import { createReadyCoverCache } from "./ready-cover-cache";
import { fetchBoundedBlob } from "./pdf-vault";

const cachedCover = createReadyCoverCache();
type NodeCanvasTarget = {
  canvas: { toBuffer(type: "image/jpeg", quality: number): Uint8Array };
  context: CanvasRenderingContext2D;
};
type NodeCanvasFactory = {
  create(width: number, height: number): NodeCanvasTarget;
  destroy(target: NodeCanvasTarget): void;
};

/** Only a small first-page JPEG leaves the server, never a PDF/source URL.
 * PDF.js's NodeCanvasFactory uses its existing optional @napi-rs/canvas dependency.
 */
export async function renderReadyCover(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.byteLength > 10_000_000 || Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-")
    throw Error("Invalid PDF");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const assets = join(process.cwd(), "node_modules/pdfjs-dist");
  const task = pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    isEvalSupported: false,
    enableXfa: false,
    useSystemFonts: false,
    useWorkerFetch: false,
    disableFontFace: true,
    maxImageSize: 16_000_000,
    standardFontDataUrl: join(assets, "standard_fonts/"),
    cMapUrl: join(assets, "cmaps/"),
    cMapPacked: true,
  });
  // Includes document parsing and rendering; destroying the task rejects work.
  const timeout = setTimeout(() => { void task.destroy().catch(() => {}); }, 20_000);
  let canvas: NodeCanvasTarget | undefined;
  let factory: NodeCanvasFactory | undefined;
  try {
    const doc = await task.promise;
    // PDF.js declares canvasFactory as Object; the Node implementation has this API.
    factory = doc.canvasFactory as NodeCanvasFactory;
    if (doc.numPages < 1 || doc.numPages > 100) throw Error("Invalid page count");
    const page = await doc.getPage(1);
    const original = page.getViewport({ scale: 1 });
    if (!Number.isFinite(original.width) || !Number.isFinite(original.height) || original.width <= 0 || original.height <= 0)
      throw Error("Invalid page dimensions");
    const viewport = page.getViewport({ scale: Math.min(480 / original.width, 680 / original.height, 2) });
    canvas = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: canvas.context, viewport, background: "white", annotationMode: 0 }).promise;
    // NodeCanvasFactory returns a native canvas, which supports JPEG encoding.
    const output: Uint8Array = canvas.canvas.toBuffer("image/jpeg", 82);
    if (output.byteLength > 1_000_000) throw Error("Cover too large");
    return output;
  } finally {
    clearTimeout(timeout);
    try {
      if (canvas && factory) factory.destroy(canvas);
    } finally {
      await task.destroy();
    }
  }
}

export function readyPaperCover(url: string, version: string) {
  return cachedCover(`${url}\n${version}`, async () => {
    const bytes = await fetchBoundedBlob(url, 10_000_000);
    return renderReadyCover(bytes);
  });
}
