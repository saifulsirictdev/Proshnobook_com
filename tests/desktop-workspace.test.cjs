const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function load(file, mocks = {}) {
  const m = new Module(file, module);
  m.require = id => Object.hasOwn(mocks, id) ? mocks[id] : require(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
  return m.exports;
}
let path = '/';
const shell = load('components/workspace/desktop-shell.tsx', {
  'next/link': { default: ({ children, ...p }) => React.createElement('a', p, children) },
  'next/navigation': { usePathname: () => path },
  '@/components/theme-toggle': { default: () => React.createElement('button', { 'aria-label': 'theme' }) },
  '@/components/ads/ad-slot': { default: () => null },
});
test('workspace is scoped to home and both builder route families', () => {
  for (const route of ['/', '/question-builder', '/question-builder/build', '/ready-papers', '/ready-papers/upload']) assert.equal(shell.isDesktopWorkspace(route), true, route);
  for (const route of ['/admin', '/login', '/marketplace', '/dashboard', '/ready-papers-other', '/question-builder-other']) assert.equal(shell.isDesktopWorkspace(route), false, route);
});
test('unrelated routes receive no new chrome', () => {
  path = '/admin';
  assert.equal(renderToStaticMarkup(React.createElement(shell.default, null, React.createElement('p', null, 'original'))), '<p>original</p>');
});
test('every workspace destination highlights exactly one correct link', () => {
  const { JSDOM } = require('jsdom');
  for (const [route, href] of [['/', '/'], ['/question-builder', '/question-builder'], ['/question-builder/build', '/question-builder'], ['/question-builder/saved', '/question-builder/saved'], ['/ready-papers/paper-id', '/ready-papers'], ['/ready-papers/saved', '/ready-papers/saved'], ['/ready-papers/upload', '/ready-papers/upload']]) {
    path = route;
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(shell.default, null, React.createElement('p', null, 'original'))));
    const links = dom.window.document.querySelectorAll('[aria-current="page"]');
    assert.equal(links.length, 1, route);
    assert.equal(links[0].getAttribute('href'), href, route);
    assert.equal(dom.window.document.querySelector('#workspace-content').textContent, 'original');
    dom.window.close();
  }
});
test('desktop CSS stays inside desktop screen rules, with independent print reset', () => {
  const postcss = require('postcss');
  const root = postcss.parse(fs.readFileSync('components/workspace/desktop-workspace.css', 'utf8'));
  root.walkRules(rule => {
    if (['.ws-chrome, .ws-login-intro'].includes(rule.selector)) return;
    let parent = rule.parent;
    while (parent && parent.type !== 'atrule') parent = parent.parent;
    assert.ok(parent, rule.selector);
    if (rule.selector.includes('.ws-view-switch')) {
      assert.match(parent.params, /screen|print/, rule.selector);
    } else {
      assert.match(parent.params, /min-width: 1024px|prefers-reduced-motion|print/, rule.selector);
    }
  });
  const css = root.toString();
  assert.ok(!css.includes('zoom:'));
  assert.ok(!css.includes('filter: invert'));
  assert.ok(!css.includes('transform: scale'));
  assert.match(css, /\.paper-sheet \*/);
  assert.match(css, /@media print/);
});
test('theme control syncs multiple controls, other tabs and system preference without server access', () => {
  const src = fs.readFileSync('components/theme-toggle.tsx', 'utf8');
  assert.match(src, /MutationObserver/);
  assert.match(src, /addEventListener\("storage"/);
  assert.match(src, /media.addEventListener\("change"/);
  assert.match(src, /observer.disconnect\(\)/);
  assert.match(src, /aria-pressed=\{dark\}/);
  assert.match(src, /try \{ localStorage.setItem/);
  assert.ok(!src.includes('fetch('));
});
test('homepage actions share three columns and only the PDF editor hides workspace sidebar', () => {
  const postcss = require('postcss');
  const root = postcss.parse(fs.readFileSync('components/workspace/desktop-workspace.css', 'utf8'));
  function value(selector, property) {
    let found;
    root.walkRules(selector, rule => rule.walkDecls(property, declaration => { found = declaration.value; }));
    return found;
  }
  assert.equal(value('.qm-app .ws-shell .ws-main .ws-content .ph-create', 'grid-template-columns'), 'repeat(3, minmax(0, 1fr))');
  assert.equal(value('.qm-app .ws-shell .ws-main .ws-content .ph-create-online', 'grid-column'), 'auto');
  assert.equal(value('.ws-shell:has(.rp-studio)', '--ws-sidebar-width'), '0px');
  root.walkRules(rule => {
    if (!rule.selector.includes('.ws-sidebar')) return;
    rule.walkDecls('display', declaration => {
      if (declaration.value === 'none') assert.ok(rule.selector.split(',').every(s => s.includes(':has(.rp-studio)')), 'only actual PDF studio hides sidebar');
    });
  });
});
