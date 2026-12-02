/** Manual release verification. Anonymous GET only; no secrets, writes or PDF downloads. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const ORIGIN = 'https://proshnobook.com';
async function get(path, limit = 2_000_000) {
  const response = await fetch(ORIGIN + path, {redirect: 'error', signal: AbortSignal.timeout(55000)});
  const reader = response.body.getReader(); const parts = []; let size = 0;
  try {
    for (;;) { const {done, value} = await reader.read(); if (done) break; size += value.length; assert.ok(size <= limit, 'bounded response'); parts.push(Buffer.from(value)); }
  } finally { await reader.cancel(); }
  return {response, bytes: Buffer.concat(parts)};
}
function jpegSize(bytes) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8, 'JPEG signature');
  for (let i = 2; i + 8 < bytes.length;) {
    assert.equal(bytes[i++], 255); let marker = bytes[i++];
    while (marker === 255) marker = bytes[i++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(i); assert.ok(length >= 2);
    if ([0xc0,0xc1,0xc2].includes(marker)) return {width: bytes.readUInt16BE(i + 5), height: bytes.readUInt16BE(i + 3)};
    i += length;
  }
  throw Error('JPEG dimensions missing');
}
async function main() {
  await fs.mkdir('.cache/pdf-cover-production', {recursive: true});
  const {response, bytes} = await get('/'); assert.equal(response.status, 200);
  const paths = [...new Set(bytes.toString().match(/\/api\/ready-papers\/[a-f0-9-]{36}\/cover/g) || [])];
  assert.ok(paths.length > 0, 'deployed home contains cover routes');
  const covers = [];
  for (const [index, path] of paths.slice(0, 3).entries()) {
    const {response, bytes} = await get(path, 1_000_000);
    console.log(JSON.stringify({path, status: response.status, type: response.headers.get('content-type'), size: bytes.length}));
    assert.equal(response.status, 200, 'real published PDF cover succeeds');
    assert.match(response.headers.get('content-type') || '', /^image\/jpeg/);
    const dimensions = jpegSize(bytes); assert.ok(dimensions.width > 0 && dimensions.width <= 480 && dimensions.height > 0 && dimensions.height <= 680);
    await fs.writeFile(`.cache/pdf-cover-production/cover-${index + 1}.jpg`, bytes);
    covers.push({path, bytes: bytes.length, ...dimensions});
  }
  const invalid = await get('/api/ready-papers/not-a-paper/cover');
  assert.equal(invalid.response.status, 404); assert.equal(invalid.bytes.length, 0);
  const browserChecks = [];
  if (process.env.CHROMIUM_EXECUTABLE_PATH) {
    const {chromium} = require('playwright-core');
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox']});
    try {
      for (const width of [390, 1366, 1568]) {
        const page = await browser.newPage({viewport: {width, height: 1000}}), errors = [], pdfRequests = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => { if (/\.pdf(?:\?|$)|pdf\.worker|pdf\.min\.mjs/i.test(request.url())) pdfRequests.push(request.url()); });
        await page.goto(ORIGIN, {waitUntil: 'domcontentloaded'});
        await page.locator('.rp-book-library').scrollIntoViewIfNeeded();
        await page.waitForFunction(() => [...document.querySelectorAll('.rp-book-cover img')].slice(0, 2).every(i => i.complete && i.naturalWidth > 0), null, {timeout: 55000});
        const metrics = await page.evaluate(() => {
          const grid = document.querySelector('.rp-book-library');
          const workspace = document.querySelector('.ws-shell');
          const scope = workspace || document.body;
          return {workspace: !!workspace, gridWidth: grid.getBoundingClientRect().width, gap: parseFloat(getComputedStyle(grid).columnGap), columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length, overflow: document.documentElement.scrollWidth > innerWidth, loaded: [...document.querySelectorAll('.rp-book-cover img')].filter(i => i.complete && i.naturalWidth > 0).length, typeScale: getComputedStyle(scope).getPropertyValue('--qm-desktop-type-scale').trim(), minimumType: getComputedStyle(scope).getPropertyValue('--qm-desktop-min-type').trim()};
        });
        console.log(JSON.stringify({width, metrics}));
        if (metrics.workspace) {
          // Approved sidebar consumes real space; cards use a 248px minimum
          // rather than the superseded full-window five-column reference.
          const expected = width < 1024 ? 2 : Math.max(1, Math.floor((metrics.gridWidth + metrics.gap + 1) / (248 + metrics.gap)));
          assert.equal(metrics.columns, expected, 'approved workspace card density');
          assert.equal(metrics.typeScale, '1', 'workspace-local typography');
          assert.equal(metrics.minimumType, '0px', 'workspace-local type floor');
        } else {
          // Retain the legacy baseline for non-workspace deployments/rollback.
          assert.equal(metrics.columns, width === 390 ? 2 : width >= 1440 ? 5 : 4);
          assert.equal(metrics.typeScale, width >= 1024 ? '0.9' : '1', 'deployed reference typography');
          assert.equal(metrics.minimumType, width >= 1024 ? '12px' : '0px', 'mobile/desktop type floors');
        }
        assert.equal(metrics.overflow, false); assert.deepEqual(errors, []); assert.deepEqual(pdfRequests, []);
        await page.screenshot({path: `.cache/pdf-cover-production/live-${width}.png`});
        browserChecks.push({width, ...metrics, errors, pdfRequests}); await page.close();
      }
    } finally { await browser.close(); }
  }
  const result = {ok: true, origin: ORIGIN, publishedCards: paths.length, covers, browserChecks, anonymousGetOnly: true};
  await fs.writeFile('.cache/pdf-cover-production/result.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
}
if (require.main === module) main().catch(error => {console.error(error); process.exitCode = 1;});
module.exports = {jpegSize};
