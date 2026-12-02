/* Mobile viewport opt-in regression. Uses local public routes only. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const base = process.env.WORKSPACE_CHECK_URL || 'http://127.0.0.1:3030';
    await page.route(/^https:\/\//, route => route.abort());
    await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
    const original = await page.locator('meta[name="viewport"]').first().getAttribute('content');
    await page.getByRole('button', { name: 'Desktop view দেখুন' }).click();
    await page.waitForFunction(() => matchMedia('(min-width: 1024px)').matches);
    assert.equal(await page.locator('.ws-sidebar').isVisible(), true);
    assert.equal(await page.locator('.qm-site-header').isVisible(), false);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => matchMedia('(min-width: 1024px)').matches);
    assert.equal(await page.getByRole('button', { name: 'Mobile view-তে ফিরুন' }).isVisible(), true);
    await page.locator('.ws-sidebar a[href="/ready-papers"]').click();
    await page.waitForURL('**/ready-papers');
    assert.equal(await page.locator('meta[name="viewport"]').first().getAttribute('content'), 'width=1280');
    await page.waitForFunction(() => matchMedia('(min-width: 1024px)').matches);
    await page.locator('.ws-sidebar').waitFor({ state: 'visible' });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.ws-view-switch').isVisible(), false);
    assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
    await page.emulateMedia({ media: 'screen' });
    await page.locator('.ws-sidebar').waitFor({ state: 'visible' });
    fs.mkdirSync('deliverables/desktop-workspace', { recursive: true });
    await page.screenshot({ path: 'deliverables/desktop-workspace/mobile-desktop-view.png' });
    await page.getByRole('button', { name: 'Mobile view-তে ফিরুন' }).click();
    await page.waitForFunction(() => innerWidth < 1024);
    assert.equal(await page.locator('meta[name="viewport"]').first().getAttribute('content'), original);
    assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Desktop view দেখুন' }).isVisible(), true);
    await page.getByRole('button', { name: 'Desktop view দেখুন' }).click();
    await page.waitForFunction(() => matchMedia('(min-width: 1024px)').matches);
    await page.locator('.ws-sidebar a[href="/question-paper-guide"]').click();
    await page.waitForURL('**/question-paper-guide');
    await page.waitForFunction(() => innerWidth < 1024);
    assert.equal(await page.locator('meta[name="viewport"]').first().getAttribute('content'), original);
    console.log('PASS: mobile opt-in, 1280px viewport, sidebar, reload, navigation, print hiding, return to mobile, route cleanup');
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
