/** Geometry is derived from a viewport-sized slot, never the transformed slide's
 * intrinsic/flex height. The toolbar floats above it and cannot shrink the board. */
export function fitBoardScale(
  viewWidth: number,
  viewHeight: number,
  slideWidth: number,
  slideHeight: number,
  classMode: boolean,
) {
  if (
    ![viewWidth, viewHeight, slideWidth, slideHeight].every(Number.isFinite) ||
    viewWidth <= 0 ||
    slideWidth <= 0 ||
    slideHeight <= 0 ||
    (classMode && viewHeight <= 0)
  )
    return 0;
  return classMode
    ? Math.min(viewWidth / slideWidth, viewHeight / slideHeight)
    : Math.min(1, viewWidth / slideWidth);
}
type WebkitRoot = HTMLElement & {
  webkitRequestFullscreen?: () => void | Promise<void>;
};
type BoardDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void | Promise<void>;
};
export function boardFullscreenElement(doc: Document): Element | null {
  return (
    doc.fullscreenElement ||
    (doc as BoardDocument).webkitFullscreenElement ||
    null
  );
}
/** A modal <dialog> is NOT a valid Fullscreen API target. Request the root from
 * the teacher's click instead, keeping the modal in the document's top layer. */
export async function enterBoardFullscreen(doc: Document): Promise<boolean> {
  const root = doc.documentElement as WebkitRoot;
  try {
    if (root.requestFullscreen)
      await root.requestFullscreen({ navigationUI: "hide" });
    else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
    else return false;
    return boardFullscreenElement(doc) === root;
  } catch {
    return false;
  }
}
export async function exitBoardFullscreen(doc: Document) {
  if (boardFullscreenElement(doc) !== doc.documentElement) return;
  try {
    if (doc.exitFullscreen) await doc.exitFullscreen();
    else await (doc as BoardDocument).webkitExitFullscreen?.();
  } catch {
    /* Keep the always-available full-viewport exit working if the API rejects. */
  }
}
