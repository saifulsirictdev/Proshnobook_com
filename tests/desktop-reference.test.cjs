const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const postcss = require('postcss');
const css = postcss.parse(fs.readFileSync('components/desktop-reference.css', 'utf8'));

test('all density rules are desktop screen-only; mobile, print, paper metrics and native zoom are untouched', () => {
  for (const block of css.nodes.filter(n => n.type !== 'comment')) {
    assert.equal(block.name, 'media');
    assert.match(block.params, /^screen and \(min-width: (1024|1200|1280|1440)px\)$/);
    block.walkRules(rule => {
      assert.ok(rule.selectors.every(s => s.trim().startsWith('.qm-app ')));
      assert.doesNotMatch(rule.selector, /#paper\b|#print-area|\.paper-sheet\b|\.paper-measure\b|\.rp-print-sheet\b|\.booklet-output\b|(?:^|[\s,])(?:html|body)\b/);
    });
    block.walkDecls(d => {
      assert.ok(!['zoom', 'transform', 'font-family', 'font-size-adjust', 'text-size-adjust'].includes(d.prop));
      assert.equal(d.important, undefined);
    });
  }
});

test('desktop reference stylesheet is loaded after the existing shell and responsive overrides', () => {
  const layout = fs.readFileSync('app/layout.tsx', 'utf8');
  const i = layout.indexOf('components/desktop-reference.css');
  assert.ok(i > layout.indexOf('components/desktop-polish.css'));
  assert.ok(i > layout.indexOf('components/ready-papers/studio-responsive.css'));
  assert.match(layout, /userScalable: true/);
});

test('actual inline database workspace, PDF studio and keyboard-scrollable checkout are included', () => {
  const source = css.toString();
  assert.match(source, /\.paper-builder-root\.qb-inline-workspace > \.qb-workspace/);
  assert.match(source, /\.rp-root\.rp-studio > \.rp-editor/);
  assert.match(source, /clamp\(224px, 16vw, 264px\) minmax\(0, 1fr\)/);
  assert.match(source, /\.payment-dialog/);
  assert.doesNotMatch(source, /overflow:\s*hidden|height:\s*100vh|position:\s*fixed/);
  const original = fs.readFileSync('components/paid-builder-gate.css', 'utf8');
  assert.match(original, /max-height: calc\(100dvh - 32px\)/);
  assert.match(original, /overflow: auto/);
});

test('book library uses four columns at laptop width and five at wide desktop width without cropping covers', () => {
  for (const [min, columns] of [[1200, 4], [1440, 5]]) {
    const block = css.nodes.find(n => n.params === `screen and (min-width: ${min}px)`);
    const rule = block.nodes.find(n => n.selector?.includes('.rp-book-library.rp-professional-library'));
    assert.ok(rule.nodes.some(d => d.prop === 'grid-template-columns' && d.value === `repeat(${columns}, minmax(0, 1fr))`));
  }
  assert.doesNotMatch(css.toString(), /object-fit|aspect-ratio/);
});

test('manual post-deployment proof checks live desktop typography and five-column library with anonymous GETs only', () => {
  const probe = fs.readFileSync('scripts/pdf-cover-production-check.cjs', 'utf8');
  assert.match(probe, /\[390, 1366, 1568\]/);
  assert.match(probe, /metrics.typeScale, width >= 1024 \? '0.9' : '1'/);
  assert.match(probe, /metrics.minimumType, width >= 1024 \? '12px' : '0px'/);
  assert.match(probe, /width >= 1440 \? 5 : 4/);
  assert.match(probe, /anonymousGetOnly: true/);
  assert.doesNotMatch(probe, /method:\s*['"]POST|signIn\(|storageState:/);
});
