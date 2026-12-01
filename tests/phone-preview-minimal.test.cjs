const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
test('phone setup retains direct print actions and removed answer workers stay unmounted',()=>{
 const css=fs.readFileSync('components/ready-papers/studio-responsive.css','utf8');
 const phone=css.slice(css.lastIndexOf('@media screen and (max-width: 639px)'));
 assert.match(phone,/\.rp-stage-preview\s*>\s*:is\(\.rp-studio-head,\s*\.rp-hero,\s*\.rp-status,\s*\.rp-answer-tools\)\s*\{\s*display:\s*none/);
 assert.match(phone,/\.rp-stage-preview \.rp-preview-phone-actions\s*\{\s*display:\s*flex/);
 const studio=fs.readFileSync('components/ready-papers/studio.tsx','utf8');
 assert.doesNotMatch(studio,/<AIAnswers|<AnswerAssistant/);
 assert.doesNotMatch(studio,/<PrintFrame\s+mobileActions=/);
 assert.equal((studio.match(/onClick=\{\(\) => void prepareOutput\(\)\}/g)||[]).length,2);
 assert.match(studio,/waitForReadyPrint\(printOutput.current, outputRequest.expectedSheets\)/);
 assert.doesNotMatch(phone,/\.rp-print-sheet\s*\{/);
});
