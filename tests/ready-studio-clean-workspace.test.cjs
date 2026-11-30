const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const studio=fs.readFileSync('components/ready-papers/studio.tsx','utf8');
test('setup removes the marked duplicate action and answer blocks, rather than hiding mounted workers',()=>{
 assert.doesNotMatch(studio,/className="rp-save-confirmation"|className="rp-answer-tools"|className="rp-phone-answer"/);
 assert.doesNotMatch(studio,/<AIAnswers\b|<AnswerAssistant\b|import AIAnswers\b|import AnswerAssistant\b/);
 assert.match(studio,/step === "select" && pages.length > 0 && \(\s*<div className="rp-toolbar rp-studio-actions"/);
});
test('save and draft remain in a closed lower workspace menu without retired marketplace promotion',()=>{
 const options=studio.slice(studio.indexOf('<details className="rp-workspace-options">'),studio.indexOf('</aside>',studio.indexOf('<details className="rp-workspace-options">')));
 assert.ok(options.length>0); assert.doesNotMatch(options,/<details[^>]*\bopen\b/);
 for(const pattern of [/onClick=\{save\}/,/onClick=\{restore\}/,/href="\/ready-papers\/saved"/,/saveNotice/])assert.match(options,pattern);
 assert.doesNotMatch(options,/Marketplace|prepareOutput\("questions", "market"\)/);
 assert.ok(studio.indexOf('rp-workspace-options')>studio.indexOf('className="rp-editor"'));
});
test('setup retains direct print, back-to-selection, live A4 and header editing',()=>{
 assert.match(studio,/closeControls\(\); setStep\("select"\)/);
 assert.match(studio,/className="rp-action-print"[\s\S]*?onClick=\{\(\) => void prepareOutput\(\)\}/);
 for(const pattern of [/<HeaderManager/,/<HeaderPreview/,/<RasterTools/,/<PlacedQuestion/,/className="rp-live-review"/,/renderPageHeader\(active === selected\[0\]\)/,/renderPageHeader\(i === 0\)/])assert.match(studio,pattern);
});
test('save-before-print and fail-closed readiness, payment, marketplace and restore pipelines remain',()=>{
 for(const pattern of [/if \(!\(await save\(\)\)\) return/,/if \(!requireSaved\(\)\) return/,/await waitForReadyPrint\(/,/window.print\(\)/,/selectionPaid/,/<ReadyCheckout/,/qualityPage\(n\)/,/beginReadyMarketExport\(/,/pageEditSchema.parse\(v\)/,/settingsSchema.parse\(\s*data.headerSettings/])assert.match(studio,pattern);
});
