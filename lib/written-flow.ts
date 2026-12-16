import type { PaperItem } from "./paper-builder";
import { isArabicSectionPaperItem } from "./madrasa-arabic-model";

/** Render-only fragments. Question IDs, order, answers, marks and saved content
 * remain intact. Never split MCQ choices, figures, or an individual CQ subpart. */
export type WrittenFlow = {
  questionIndex: number;
  partIndex: number;
  first: boolean;
  last: boolean;
  /** Arabic section items: this fragment's own lines of the section text. */
  fragmentText?: string;
};

/**
 * Split a whole Arabic section set into line fragments so it can flow
 * across 2 columns / pages like the printed paper. Consecutive markdown
 * table lines stay together so matching tables and word boxes never break.
 */
export function arabicSectionFragments(text: string): string[] {
  const fragments: string[] = [];
  let table: string[] = [];
  const flushTable = () => {
    if (table.length) fragments.push(table.join("\n"));
    table = [];
  };
  for (const line of text.split("\n")) {
    if (/^\s*\|/.test(line)) {
      table.push(line);
      continue;
    }
    flushTable();
    if (line.trim()) fragments.push(line);
  }
  flushTable();
  return fragments.length ? fragments : [text];
}

export function writtenFlowBlocks<T extends { q: PaperItem }>(
  items: T[],
  type: string,
  enabled: boolean,
  startNumber = 0,
): (T & { writtenFlow?: WrittenFlow })[] {
  if (!enabled) return items;
  return items.flatMap((item, questionIndex) => {
    const index = questionIndex + startNumber;
    if (isArabicSectionPaperItem(item.q)) {
      const fragments = arabicSectionFragments(item.q.text || "");
      if (fragments.length < 2)
        return [
          {
            ...item,
            writtenFlow: {
              questionIndex: index,
              partIndex: -1,
              first: true,
              last: true,
            },
          },
        ];
      return fragments.map((fragmentText, partIndex) => ({
        ...item,
        writtenFlow: {
          questionIndex: index,
          partIndex,
          first: partIndex === 0,
          last: partIndex === fragments.length - 1,
          fragmentText,
        },
      }));
    }
    if (type !== "CQ") return [item];
    const parts = Object.entries(item.q.subQuestions ?? {}).filter(([, text]) => text?.trim());
    if (item.q.englishGroup || parts.length < 2) return [{...item, writtenFlow: {
      questionIndex: index, partIndex: -1, first: true, last: true,
    }}];
    // Keep the stimulus/diagram with the first subpart so neither a bare number
    // nor a section heading is stranded at the foot of a column.
    return parts.map((_, partIndex) => ({
      ...item,
      writtenFlow: {
        questionIndex: index,
        partIndex,
        first: partIndex === 0,
        last: partIndex === parts.length - 1,
      },
    }));
  });
}
