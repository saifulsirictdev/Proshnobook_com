/** Shared Arabic / RTL detection used by the editor, paper preview and
 * MathText so Arabic (madrasa) questions render right-to-left consistently. */
export function isArabicText(text: string): boolean {
  if (!text) return false;
  // Arabic, Arabic Supplement, Arabic Extended, Arabic Presentation-A/B.
  return /[؀-ۿﭐ-﷿ﹰ-﻿]/.test(text);
}
