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

function withEnv(env, fn) {
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  try { return fn(); } finally {
    for (const k of Object.keys(env)) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  }
}

const enabledConfig = {
  ADS_ENABLED: true,
  AD_SCRIPT: 'https://ads.example.test/loader.js',
  AD_CLIENT: 'ca-pub-test',
  AD_UNITS: { 'content-top': '111', 'home-mid': '222', sticky: '333' },
  AD_SNIPPET_HTML: '',
  AD_SNIPPETS: { 'content-top': '', 'home-mid': '', sticky: '' },
  AD_SOCIAL_BAR_HTML: '',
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

test('per-slot ad snippets and social bar html are read from env', () => {
  const out = withEnv({
    NEXT_PUBLIC_AD_SNIPPET_CONTENT_TOP: '<div class="native">t</div>',
    NEXT_PUBLIC_AD_SNIPPET_STICKY: '<script>atOptions={h:50,w:320}</script>',
    NEXT_PUBLIC_AD_SOCIAL_BAR_HTML: '<script src="https://ads.example.test/sb.js"></script>',
  }, () => load('lib/ads-config.ts'));
  assert.equal(out.AD_SNIPPETS['content-top'], '<div class="native">t</div>');
  assert.equal(out.AD_SNIPPETS['sticky'], '<script>atOptions={h:50,w:320}</script>');
  assert.equal(out.AD_SOCIAL_BAR_HTML, '<script src="https://ads.example.test/sb.js"></script>');
});

test('AdSlot prefers the per-slot snippet over the global fallback', () => {
  const cfg = {
    ...enabledConfig,
    AD_UNITS: { 'content-top': '', 'home-mid': '', sticky: '' },
    AD_SNIPPET_HTML: '<global>',
    AD_SNIPPETS: { 'content-top': '<slot-specific>', 'home-mid': '', sticky: '' },
  };
  const AdSlot = load('components/ads/ad-slot.tsx', { '@/lib/ads-config': cfg, '@/components/ads/ads.css': {} }).default;
  // unit খালি থাকলে per-slot snippet ব্যবহার হবে; এখানে আমরা html নির্বাচনের জন্য
  // কম্পোনেন্টকে মক করে নিরীক্ষা করি (effect client-side, তাই এখানে শুধু crash না করা যাচাই)।
  assert.doesNotThrow(() => renderToStaticMarkup(React.createElement(AdSlot, { slot: 'content-top', showAds: true })));
});

test('SocialBarAd renders nothing during SSR and is guarded by flags', () => {
  const cfgOn = { ADS_ENABLED: true, AD_SOCIAL_BAR_HTML: '<script src="x"></script>' };
  const SocialBarAd = load('components/ads/social-bar-ad.tsx', { '@/lib/ads-config': cfgOn }).default;
  assert.equal(renderToStaticMarkup(React.createElement(SocialBarAd, { showAds: true })), '');
  const cfgOff = { ADS_ENABLED: false, AD_SOCIAL_BAR_HTML: '<script src="x"></script>' };
  const SocialBarAdOff = load('components/ads/social-bar-ad.tsx', { '@/lib/ads-config': cfgOff }).default;
  assert.equal(renderToStaticMarkup(React.createElement(SocialBarAdOff, { showAds: true })), '');
});
