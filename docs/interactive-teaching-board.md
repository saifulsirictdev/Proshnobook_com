# Interactive teaching board and layout-preserving DOCX

## Teacher workflow

Open Database builder → Download → Slides → Review. The **টিচিং বোর্ড** toolbar provides:

- Separate slide editing / ink modes. Ink mode cannot drag or edit question blocks accidentally.
- Pen and translucent highlighter; color picker and six stroke widths.
- Line, arrow, ellipse, rectangle; plain Bangla/English typed text at the tapped point.
- Object eraser (removes an ink stroke/shape/text object, never original questions or figures).
- Per-slide undo/redo (30 recent edits in the open studio), confirm-before-clear, undo after clear.
- Classroom mode fits and centers the slide in the entire viewport, in portrait or landscape, including rotation. A floating pen button at the bottom opens/closes all tools in one horizontally scrollable row. Tools and compact navigation/exit controls overlay the canvas: toggling tools never resizes/reflows the board. Icon-only tools keep accessible names and hover titles.
- The activation tap requests real browser fullscreen on the document root with `navigationUI: "hide"` (not on the modal dialog, which browsers reject). Standard and prefixed WebKit APIs are supported. Browser/Escape exit returns to review. Unsupported/denied browsers retain the same full-viewport CSS fallback; **CSS cannot force their address/search bar to disappear**. Rotate a phone to landscape for a larger board.
- Independent ink on question, answer and blank slides, persisted as a versioned local draft scoped to the paper signature. Reopening restores ink, not undo history. No question-bank or wallet writes.
- **PPTX-এ বোর্ডের লেখা–আঁকা রাখুন** checkbox. Export can include or omit ink without deleting the saved ink.

The SVG drawing coordinate system is independent of screen zoom. One pointer draws at a time; touch scrolling is disabled only on the active drawing surface. Pointer cancellation discards an unfinished stroke. Stored input is schema validated: no HTML, remote SVG markup or dynamic CSS is accepted. Limits are 200 ink objects per slide, 1,000 points per stroke, 50,000 total points and 2,500 objects across 250 slides. Storage/limit failures are visible. Unreadable drafts are not silently overwritten before an explicit edit.

Typed board text is plain SVG text. It can be erased/undone and retyped; this release does not implement moving existing ink objects, handwriting recognition, live student collaboration or cloud sync. Changing the slide aspect after teaching may require repositioning/recreating ink; existing marks are not automatically reflowed.

## DOCX layout fix

The previous exporter flattened the rendered DOM into sequential paragraphs. That lost independent columns and layout, and also omitted the editable default header because the visible header controls are print-hidden.

The new exporter:

1. Clones each final `.paper-sheet`, copying computed styles without modifying the original paper/settings.
2. Uses the printable default header, removes controls/measurement nodes, and measures text by grapheme at actual visual line coordinates. Browser preview zoom is removed.
3. Writes physical paper width/height/orientation and explicit per-page sections, retaining each line's x/y position (including independent columns and mixed absolute lanes).
4. Places **ordinary editable text into positioned Word text boxes**, preserving size, font, bold/italic/underline/strike and ink color. It does not make the whole page a flattened screenshot.
5. Renders formulae, tables, diagrams, dividers, borders and watermarks into an anchored background graphics layer. Ordinary text is suppressed in that layer to avoid duplicate text. Text inside formulae/tables/watermarks is intentionally graphical.
6. Embeds the selected licensed Kalpurush, Tinos or Hind regular font when used. `Kalpurush-Word.ttf` is restored from the existing OFL WOFF2; OS/2 embedding rights were checked (`fsType=0`). No runtime dependency was added.

This is a **fixed-layout editable Word document**, not a normal flowing single-column Word essay. Larger edits can require resizing/moving a text box. Microsoft Word is the target reader; Google Docs, mobile viewers or LibreOffice can differ in font metrics/legacy shape support. We do not claim pixel-identical rendering in every Word-compatible application, or manual Microsoft Office visual certification. PDF remains the print reference.

Repeated PPTX export additionally no longer requests html-to-image's `preferredFontFormat` filtering: the installed version's stateful format filter could omit a font on a second export. The harness now exports with/without ink consecutively and checks an unchanged non-ink slide's real PNG hash is identical.

## Tests

```sh
npm run typecheck
node --test tests/board-fullscreen.test.cjs tests/teaching-board.test.cjs tests/question-slides.test.cjs tests/database-inline-workspace.test.cjs tests/paper-builder.test.cjs tests/paper-generation.test.cjs tests/paper-cq-marks.test.cjs
LD_LIBRARY_PATH=/tmp/al2023/lib NODE_PATH=/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules node scripts/paper-browser/question-slides-check.cjs
```

Browser checks use real components and mocked access/network only, at 390/768/1440px: drawing all tools, touch tap, unchanged underlying question position, undo/redo/object erase/confirmed clear, typed Bangla, independent slide ink, reload restore, real root fullscreen, largest-possible centered aspect fit at 390×960 / 960×390 / 390×844 / 1024×768, repeated no-reflow toolbar toggles, one-row tool reachability, rotation with per-slide ink retention, browser exit, denied-API landscape fallback and explicit exit, actual inked/uninked PPTX downloads, and actual DOCX download with default printable header. Additional browser-built DOCX fixtures test two columns over two pages and landscape three columns over two pages, including rasterized tables. ZIP/XML/fonts/positions/media are checked separately with Python Office readers. No production wallet charges or database writes are used.

Original board/DOCX backups are under `.cache/interactive-board/before/`. This fullscreen redesign has its own six-file backup under `.cache/board-fullscreen/before/`, with base SHA `21ddf99ba93a2734f2a8aedf36a3fab5036ab5c9` and SHA-256 manifest. The redesign is not deployed by running these checks. Existing production/rollback for this change is `dpl_4KW96mUZGMsYKaYFqVdomyknFFxY` (the prior board/DOCX release).
