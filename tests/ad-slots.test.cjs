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

const enabledConfig = {
  ADS_ENABLED: true,
  AD_SCRIPT: 'https://ads.example.test/loader.js',
  AD_CLIENT: 'ca-pub-test',
  AD_UNITS: { 'content-top': '111', 'home-mid': '222', sticky: '333' },
  AD_SNIPPET_HTML: '',
};

test('free users render ad containers; premium users receive no ad DOM', () => {
  const AdSlot = load('components/ads/ad-slot.tsx', { '@/lib/ads-config': enabledConfig, '@/components/ads/ads.css': {} }).default;
  const free = renderToStaticMarkup(React.createElement(AdSlot, { slot: 'content-top', showAds: true }));
  assert.match(free, /data-ad-slot="content-top"/);
  assert.match(free, /adsbygoogle/);
  assert.match(free, /ca-pub-test/);
  assert.match(free, /aria-label="বিজ্ঞাপন"/);
  const premium = renderToStaticMarkup(React.createElement(AdSlot, { slot: 'content-top', showAds: false }));
  assert.equal(premium, '');
});

test('ads stay disabled until platform code and env flag are configured', () => {
  const AdSlot = load('components/ads/ad-slot.tsx', { '@/lib/ads-config': { ...enabledConfig, ADS_ENABLED: false }, '@/components/ads/ads.css': {} }).default;
  assert.equal(renderToStaticMarkup(React.createElement(AdSlot, { slot: 'sticky', showAds: true })), '');
});

test('sticky bar appears only on workspace routes and only for free users', () => {
  let path = '/';
  const StickyAd = load('components/ads/sticky-ad.tsx', {
    '@/lib/ads-config': enabledConfig,
    'next/navigation': { usePathname: () => path },
    '@/components/ads/ad-slot': { default: ({ slot, showAds }) => React.createElement('div', { 'data-sticky-slot': slot, 'data-show': String(showAds) }) },
    '@/components/workspace/desktop-shell': { isDesktopWorkspace: p => p === '/' || p.startsWith('/ready-papers') },
  }).default;
  assert.match(renderToStaticMarkup(React.createElement(StickyAd, { showAds: true })), /qm-ad-sticky-bar/);
  assert.equal(renderToStaticMarkup(React.createElement(StickyAd, { showAds: false })), '');
  path = '/dashboard';
  assert.equal(renderToStaticMarkup(React.createElement(StickyAd, { showAds: true })), '');
});

test('guests and free members see ads; active package members do not', async () => {
  async function gate(userId, premium) {
    return load('lib/ads.ts', {
      '@/lib/premium': { getCurrentUserId: async () => userId, hasPremium: async () => premium },
    }).getShowAds();
  }
  assert.equal(await gate(null, false), true);
  assert.equal(await gate('free-user', false), true);
  assert.equal(await gate('package-user', true), false);
});

test('top slot is wired into workspace pages only', () => {
  let path = '/';
  const shell = load('components/workspace/desktop-shell.tsx', {
    'next/link': { default: ({ children, ...p }) => React.createElement('a', p, children) },
    'next/navigation': { usePathname: () => path },
    '@/components/theme-toggle': { default: () => React.createElement('button', { 'aria-label': 'theme' }) },
    '@/components/ads/ad-slot': { default: ({ slot, showAds }) => React.createElement('div', { 'data-test-ad': slot, 'data-show': String(showAds) }) },
  });
  const free = renderToStaticMarkup(React.createElement(shell.default, { showAds: true }, React.createElement('p', null, 'body')));
  assert.match(free, /data-test-ad="content-top"/);
  assert.match(free, /data-show="true"/);
  const premium = renderToStaticMarkup(React.createElement(shell.default, { showAds: false }, React.createElement('p', null, 'body')));
  assert.match(premium, /data-show="false"/);
  path = '/admin';
  const unrelated = renderToStaticMarkup(React.createElement(shell.default, { showAds: true }, React.createElement('p', null, 'original')));
  assert.doesNotMatch(unrelated, /data-test-ad/);
  assert.match(unrelated, /<p>original<\/p>/);
});

test('ad surfaces are screen-only and lift mobile navigation when sticky', () => {
  const css = fs.readFileSync('components/ads/ads.css', 'utf8');
  assert.match(css, /@media print[\s\S]*\.qm-ad-sticky-bar[\s\S]*display: none !important/);
  assert.match(css, /body\.qm-sticky-ad \.qm-bottom-nav\s*\{\s*bottom:/);
  assert.match(css, /body\.qm-sticky-ad \.ws-view-switch\s*\{\s*bottom:/);
  assert.match(css, /\[data-ad-slot="home-mid"\]\s*\{\s*min-height: 250px/);
});
