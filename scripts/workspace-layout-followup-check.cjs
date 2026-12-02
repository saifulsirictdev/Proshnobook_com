/* Read-only local layout checks. Editor marker fixture tests CSS only, not auth/data. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.route(/^https:\/\//, route => route.abort());
    await page.goto(process.env.WORKSPACE_CHECK_URL || 'http://127.0.0.1:3031', { waitUntil: 'networkidle', timeout: 120000 });
    for (const dark of [false, true]) {
      await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), dark);
      for (const width of [1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const cards = await page.locator('.ph-create-card').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, width: r.width }; }));
        assert.equal(cards.length, 3);
        assert.ok(cards.every(c => Math.abs(c.y - cards[0].y) < 1), `all three cards same row at ${width}`);
        assert.ok(cards[2].x > cards[1].x && cards[1].x > cards[0].x);
        assert.ok(cards[2].right <= width);
        assert.equal(await page.locator('.ph-create-online').getAttribute('href'), '/online-exams');
        assert.equal(await page.locator('.ws-sidebar').isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        // The actual studio already emits this marker. No private data is injected.
        await page.evaluate(() => { const marker = document.createElement('div'); marker.className = 'rp-studio'; marker.id = 'editor-layout-fixture'; document.querySelector('#workspace-content').appendChild(marker); });
        assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
        assert.equal(await page.locator('.ws-topbar .ws-icon-button').isVisible(), false);
        const bounds = await page.locator('.ws-main').boundingBox();
        assert.equal(bounds.x, 0);
        assert.equal(bounds.width, width);
        await page.locator('#editor-layout-fixture').evaluate(node => node.remove());
        assert.equal(await page.locator('.ws-sidebar').isVisible(), true);
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
    fs.mkdirSync('deliverables/desktop-workspace', { recursive: true });
    await page.screenshot({ path: 'deliverables/desktop-workspace/three-home-actions.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
    assert.equal(await page.locator('.ph-create-card').count(), 3);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    console.log('PASS: 3 homepage actions in one desktop row (1024/1280/1440/1920, light/dark), online-exam URL retained, editor marker hides sidebar and reclaims full width, removal restores sidebar, mobile intact. Editor scope tested with CSS marker fixture, not authenticated production data.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
