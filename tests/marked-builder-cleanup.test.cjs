const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('components/qb-builder.tsx', 'utf8');

test('marked balance panel and model warning are removed, not replaced with notices', () => {
  assert.doesNotMatch(source, /WalletCheckout ids=\{data\.map/);
  assert.doesNotMatch(source, /সম্পাদিত মডেলের কাঠামো বদলেছে|পূর্ণ practice model হিসেবে|autoModelIssues/);
  // A locked replacement still has its own explicit checkout; no access gate is removed.
  assert.match(source, /key=\{checkoutAlternative\}/);
  assert.match(source, /checkQuestionAccess\([\s\S]*?\.filter\([\s\S]*?source !== "docx_import"[\s\S]*?\.map\(/);
  assert.match(source, /checkPurchasedPaperAccess\(purchased.id\)/);
  const route = fs.readFileSync('app/question-builder/build/page.tsx', 'utf8');
  assert.match(route, /<PaidBuilderGate\b/);
});

test('marked setup/navigation stay absent across all subjects', () => {
  assert.doesNotMatch(source, /Page Setup ও অতিরিক্ত সেটিংস|সব নির্বাচিত অংশ ধারাবাহিকভাবে আছে/);
  assert.match(source, /<HeaderManager settings=\{s\} update=\{update\} compact \/>/);
  assert.match(source, /<PaperSettingsPanel/);
  assert.match(source, /<DefaultHeaderEditor/);
});

test('both English entry URLs render the same shared builder with existing ownership checks', () => {
  for (const path of ['app/question-builder/build/page.tsx', 'app/question-builder/english/edit/page.tsx']) {
    const route = fs.readFileSync(path, 'utf8');
    assert.match(route, /loadEnglishPaper/);
    assert.match(route, /notFound/);
    assert.match(route, /<EnglishLegacyBuilder/);
    assert.match(route, /englishLegacyPaper\(draft\)/);
    assert.doesNotMatch(route, /<EnglishEditor/);
  }
});
