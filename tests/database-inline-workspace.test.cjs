const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const builder = fs.readFileSync("components/qb-builder.tsx", "utf8");
const panel = fs.readFileSync("components/paper-builder/settings.tsx", "utf8");
const css = fs.readFileSync("components/paper-builder/inline-workspace.css", "utf8");

test("shared workspace uses the persistent sidebar for every class and subject", () => {
  assert.match(builder, /className="paper-builder-root qb-inline-workspace"/);
  assert.match(builder, /layout="sidebar"/);
  assert.doesNotMatch(builder, /setOpen|Settings2/);
  assert.match(panel, /layout = "drawer"/);
  assert.match(panel, /if \(layout === "sidebar" \|\| !open\) return/);
  assert.match(panel, /\[open, onClose, layout\]/);
  assert.match(panel, /layout === "drawer" && open &&/);
  assert.match(panel, /role=\{layout === "drawer" && open \? "dialog" : undefined\}/);
  assert.match(panel, /aria-modal=\{layout === "drawer" && open \|\| undefined\}/);
});

test("phone workspace keeps two columns, readable controls and native zoom", () => {
  assert.match(css, /@media screen and \(max-width: 767px\)/);
  assert.match(css, /grid-template-columns: minmax\(0, 34fr\) minmax\(0, 66fr\)/);
  assert.match(css, /input\[role="switch"\]/);
  assert.match(css, /font-size: 16px/);
  assert.doesNotMatch(css, /@media print|touch-action:\s*none|zoom:/);
});

test("paper sizing, settings persistence, paid print guard and save entry remain", () => {
  assert.match(builder, /ResizeObserver/);
  assert.match(builder, /localStorage.setItem\("qb:settings"/);
  assert.match(builder, /checkQuestionAccess\([\s\S]*?\.filter\([\s\S]*?source !== "docx_import"[\s\S]*?\.map\(/);
  assert.match(builder, /checkPurchasedPaperAccess\(purchased.id\)/);
  assert.match(builder, /window.print\(\)/);
  assert.match(panel, /getElementById\("paper-save-name"\)/);
  assert.match(panel, /data-noprint\s+className=\{layout === "sidebar"/);
});

test("settings and builder TSX have no syntax diagnostics", () => {
  for (const [file, source] of [["qb-builder.tsx", builder], ["settings.tsx", panel]]) {
    const result = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    assert.deepEqual(result.diagnostics, [], file);
  }
});
