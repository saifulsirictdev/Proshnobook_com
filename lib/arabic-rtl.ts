/** Shared Arabic / RTL detection used by the editor, paper preview and
 * MathText so Arabic (madrasa) questions render right-to-left consistently.
 *
 * Direction is decided PER LINE, but only for text that contains Bengali
 * script. Arabic 2nd-paper section items mix Bengali instructions with
 * Arabic terms on the same line (e.g. "(ক) علم الصرف এর উদ্দেশ্য কী?"):
 * marking the whole block RTL scrambles those lines — the Bengali and
 * Arabic segments swap places, (ক) labels land at the wrong end and
 * marks like ৫×২=১০ read reversed. A line containing Bengali is
 * therefore LTR (inline Arabic runs keep their natural bidi order);
 * a line with Arabic and no Bengali is RTL.
 *
 * Arabic 1st-paper items contain no Bengali at all, so they never enter
 * the per-line path and keep the original whole-block RTL rendering
 * exactly as before (SAIFUL confirmed 1st paper is correct as-is). */

const ARABIC_RE = /[؀-ۿﭐ-﷿ﹰ-﻿]/;
const BENGALI_RE = /[ঀ-৿]/;

export function isArabicText(text: string): boolean {
  if (!text) return false;
  // Arabic, Arabic Supplement, Arabic Extended, Arabic Presentation-A/B.
  return ARABIC_RE.test(text);
}

export function hasBengaliText(text: string): boolean {
  if (!text) return false;
  return BENGALI_RE.test(text);
}

export type LineDirection = "ltr" | "rtl";

/** Direction for one line of question/answer text.
 * - Bengali present (alone or mixed with Arabic) -> "ltr", so labels,
 *   Bengali numerals and marks expressions read in logical order.
 * - Arabic only (passages, section headings like "(الف) القواعد",
 *   "الدرجات: ٣٠") -> "rtl".
 * - Anything else (digits, punctuation, Latin) -> "ltr". */
export function lineDirection(line: string): LineDirection {
  if (!line) return "ltr";
  if (BENGALI_RE.test(line)) return "ltr";
  if (ARABIC_RE.test(line)) return "rtl";
  return "ltr";
}

export type LineAlignment = "left" | "right";

/** Alignment for one line inside a mixed Bengali+Arabic block.
 * Arabic-only lines (section headings "(الف) القواعد", "الدرجات: ٣٠",
 * "قسم الصرف", passages) align right, like the Arabic 1st paper;
 * Bengali/mixed lines align left. Without this, single-line fragments
 * of a mixed item inherit the LTR block alignment and Arabic headings
 * sit at the left margin. */
export function lineAlignment(line: string): LineAlignment {
  return lineDirection(line) === "rtl" ? "right" : "left";
}

/** Split text into lines with their directions, preserving blank lines. */
export function directedLines(
  text: string,
): { text: string; dir: LineDirection; align: LineAlignment }[] {
  return (text ?? "").split("\n").map((line) => ({
    text: line,
    dir: lineDirection(line),
    align: lineAlignment(line),
  }));
}

/** True when per-line direction must be applied: the text mixes Bengali
 * script (Arabic 2nd paper). Pure-Arabic text (Arabic 1st paper) returns
 * false and keeps the legacy whole-block RTL rendering unchanged. */
export function needsPerLineDirection(text: string): boolean {
  return hasBengaliText(text) && isArabicText(text);
}
