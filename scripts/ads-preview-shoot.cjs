/* Local free-user ad preview only (NEXT_PUBLIC_ADS_ENABLED=1 dev server). */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.ADS_PREVIEW_URL || 'http://localhost:3031';
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    fs.mkdirSync('deliverables/ads-structure', { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('saifulsir_install_prompt_v1', JSON.stringify({ done: true })); } catch {} });
    const page = await ctx.newPage();
    await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 120000 });
    await page.waitForSelector('.qm-ad[data-ad-slot="content-top"]', { timeout: 30000 });
    await page.waitForSelector('.qm-ad-sticky-bar', { timeout: 30000 });
    await page.waitForFunction(() => document.body.classList.contains('qm-sticky-ad'), null, { timeout: 30000 });
    assert.equal(await page.locator('.qm-bottom-nav').evaluate(n => getComputedStyle(n).bottom).then(v => parseInt(v) >= 72), true);
    await page.screenshot({ path: 'deliverables/ads-structure/mobile-top.png' });
    await page.locator('.qm-ad[data-ad-slot="home-mid"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'deliverables/ads-structure/mobile-mid.png' });
    // Print media must hide every ad surface.
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.qm-ad').first().isVisible().catch(() => false), false);
    await page.emulateMedia({ media: 'screen' });
    await ctx.close();

    const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await dctx.addInitScript(() => { try { localStorage.setItem('saifulsir_install_prompt_v1', JSON.stringify({ done: true })); } catch {} });
    const desk = await dctx.newPage();
    await desk.goto(base + '/', { waitUntil: 'networkidle', timeout: 120000 });
    await desk.waitForSelector('.qm-ad[data-ad-slot="content-top"]', { timeout: 30000 });
    await desk.waitForSelector('.qm-ad-sticky-bar', { timeout: 30000 });
    await desk.screenshot({ path: 'deliverables/ads-structure/desktop-top.png' });
    console.log('PASS: free-user preview shows content-top + home-mid + sticky bar; body.qm-sticky-ad lifts bottom nav (>=72px); print hides ads; desktop shot captured.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
