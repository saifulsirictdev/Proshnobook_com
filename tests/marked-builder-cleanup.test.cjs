const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('components/qb-builder.tsx', 'utf8');
const ast = ts.createSourceFile('qb-builder.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

test('marked balance panel and model warning are removed, not replaced with notices', () => {
  assert.doesNotMatch(source, /WalletCheckout ids=\{data\.map/);
  assert.doesNotMatch(source, /সম্পাদিত মডেলের কাঠামো বদলেছে|পূর্ণ practice model হিসেবে|autoModelIssues/);
  // A locked replacement still has its own explicit checkout; no access gate is removed.
  assert.match(source, /key=\{checkoutAlternative\}/);
  assert.match(source, /checkQuestionAccess\(data\.map/);
  assert.match(source, /checkPurchasedPaperAccess\(purchased.id\)/);
  const route = fs.readFileSync('app/question-builder/build/page.tsx', 'utf8');
  assert.match(route, /<PaidBuilderGate>/);
});

test('legacy page setup and section navigation do not mount for database mode', () => {
  const targets = ['Page Setup ও অতিরিক্ত সেটিংস', 'সব নির্বাচিত অংশ ধারাবাহিকভাবে আছে'];
  for (const target of targets) {
    let found = false;
    function visit(node, guarded = false) {
      const englishOnly = guarded || (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
        node.left.getText(ast) === 'english');
      if (ts.isJsxText(node) && node.getText(ast).includes(target)) {
        found = true;
        assert.ok(englishOnly, target);
      }
      ts.forEachChild(node, child => visit(child, englishOnly));
    }
    visit(ast);
    assert.ok(found, target);
  }
  assert.match(source, /<HeaderManager settings=\{s\} update=\{update\} compact=\{!english\}/);
  assert.match(source, /<PaperSettingsPanel/);
  assert.match(source, /<DefaultHeaderEditor/);
});
