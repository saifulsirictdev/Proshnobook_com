/* Public-route visual checks. Does not bypass auth or write to live storage. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.WORKSPACE_CHECK_URL || 'http://127.0.0.1:3030';
const out = 'deliverables/desktop-workspace';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/tmp/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light' });
  await context.addInitScript(() => localStorage.setItem('saifulsir_install_prompt_v1', '{"done":true}'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Remote font/analytics CDNs are not available in the sandbox.
  await page.route(/^https:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());
  for (const [path, name] of [['/', 'home'], ['/question-builder', 'database'], ['/ready-papers', 'pdf']]) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 120000 });
    assert.equal(response.status(), 200, path);
    await page.locator('.ws-sidebar').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.ws-sidebar [aria-current="page"]').count(), 1);
    assert.equal(await page.locator('.ws-sidebar [aria-current="page"]').getAttribute('href'), path);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, path + ' desktop overflow');
    await page.screenshot({ path: `${out}/${name}-light.png`, fullPage: true });
    await page.locator('.ws-topbar .qm-theme-toggle').click();
    await page.waitForFunction(() => localStorage.getItem('theme') === 'dark');
    assert.equal(await page.evaluate(() => localStorage.getItem('theme')), 'dark');
    await page.screenshot({ path: `${out}/${name}-dark.png`, fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('html').getAttribute('class').then(c => c.includes('dark')), true);
    await page.locator('.ws-topbar .qm-theme-toggle').click();
    for (const width of [390, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${path} overflow at ${width}`);
      if (width === 390) {
        assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
        assert.equal(await page.locator('.qm-site-header').isVisible(), true);
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  // Controls stay synchronized within a page, and explicit preferences sync across tabs.
  const other = await context.newPage();
  await other.goto(base + '/', { waitUntil: 'networkidle' });
  await other.locator('.ws-topbar .qm-theme-toggle').click();
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  assert.equal(await page.locator('.ws-topbar .qm-theme-toggle').getAttribute('aria-pressed'), 'true');
  await other.close();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'নেভিগেশন ছোট করুন' }).click();
  assert.equal(await page.locator('.ws-shell-compact').count(), 1);
  await page.getByRole('button', { name: 'নেভিগেশন বড় করুন' }).click();
  for (const width of [1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
  assert.equal(await page.locator('.ws-topbar').isVisible(), false);
  assert.equal(await page.locator('.qm-site-header').isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'mobile overflow');
  await page.screenshot({ path: `${out}/mobile-preserved.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.ws-sidebar').isVisible(), false);
  assert.equal(await page.locator('.ws-topbar').isVisible(), false);
  assert.equal(await page.locator('.ws-main').evaluate(e => getComputedStyle(e).marginLeft), '0px');
  assert.deepEqual(errors, [], 'client-side exceptions');
  const report = { publicRoutes: 3, themes: ['light', 'dark'], themePersists: true, crossTabThemeSync: true, sidebarCollapse: true, checkedWidths: [390, 1024, 1280, 1440, 1920], mobileChromePreserved: true, printChromeHidden: true, clientErrors: errors, limitations: ['No live database credentials used; library error/empty state is expected locally.', 'Authenticated question editing, PDF upload, payment and actual printing are not covered by these public-route checks.'] };
  fs.writeFileSync(`${out}/browser-check.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
