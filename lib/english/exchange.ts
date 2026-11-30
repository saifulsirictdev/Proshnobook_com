import { createHash } from "node:crypto";
import { validateEnglishDraft, type EnglishDraft } from "./draft";
import { englishItemGroups } from "./item-bank";
import { validateEnglishReferenceShape } from "./generation";

/** Server-only: replace an atomic passage/task group, never sample dependent tasks separately. */
export function englishExchangeCandidates(draft: EnglishDraft, groupId: string, stock: EnglishDraft[], limit = 6) {
  const current = englishItemGroups(draft).find(group => group.key === groupId);
  if (!current) throw new Error("এই প্রশ্নসেটটি খসড়ায় নেই।");
  const ids = current.draft.output.tasks.map(task => task.id);
  const fingerprints = new Set([JSON.stringify(current.draft.output)]);
  const candidates: { id: string; title: string; preview: string; taskCount: number; draft: EnglishDraft }[] = [];
  for (const source of stock) {
    if (source.selection.grade !== draft.selection.grade || source.selection.paper !== draft.selection.paper || source.selection.modelStyle !== draft.selection.modelStyle) continue;
    for (const group of englishItemGroups(source)) {
      if (group.group !== current.group || !ids.every(id => group.draft.output.tasks.some(task => task.id === id))) continue;
      try {
        const taskSet = new Set(ids);
        const tasks = group.draft.output.tasks.filter(task => taskSet.has(task.id)).map(task => {
          if (draft.selection.includeAnswers) return task;
          const { answer, ...question } = task;
          return { ...question, subitems: task.subitems.map(({ answer, ...sub }) => sub) };
        });
        const part = validateEnglishDraft({ ...group.draft,
          selection: { ...group.draft.selection, includeAnswers: draft.selection.includeAnswers, itemIds: ids,
            writing: Object.fromEntries(Object.entries(group.draft.selection.writing).filter(([id]) => taskSet.has(id))) },
          output: { tasks, passages: group.draft.output.passages.filter(p => tasks.some(t => t.passageKey === p.key)) },
        });
        const fingerprint = JSON.stringify(part.output);
        if (fingerprints.has(fingerprint)) continue;
        // A second seen passage must not become a duplicate of another selected source.
        const otherPassages = draft.output.passages.filter(p => !current.draft.output.passages.some(old => old.key === p.key));
        if (part.output.passages.some(p => otherPassages.some(other => other.text.trim() === p.text.trim()))) continue;
        const next = replaceEnglishGroup(draft, current.draft, part, groupId);
        const id = createHash("sha256").update(JSON.stringify({ selection: part.selection, output: part.output })).digest("hex");
        fingerprints.add(fingerprint);
        candidates.push({ id, title: part.output.tasks.map(t => t.instruction.split("\n")[0]).join(" · ").slice(0, 180),
          preview: [part.output.passages[0]?.text, ...part.output.tasks.map(t => [t.instruction, ...t.subitems.map(s => s.text)].join("\n"))].filter(Boolean).join("\n\n").slice(0, 2500),
          taskCount: tasks.length, draft: next });
        if (candidates.length >= limit) return candidates;
      } catch { /* Incompatible source/task/answer shape is never offered. */ }
    }
  }
  return candidates;
}

function replaceEnglishGroup(draft: EnglishDraft, old: EnglishDraft, part: EnglishDraft, groupId: string) {
  const ids = new Set(old.output.tasks.map(t => t.id));
  const oldPassages = new Set(old.output.passages.map(p => p.key));
  const tasks = new Map(part.output.tasks.map(task => [task.id, task]));
  const settings = draft.builderSettings;
  const keep = (key: string) => key !== groupId && !key.startsWith(groupId + ":flow:");
  const next = validateEnglishDraft({ ...draft,
    selection: { ...draft.selection,
      sources: { ...Object.fromEntries(Object.entries(draft.selection.sources).filter(([key]) => !oldPassages.has(key))), ...part.selection.sources },
      writing: { ...Object.fromEntries(Object.entries(draft.selection.writing).filter(([key]) => !ids.has(key))), ...part.selection.writing },
    },
    output: { tasks: draft.output.tasks.map(task => tasks.get(task.id) ?? task),
      passages: [...draft.output.passages.filter(p => !oldPassages.has(p.key)), ...part.output.passages] },
    ...(settings ? { builderSettings: { ...settings,
      edits: Object.fromEntries(Object.entries(settings.edits).filter(([key]) => keep(key))),
      attachments: Object.fromEntries(Object.entries(settings.attachments).filter(([key]) => keep(key))),
      excludedIds: settings.excludedIds.filter(keep),
    } } : {}),
  });
  validateEnglishReferenceShape(next.selection, next.output);
  return next;
}
