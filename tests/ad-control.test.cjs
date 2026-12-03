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

// runtime ad toggle — Setting টেবিলে JSON হিসেবে থাকে, অ্যাডমিন প্যানেল থেকে on/off
test('ad-control server actions follow the Setting-table pattern', () => {
  const src = fs.readFileSync('app/actions/ads-control.ts', 'utf8');
  assert.match(src, /"use server"/);
  assert.match(src, /export async function getAdToggles/);
  assert.match(src, /export async function saveAdToggles/);
  assert.match(src, /AD_TOGGLE_KEY = "ad_toggles"/);
  assert.match(src, /session\.user\.role !== "ADMIN"/);
  assert.match(src, /revalidatePath\("\/", "layout"\)/);
  // toggle keys cover every live ad surface
  assert.match(src, /contentTop/);
  assert.match(src, /sticky/);
  assert.match(src, /socialBar/);
  assert.match(src, /adWatch/);
});

test('admin ads page exposes per-ad toggle switches', () => {
  const src = fs.readFileSync('app/admin/ads/page.tsx', 'utf8');
  assert.match(src, /getAdToggles/);
  assert.match(src, /saveAdToggles/);
  assert.match(src, /type="checkbox"/);
  assert.match(src, /contentTop/);
  assert.match(src, /sticky/);
  assert.match(src, /socialBar/);
  assert.match(src, /adWatch/);
});

test('admin nav links to the ads control page', () => {
  const src = fs.readFileSync('components/admin-nav.tsx', 'utf8');
  assert.match(src, /\/admin\/ads/);
});

test('desktop-shell gates content-top ad on runtime toggle', () => {
  let path = '/';
  const shell = load('components/workspace/desktop-shell.tsx', {
    'next/link': { default: ({ children, ...p }) => React.createElement('a', p, children) },
    'next/navigation': { usePathname: () => path },
    '@/components/theme-toggle': { default: () => React.createElement('button', { 'aria-label': 'theme' }) },
    '@/components/ads/ad-slot': { default: ({ slot, showAds }) => React.createElement('div', { 'data-test-ad': slot, 'data-show': String(showAds) }) },
  });
  const body = React.createElement('p', null, 'body');
  // toggle off → ad slot receives showAds=false (real AdSlot renders null)
  const off = renderToStaticMarkup(React.createElement(shell.default, { showAds: true, adTopEnabled: false }, body));
  assert.match(off, /data-test-ad="content-top" data-show="false"/);
  // toggle on → ad renders for free users
  const on = renderToStaticMarkup(React.createElement(shell.default, { showAds: true, adTopEnabled: true }, body));
  assert.match(on, /data-test-ad="content-top"/);
  assert.match(on, /data-show="true"/);
});

test('sticky ad gates on the runtime sticky toggle', () => {
  let path = '/';
  const StickyAd = load('components/ads/sticky-ad.tsx', {
    'next/navigation': { usePathname: () => path },
    '@/components/ads/ad-slot': { default: ({ slot, showAds }) => React.createElement('div', { 'data-sticky-slot': slot, 'data-show': String(showAds) }) },
    '@/components/workspace/desktop-shell': { isDesktopWorkspace: p => p === '/' },
  }).default;
  assert.match(renderToStaticMarkup(React.createElement(StickyAd, { showAds: true, stickyEnabled: true })), /qm-ad-sticky-bar/);
  assert.equal(renderToStaticMarkup(React.createElement(StickyAd, { showAds: true, stickyEnabled: false })), '');
});

test('social bar gates on the runtime socialBar toggle', () => {
  const SocialBarAd = load('components/ads/social-bar-ad.tsx', {
    '@/lib/ads-config': { ADS_ENABLED: true, AD_SOCIAL_BAR_HTML: '<script src="x"></script>' },
  }).default;
  // SSR renders nothing (client-side injection), so we assert via source gating instead
  const src = fs.readFileSync('components/ads/social-bar-ad.tsx', 'utf8');
  assert.match(src, /socialBarEnabled/);
  assert.match(src, /ADS_ENABLED && showAds && socialBarEnabled/);
  // must not throw
  assert.doesNotThrow(() => renderToStaticMarkup(React.createElement(SocialBarAd, { showAds: true, socialBarEnabled: false })));
});

test('paid-builder-gate gates ad-watch on the runtime adWatch toggle', () => {
  const src = fs.readFileSync('components/paid-builder-gate.tsx', 'utf8');
  assert.match(src, /adWatchEnabled/);
  assert.match(src, /ADS_ENABLED &&/);
  assert.match(src, /adWatchEnabled &&/);
  assert.match(src, /!quote\.packageCovered && !quote\.admin/);
});

test('build page passes the adWatch toggle into the gate', () => {
  const src = fs.readFileSync('app/question-builder/build/page.tsx', 'utf8');
  assert.match(src, /getAdToggles/);
  assert.match(src, /adWatchEnabled=\{adToggles\.adWatch\}/);
});

test('layout fetches toggles and wires them to every ad consumer', () => {
  const src = fs.readFileSync('app/layout.tsx', 'utf8');
  assert.match(src, /getAdToggles/);
  assert.match(src, /adTopEnabled=\{adToggles\.contentTop\}/);
  assert.match(src, /stickyEnabled=\{adToggles\.sticky\}/);
  assert.match(src, /socialBarEnabled=\{adToggles\.socialBar\}/);
});
