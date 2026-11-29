const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('PDF setup defaults to the bundled Kalpurush face, not the site UI font', () => {
  const css = fs.readFileSync('components/ready-papers/ready.css', 'utf8');
  const rule = css.match(/\.qm-app \.rp-root\.rp-studio\s*\{([^}]+)\}/);
  assert.ok(rule, 'scope the default to PDF Studio, not all libraries or database papers');
  assert.match(rule[1], /--rp-setup-font:\s*"QmPaperKalpurush", var\(--font-en\), serif/);
  for (const name of ['qm-ui-font', 'qk-body', 'qk-head']) {
    assert.ok(rule[1].includes(`--${name}: var(--rp-setup-font)`));
  }
  assert.match(rule[1], /font-family: var\(--rp-setup-font\)/);
  const globalCss = fs.readFileSync('app/globals.css', 'utf8');
  assert.match(globalCss, /font-family: 'QmPaperKalpurush';\s*src: url\('\/fonts\/Kalpurush.woff2'\)/);
  assert.ok(fs.statSync('public/fonts/Kalpurush.woff2').size > 1000);
});

test('setup controls, simple/Smart headers and screen/print sheets share the same font', () => {
  const css = fs.readFileSync('components/ready-papers/ready.css', 'utf8');
  const start = css.indexOf('.qm-app .rp-root.rp-studio');
  const end = css.indexOf('.rp-root h1 {', start);
  const rules = css.slice(start, end);
  assert.match(rules, /:is\(h1, h2, h3, button, input, select, textarea\)/);
  assert.match(rules, /\.rp-print-sheet,/);
  assert.match(rules, /\.custom-paper-header,/);
  assert.match(rules, /\.default-paper-header\s*\{\s*font-family: var\(--rp-setup-font\)/);
  // Unconditional CSS applies to print too, and loads before the first media query.
  assert.ok(start < css.indexOf('@media'));
  assert.doesNotMatch(rules, /!important|font-size|font-weight/);
});
