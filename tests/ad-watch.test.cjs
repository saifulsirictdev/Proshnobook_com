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

test('paper fingerprint is stable, order-independent, and per-selection', () => {
  const { paperFingerprint, adUnlockKey } = load('lib/ad-unlock.ts');
  assert.equal(paperFingerprint(['b', 'a']), paperFingerprint(['a', 'b']));
  assert.notEqual(paperFingerprint(['a', 'b']), paperFingerprint(['a', 'c']));
  assert.notEqual(paperFingerprint(['a']), paperFingerprint(['a', 'b']));
  assert.match(adUnlockKey(['a']), /^qb:ad-unlock:[0-9a-z]+$/);
});

test('ad unlock grant/check round-trips through sessionStorage', () => {
  const store = new Map();
  global.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    const { hasAdUnlock, grantAdUnlock } = load('lib/ad-unlock.ts');
    assert.equal(hasAdUnlock(['a', 'b']), false);
    grantAdUnlock(['a', 'b']);
    assert.equal(hasAdUnlock(['b', 'a']), true);
    assert.equal(hasAdUnlock(['a', 'c']), false);
  } finally {
    delete global.sessionStorage;
  }
});

test('popunder stays unavailable while ads are disabled', () => withEnv({ NEXT_PUBLIC_ADS_ENABLED: '0' }, () => {
  let opened = 0;
  global.window = { open: () => { opened++; return {}; } };
  try {
    const { openPopunder } = load('lib/ads-config.ts');
    assert.equal(openPopunder(), 'unavailable');
    assert.equal(opened, 0);
  } finally { delete global.window; }
}));

test('popunder opens the configured URL and reports popup blocks', () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_URL: 'https://ads.example.test/pop',
}, () => {
  const calls = [];
  global.window = { open: (url, target) => { calls.push([url, target]); return {}; } };
  try {
    const { openPopunder } = load('lib/ads-config.ts');
    assert.equal(openPopunder(), 'opened');
    assert.deepEqual(calls, [['https://ads.example.test/pop', '_blank']]);
  } finally { delete global.window; }

  global.window = { open: () => null };
  try {
    const { openPopunder } = load('lib/ads-config.ts');
    assert.equal(openPopunder(), 'blocked');
  } finally { delete global.window; }
}));

test('popunder script-src fallback injects a script tag', () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_SRC: 'https://ads.example.test/pop.js',
}, () => {
  const appended = [];
  global.window = { open: () => ({}) };
  global.document = {
    createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
    head: { appendChild: el => appended.push(el) },
  };
  try {
    const { openPopunder } = load('lib/ads-config.ts');
    assert.equal(openPopunder(), 'opened');
    assert.equal(appended.length, 1);
    assert.equal(appended[0].src, 'https://ads.example.test/pop.js');
    assert.equal(appended[0].attrs['data-cfasync'], 'false');
  } finally { delete global.window; delete global.document; }
}));

test('watch seconds default to 10 and clamp to 3–30', () => {
  assert.equal(withEnv({}, () => load('lib/ads-config.ts').AD_WATCH_SECONDS), 10);
  assert.equal(withEnv({ NEXT_PUBLIC_AD_WATCH_SECONDS: '100' }, () => load('lib/ads-config.ts').AD_WATCH_SECONDS), 30);
  assert.equal(withEnv({ NEXT_PUBLIC_AD_WATCH_SECONDS: '1' }, () => load('lib/ads-config.ts').AD_WATCH_SECONDS), 3);
  assert.equal(withEnv({ NEXT_PUBLIC_AD_WATCH_SECONDS: 'abc' }, () => load('lib/ads-config.ts').AD_WATCH_SECONDS), 10);
});

