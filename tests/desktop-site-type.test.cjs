const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const postcss = require('postcss');
const typeScale = require('../scripts/postcss-desktop-type.cjs');
const run = css => postcss([typeScale()]).process(css, { from: undefined }).css;

test('sitewide type pass scales px/rem/clamp lengths, not inherited em/percent or geometry', () => {
  const css = '.a{font-size:14px;line-height:1.5rem;padding:14px;width:210mm;gap:1rem}' +
    '.b{font-size:clamp(24px,2vw,36px);line-height:1.6}' +
    '.c{font-size:1.2em;line-height:120%}.d{font-size:inherit}';
  const result = run(css);
  assert.ok(result.includes('font-size:max(var(--qm-desktop-min-type, 0px), calc(14px * var(--qm-desktop-type-scale, 1)))'));
  assert.match(result, /line-height:calc\(1.5rem \* var\(--qm-desktop-type-scale, 1\)\)/);
  for (const value of ['24px', '2vw', '36px']) assert.ok(result.includes(`calc(${value} * var(--qm-desktop-type-scale, 1))`));
  for (const unchanged of ['padding:14px', 'width:210mm', 'gap:1rem', 'line-height:1.6', 'font-size:1.2em', 'line-height:120%', 'font-size:inherit']) {
    assert.ok(result.includes(unchanged), unchanged);
  }
  assert.equal(run(result), result, 'a second build pass must not compound the scale');
});

test('reference desktop scale is screen-only and original type lengths are the fallback', () => {
  const root = postcss.parse(fs.readFileSync('components/ui-typography.css', 'utf8'));
  let enlarged = 0;
  root.walkDecls('--qm-desktop-type-scale', d => {
    if (d.value === '0.9') {
      enlarged++;
      assert.equal(d.parent.selector, '.qm-app');
      assert.equal(d.parent.parent.params, 'screen and (min-width: 1024px)');
    } else assert.equal(d.value, '1');
  });
  assert.equal(enlarged, 1);
  assert.match(run('.a{font-size:12px}'), /var\(--qm-desktop-type-scale, 1\)/);
  assert.doesNotMatch(root.toString(), /zoom:|text-size-adjust:|transform:|@media print/);
});

test('print documents and measurement twins opt out; no root rem/layout scaling', () => {
  const css = postcss.parse(fs.readFileSync('components/ui-typography.css', 'utf8'));
  const rule = css.nodes.find(n => n.type === 'atrule' && n.params === 'screen').nodes
    .find(n => n.type === 'rule' && n.selector.includes('.paper-measure'));
  for (const target of ['#paper', '#print-area', '.paper-sheet', '.paper-measure', '.rp-print-sheet', '.paper-demo-sheet', '.booklet-output']) {
    assert.ok(rule.selector.includes(target));
  }
  assert.ok(rule.nodes.some(d => d.prop === '--qm-desktop-type-scale' && d.value === '1'));
  assert.ok(rule.nodes.some(d => d.prop === 'font-size' && d.value === '1rem'));
  // :where keeps user/author document font declarations and inline point sizes stronger.
  assert.match(rule.selector, /:where\(/);
  assert.doesNotMatch(rule.toString(), /!important/);
});

test('actual CSS build transforms Tailwind utilities before autoprefixing without touching font assets', () => {
  const config = require('../postcss.config.js');
  const names = Object.keys(config.plugins);
  assert.equal(names[0], 'tailwindcss');
  assert.ok(names[1].endsWith('/scripts/postcss-desktop-type.cjs'));
  assert.equal(names[2], 'autoprefixer');
  const input = '@font-face{font-family:Kalpurush;src:url(/fonts/Kalpurush.woff2);font-weight:400}' +
    '@media print{.sheet{font-size:12pt;width:210mm;height:297mm}}';
  const result = postcss.parse(run(input));
  assert.equal(result.nodes[0].toString(), postcss.parse(input).nodes[0].toString());
  assert.ok(result.toString().includes('font-size:max(var(--qm-desktop-min-type, 0px), calc(12pt * var(--qm-desktop-type-scale, 1)))'));
  assert.match(result.toString(), /width:210mm;height:297mm/);
});

 test('small UI type has a desktop-only 12px floor; documents opt out', () => {
  const css = postcss.parse(fs.readFileSync('components/ui-typography.css', 'utf8'));
  let floors = 0;
  css.walkDecls('--qm-desktop-min-type', d => {
    if (d.value === '12px') {
      floors++;
      assert.equal(d.parent.parent.params, 'screen and (min-width: 1024px)');
    } else assert.equal(d.value, '0px');
  });
  assert.equal(floors, 1);
  const paper = css.nodes.find(n => n.type === 'atrule' && n.params === 'screen').nodes.find(n => n.type === 'rule' && n.selector.includes('.paper-measure'));
  assert.ok(paper.nodes.some(d => d.prop === '--qm-desktop-min-type' && d.value === '0px'));
  const built = run('.small{font-size:.65rem}.body{font-size:calc(1rem * var(--qm-desktop-type-scale, 1))}');
  assert.equal((built.match(/max\(var\(--qm-desktop-min-type/g) || []).length, 2);
  assert.equal(run(built), built);
});
