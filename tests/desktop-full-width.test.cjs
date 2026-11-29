const {test}=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),postcss=require('postcss');
const css=fs.readFileSync('components/desktop-polish.css','utf8');
const ast=postcss.parse(css),desktop=ast.nodes.find(n=>n.type==='atrule'&&n.params==='screen and (min-width: 1024px)');
test('fluid workspace CSS is desktop screen-only and imported in the site shell',()=>{
 assert.ok(desktop);
 assert.match(fs.readFileSync('app/layout.tsx','utf8'),/components\/desktop-polish.css/);
 desktop.walkDecls(d=>assert.ok(!/!important/.test(d.value)));
 assert.doesNotMatch(desktop.toString(), /requestFullscreen|100vw|zoom:|transform:\s*scale/);
});
test('home, PDF studio and database builder all remove centered desktop width caps',()=>{
 const r=desktop.nodes.find(n=>n.type==='rule'&&n.selector.includes('main:has(> .paper-builder-root)'));
 for(const scope of ['.ph-home.rp-root','.rp-root.rp-studio','main:has(> .paper-builder-root)'])assert.ok(r.selector.includes(scope));
 for(const [prop,value] of [['width','100%'],['max-width','none'],['min-width','0']])assert.ok(r.nodes.some(d=>d.prop===prop&&d.value===value));
});
test('both editors retain accessible scrolling settings and flexible preview columns',()=>{
 assert.match(desktop.toString(), /grid-template-columns: clamp\(280px, 23vw, 344px\) minmax\(0, 1fr\)/);
 const r=desktop.nodes.find(n=>n.type==='rule'&&n.selector.includes('.grid > aside'));
 for(const prop of ['position','top','max-height','overflow-y','scrollbar-gutter'])assert.ok(r.nodes.some(d=>d.prop===prop));
 assert.ok(r.nodes.some(d=>d.prop==='overflow-y'&&d.value==='auto'));
 assert.match(desktop.toString(), /body.qm-app:has\(.paper-builder-root\) .qm-site-header/);
 assert.match(desktop.toString(), /body.qm-app:has\(.rp-studio\) .qm-site-header/);
});
test('only chrome changes: paper sheets, raster canvases and print metrics are untouched',()=>{
 desktop.walkRules(r=>assert.doesNotMatch(r.selector, /#paper(?:\s|$|\b)|\.paper-sheet\b|\.paper-measure\b|\.rp-print-sheet\b|(?:^|[\s>,])canvas(?:$|[\s.#:[>])/));
 desktop.walkDecls(d=>assert.ok(!['zoom','transform'].includes(d.prop)));
 assert.match(desktop.toString(), /\.dark \.qm-app/);
});
