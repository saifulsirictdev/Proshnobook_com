const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const studio=fs.readFileSync('components/ready-papers/studio.tsx','utf8');const css=fs.readFileSync('components/ready-papers/studio-responsive.css','utf8');
test('phone and desktop both print directly from setup with no replacement preview toolbar',()=>{
 assert.doesNotMatch(studio, /<PrintFrame\s+mobileActions=/);
 assert.doesNotMatch(studio, /rp-stage-preview|step === "preview"|Edit-এ ফিরুন/);
 assert.equal((studio.match(/onClick=\{\(\) => void prepareOutput\(\)\}/g)||[]).length,2);
 assert.match(studio, /Print \/ Save PDF/);
 assert.doesNotMatch(studio, /<AIAnswers|<AnswerAssistant|onClick=\{.*?prepareOutput\("questions", "market"\)/);
 assert.match(studio, /if \(!\(await save\(\)\)\) return/);
});
test('placement controls remain in setup and the prepared output is non-interactive',()=>{
 assert.match(studio,/placePage\(active, defaultPlacement\)/);
 for(const field of ['printScale','printX','printY'])assert.ok(studio.includes(`"${field}"`));
 assert.match(studio,/movable=\{false\}/);
 assert.match(studio,/className="rp-prepared-output"/);
 assert.match(studio,/renderPageHeader\(i === 0\)/);
 const outputCss=fs.readFileSync('components/ready-papers/ready.css','utf8');
 assert.match(outputCss,/@media screen\s*\{\s*\.rp-prepared-output/);
 assert.match(outputCss,/left: -100000px/);
 assert.match(outputCss,/#ready-print\s*\{[^}]*left: 0 !important/s);
});
test('phone settings retain independent scrolling and margin tools after header',()=>{
 const rules=css.slice(css.lastIndexOf('@media screen and (max-width: 639px)'));
 assert.match(rules,/overflow-y: auto/);assert.match(rules,/overscroll-behavior-y: contain/);
 assert.match(rules,/rp-margin-tools[\s\S]*?order: 1/);
 assert.match(rules,/rp-order, details\)[\s\S]*?order: 0/);
 assert.match(studio,/className="rp-margin-tools"/);
 assert.doesNotMatch(rules,/(?:zoom|transform|touch-action):/);
});
