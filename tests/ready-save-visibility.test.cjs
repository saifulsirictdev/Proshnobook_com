const { test } = require("node:test");
const assert = require("node:assert/strict"), fs = require("node:fs");
const source = fs.readFileSync("components/ready-papers/studio.tsx", "utf8");
test("setup keeps explicit account save and visible result beside direct print", () => {
  assert.doesNotMatch(source, /className="rp-save-confirmation"/);
  assert.match(source, /<details className="rp-workspace-options">/);
  assert.match(source, /প্রশ্নপত্র সেভ করুন/);
  assert.match(source, /saveReadyPurchase\(receipt, snapshot\(\), selected\)/);
  assert.match(source, /if \(!adminPreset && !paid\)/);
  assert.match(source, /disabled=\{busy\} onClick=\{save\}/);
  assert.match(source, /saveNotice && <p role="status" className="rp-muted">\{saveNotice\}/);
});
test("saved library still authenticates and restores the exact ready receipt", () => {
  const s = fs.readFileSync("app/question-builder/saved/page.tsx", "utf8");
  assert.match(s, /if \(!session\?\.user\?\.id\) redirect/);
  assert.match(s, /listReadyPurchases\(\)/);
  assert.ok(s.includes("/ready-papers/${p.paperId}?saved=${p.id}"));
  assert.match(s, /ready === null/);
});
test("all question/answer/market outputs save the exact setup before preparation", () => {
  const output = source.slice(source.indexOf("async function prepareOutput("), source.indexOf("async function prepareMarketCopy()"));
  assert.match(output, /if \(busy \|\| outputLock.current \|\| !selected.length\) return/);
  assert.ok(output.indexOf("if (!(await save())) return;") < output.indexOf("await qualityPage(n)"));
  assert.ok(output.indexOf("if (!requireSaved()) return;") < output.indexOf("setOutputRequest("));
  assert.match(source, /explicitlySaved.current === saveIdentity\(\)/);
  assert.match(source, /JSON.stringify\(\{ receipt, selected, snapshot: snapshot\(\) \}\)/);
  assert.match(source, /if \(paid\) explicitlySaved.current = savingIdentity/);
  assert.match(source, /if \(r.ok\) explicitlySaved.current = savingIdentity/);
  assert.match(source, /inert=\{exportingMarket \|\| preparingOutput\}/);
});
test("print is opened after committed image readiness, never by navigating to a final preview", () => {
  assert.match(source, /waitForReadyPrint\(printOutput.current, outputRequest.expectedSheets\)/);
  assert.equal((source.match(/window.print\(\)/g) || []).length, 1);
  assert.doesNotMatch(source, /setStep\("preview"\)|step === "preview"|saveAndPreview|async function preview\(/);
  assert.match(source, /onClick=\{\(\) => void prepareOutput\(\)\}/);
  assert.match(source, /catch \(error\)/);
  assert.match(source, /setSaveNotice\(notice\)/);
  assert.match(source, /outputLock.current = false/);
});
test("save revalidation of the same receipt cannot reset the current setup", () => {
  const start = source.indexOf("const p = initialPurchase;");
  const effect = source.slice(start, source.indexOf("}, [initialPurchase]);", start));
  assert.match(effect, /if \(hydratedPurchase.current === p.id\) return;/);
  assert.ok(effect.indexOf("hydratedPurchase.current === p.id") < effect.indexOf("setEdits("));
  assert.ok(effect.indexOf("hydratedPurchase.current === p.id") < effect.indexOf('setStep("edit")'));
});