test('ad-watch view renders the start button before watching', () => {
  const AdWatch = load('components/ads/ad-watch.tsx', {
    '@/lib/ads-config': { AD_WATCH_SECONDS: 10, AD_LOAD_GRACE_MS: 6000, openPopunderWithHandle: async () => ({ ok: false, reason: 'unavailable' }) },
    '@/lib/ad-unlock': { grantAdUnlock: () => {} },
    '@/components/ads/ad-watch.css': {},
  }).default;
  const html = renderToStaticMarkup(React.createElement(AdWatch, { ids: ['a'], onUnlocked: () => {}, onBack: () => {} }));
  assert.match(html, /ad দেখে ফ্রি সেটআপ করুন/);
  assert.match(html, /ad দেখুন/);
  assert.doesNotMatch(html, /ad-watch-bar/);
});

test('openPopunderWithHandle returns window handle for url mode', async () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_URL: 'https://ads.example.test/pop',
}, async () => {
  const fakeWin = { addEventListener: () => {}, removeEventListener: () => {} };
  global.window = { open: () => fakeWin };
  try {
    const { openPopunderWithHandle } = load('lib/ads-config.ts');
    const r = await openPopunderWithHandle();
    assert.equal(r.ok, true);
    assert.equal(r.via, 'url');
    assert.equal(r.win, fakeWin);
  } finally { delete global.window; }
}));

test('openPopunderWithHandle reports blocked when popup is blocked', async () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_URL: 'https://ads.example.test/pop',
}, async () => {
  global.window = { open: () => null };
  try {
    const { openPopunderWithHandle } = load('lib/ads-config.ts');
    const r = await openPopunderWithHandle();
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'blocked');
  } finally { delete global.window; }
}));

test('openPopunderWithHandle captures script-opened window and restores window.open', async () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_SRC: 'https://ads.example.test/pop.js',
}, async () => {
  const fakeWin = { addEventListener: () => {}, removeEventListener: () => {} };
  const originalOpen = () => fakeWin;
  const appended = [];
  global.window = { open: originalOpen };
  global.document = {
    createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
    head: { appendChild: el => appended.push(el) },
  };
  try {
    const { openPopunderWithHandle } = load('lib/ads-config.ts');
    const p = openPopunderWithHandle(1000);
    // Simulate the injected script calling window.open
    const result = global.window.open('https://ad.example.test/x');
    result && (global.window.open = originalOpen);
    const r = await p;
    assert.equal(r.ok, true);
    assert.equal(r.via, 'script');
    assert.equal(r.win, fakeWin);
    assert.equal(appended.length, 1);
    // window.open restored to original after settle
    assert.equal(global.window.open, originalOpen);
  } finally { delete global.window; delete global.document; }
}));

test('openPopunderWithHandle times out when script never opens a window', async () => withEnv({
  NEXT_PUBLIC_ADS_ENABLED: '1',
  NEXT_PUBLIC_AD_POPUNDER_SRC: 'https://ads.example.test/pop.js',
}, async () => {
  global.window = { open: () => null };
  global.document = {
    createElement: () => ({ attrs: {}, setAttribute() {} }),
    head: { appendChild: () => {} },
  };
  try {
    const { openPopunderWithHandle } = load('lib/ads-config.ts');
    const r = await openPopunderWithHandle(20);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'timeout');
  } finally { delete global.window; delete global.document; }
}));

test('openPopunderWithHandle is unavailable while ads are disabled', async () => withEnv({ NEXT_PUBLIC_ADS_ENABLED: '0' }, async () => {
  global.window = { open: () => ({}) };
  try {
    const { openPopunderWithHandle } = load('lib/ads-config.ts');
    const r = await openPopunderWithHandle();
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'unavailable');
  } finally { delete global.window; }
}));

test('builder gate offers package or ad-watch to free users and skips when unlocked', () => {
  const gate = fs.readFileSync('components/paid-builder-gate.tsx', 'utf8');
  assert.match(gate, /hasAdUnlock\(raw\)/);
  assert.match(gate, /ad দেখুন — ফ্রি/);
  assert.match(gate, /প্যাকেজ কিনুন/);
  assert.match(gate, /!quote\.packageCovered && !quote\.admin/);
  assert.match(gate, /<AdWatch/);
  assert.match(gate, /onUnlocked=\{\(\) => setAllowed\(true\)\}/);
});
