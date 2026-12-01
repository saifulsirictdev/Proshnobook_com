const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {screenPreviewScale} = require('../lib/screen-preview-scale.cjs');

test('desktop paper is a 75% overview without changing paper width or print point sizes', () => {
  assert.equal(screenPreviewScale(1100, 210, 1568), .75);
  assert.equal(screenPreviewScale(1100, 210, 1024), .75);
  assert.equal(screenPreviewScale(1100, 210, 1023), 1);
  assert.equal(screenPreviewScale(1100, 210, 390), 1);
  for (const paper of [148, 210, 215.9, 297]) {
    const expected = 300 / (paper * 96 / 25.4);
    assert.equal(screenPreviewScale(300, paper, 1568), Math.min(.75, Math.max(.1, expected)));
    assert.equal(screenPreviewScale(300, paper, 390), Math.min(1, Math.max(.1, expected)));
  }
  assert.equal(screenPreviewScale(0, 210, 1568), .1);
  assert.equal(screenPreviewScale(NaN, 210, 1568), .75);
  assert.equal(screenPreviewScale(800, 0, 390), 1);
});

test('both actual builders observe fit and desktop breakpoint changes and clean up listeners', () => {
  for (const path of ['components/qb-builder.tsx','components/ready-papers/page-viewer.tsx']) {
    const source = fs.readFileSync(path,'utf8');
    assert.match(source, /screenPreviewScale\(el.clientWidth/);
    assert.match(source, /desktop.addEventListener\("change", calculate\)/);
    assert.match(source, /desktop.removeEventListener\("change", calculate\)/);
    assert.match(source, /observer.disconnect\(\)/);
  }
  const viewer=fs.readFileSync('components/ready-papers/page-viewer.tsx','utf8');
  assert.match(viewer, /zoom: fit \* zoom/);
  assert.match(viewer, /Math.min\(3, z \+ 0.5\)/);
  for(const path of ['components/paper-builder/paper.css','components/ready-papers/ready.css']){
    assert.match(fs.readFileSync(path,'utf8'), /zoom: 1 !important/);
  }
});
