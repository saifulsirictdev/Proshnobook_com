// Screen presentation only. Never use this to size PDF pages or stored paper settings.
// Desktop reference screenshots show a reduced A4 overview; mobile keeps the
// existing fit-to-width behaviour. Explicit viewer +/- remains multiplicative.
function screenPreviewScale(availablePx, paperWidthMm, viewportPx) {
  const cap = viewportPx >= 1024 ? 0.75 : 1;
  if (!Number.isFinite(availablePx) || !Number.isFinite(paperWidthMm) || paperWidthMm <= 0) return cap;
  return Math.min(cap, Math.max(0.1, availablePx / ((paperWidthMm * 96) / 25.4)));
}
module.exports = { screenPreviewScale };
