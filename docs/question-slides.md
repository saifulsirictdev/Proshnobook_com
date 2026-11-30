# Database question downloads and slide studio

The database paper builder opens a three-choice Download dialog: **DOCX**, **স্লাইড (PPTX)**, **PDF**. PDF delegates to the existing guarded print function; booklet print is unchanged. Every Office download rechecks the same server-side question/purchased-paper authorization; opening the slide studio also checks it. No new billing or ledger writes were added.

## Editing and fidelity

- DOCX uses the final rendered paper, including teacher edits, ordering, headings and attachments. The layout-preserving exporter keeps physical pages/columns using positioned editable text boxes and a separate background graphics layer for formulas/tables/figures. Large text edits may require moving/resizing a box. See `interactive-teaching-board.md` for font embedding and reader limitations; PDF remains the print reference.
- PPTX embeds one rendered PNG per slide, preserving Bangla fonts, formula rendering, colors and diagrams. **PowerPoint text is not separately editable.** Edit text in the studio and export again. This limitation is displayed before downloading.
- The studio offers 14 own-brand themes, 16:9 / 16:10 / 4:3, default 30px text, per-part sizes including source, question/marked-answer/answer/workspace views, optional answer slides, option visibility and label visibility, verified source visibility, set label, first-question title, header/footer, font, shared or per-slide logo, text editing, drag/keyboard movement, corner image-width resizing and blank insertion.
- Set letters label slides; they do not reshuffle question answers independently from the paper.
- Drafts are validated, browser-local, keyed by paper content/settings; they do not modify question-bank rows. Storage failures are visible.
- Limits: 100 questions, 250 slides, 100MB rendered-image budget. Out-of-canvas content blocks PPTX export rather than silently clipping it. This is **not** collision avoidance between arbitrary manually moved blocks. Image resizing preserves aspect ratio.
- English passage groups currently fail explicitly in Slides, directing users to Word/PDF; the existing English editing/PDF workflow is retained. No passage is silently split.
- DOCX/PPTX are genuine ZIP/OOXML packages using existing JSZip, not HTML with renamed extensions. No new runtime dependencies. A teaching-board SVG annotation layer supports class presentation; see `interactive-teaching-board.md`.

## Validation

```sh
npm run typecheck
node --test tests/question-slides.test.cjs tests/database-inline-workspace.test.cjs tests/paper-builder.test.cjs tests/paper-generation.test.cjs tests/paper-cq-marks.test.cjs
```

`question-slides.test.cjs` covers schema bounds, themes/aspects, MCQ shuffled-key mapping, CQ metadata/subparts, written answers, verified provenance, diagram extraction, tables, immutable paper data, access wiring, draft signatures, movement, deck limits, OOXML escaping and actual ZIP/media structure.

Browser harnesses (esbuild, Playwright, Chromium supplied externally):

```sh
LD_LIBRARY_PATH=/tmp/al2023/lib NODE_PATH=/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules node scripts/paper-browser/question-slides-check.cjs
LD_LIBRARY_PATH=/tmp/al2023/lib NODE_PATH=/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules node scripts/paper-browser/database-inline-check.cjs
```

The slide harness uses the real builder/renderers at 390/768/1440px, mocked authorization/network only; checks choices/PDF, design/theme, click text edit, keyboard move, blank insert/remove, figures, draft restore, answer slides, real PPTX/DOCX downloads and fresh authorization denial. Desktop additionally tests actual pointer corner-resize and per-slide logo upload/removal. The regression harness retains Bangla and English database/PDF checks with the new PDF chooser step.

Generated artifacts stay under `.cache/`, not Git. The exported test files were also opened with python-pptx and python-docx, with all XML parsed, internal relationships resolved and PNGs decoded. This verifies package readability, not a claim of manual Microsoft Office/LibreOffice visual testing. No production database writes, wallet charges or live deployment were performed for these checks.
