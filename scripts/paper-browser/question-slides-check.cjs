/** Real database builder and new export UI; network/payment/auth doubles only.
 * No production database, wallets or bank writes. Tests actual PPTX/DOCX downloads. */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../.."),
  out = path.join(root, ".cache/question-slides-browser"),
  tools =
    "/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules";
fs.mkdirSync(out, { recursive: true });
const fixtures = [
  {
    id: "slide-mcq",
    text: "নিচের কোনটি ভেক্টর রাশি? $\\frac{1}{2}$",
    type: "MCQ",
    category: "SSC",
    subject: "পদার্থবিজ্ঞান",
    topic: "গতি",
    correct: "B",
    options: { A: "সময়", B: "সরণ", C: "দ্রুতি", D: "ভর" },
    explanation: "সরণের মান ও দিক দুটিই আছে।",
  },
  {
    id: "slide-graph",
    text: "গ্রাফটি দেখে সঠিক উত্তর বেছে নাও।\n![বেগ–সময় লেখচিত্র](https://proshnobook.com/question-bank/ssc-physics-ch5-v1/slide-fixture.svg)",
    type: "MCQ",
    category: "SSC",
    subject: "পদার্থবিজ্ঞান",
    topic: "গতি",
    correct: "A",
    options: { A: "সমত্বরণ", B: "স্থির", C: "মন্দন", D: "কোনোটিই নয়" },
    explanation: "সময় বাড়ার সঙ্গে বেগ বাড়ছে।",
  },
  {
    id: "slide-cq",
    text: "একটি গাড়ি স্থির অবস্থা থেকে চলতে শুরু করল।",
    stimulus: "একটি গাড়ি স্থির অবস্থা থেকে চলতে শুরু করল।",
    type: "CQ",
    category: "SSC",
    subject: "পদার্থবিজ্ঞান",
    topic: "গতি",
    correct: "",
    options: { stimulus: "একটি গাড়ি স্থির অবস্থা থেকে চলতে শুরু করল।" },
    subQuestions: {
      k: "ত্বরণ কী?",
      kh: "বেগ ও দ্রুতির পার্থক্য লেখো।",
      g: "বেগ নির্ণয় করো।",
      gh: "লেখচিত্রের তাৎপর্য বিশ্লেষণ করো।",
    },
    answers: { k: "বেগ পরিবর্তনের হার।" },
  },
  {
    id: "slide-short",
    text: "নিউটনের দ্বিতীয় সূত্রটি লেখো।",
    type: "SHORT",
    category: "SSC",
    subject: "পদার্থবিজ্ঞান",
    topic: "বল",
    correct: "",
    options: {},
    explanation: "বল = ভর × ত্বরণ।",
  },
];
const mockActions = `export async function listPaperHeaders(){return {ok:true,items:[]};}export async function savePaperHeader(){return {ok:true};}export async function loadEnglishPaper(){return {};}
export async function checkPurchasedPaperAccess(){window.accessChecks++;return {ok:window.authorized,error:'মক অনুমতি নেই'};}export async function checkQuestionAccess(){window.accessChecks++;return {ok:window.authorized,error:'মক অনুমতি নেই'};}
export async function quoteQuestions(){return {ok:true,total:0,balance:2000,counts:{MCQ:2,SHORT:1,CQ:1},admin:false,canAfford:true};}export async function purchaseQuestions(){return {ok:true};}`;
(async () => {
  fs.writeFileSync(
    path.join(out, "entry.jsx"),
    `import React from 'react';import{createRoot}from'react-dom/client';import Builder from '${root}/components/qb-builder';import{defaults}from'${root}/lib/paper-builder';import '${root}/components/desktop-polish.css';
window.authorized=true;window.accessChecks=0;window.printCalls=0;window.print=()=>window.printCalls++;const items=${JSON.stringify(fixtures)};window.fixtures=items;if(!localStorage.getItem('qb:selected'))localStorage.setItem('qb:selected',JSON.stringify(items.map(q=>q.id)));const nativeFetch=window.fetch.bind(window);window.fetch=(url,init)=>url==='/api/qb/questions'?Promise.resolve(Response.json({items})):nativeFetch(url,init);createRoot(document.getElementById('root')).render(<Builder/>);`,
  );
  await require(path.join(tools, "esbuild")).build({
    entryPoints: [path.join(out, "entry.jsx")],
    bundle: true,
    outfile: path.join(out, "app.js"),
    jsx: "automatic",
    alias: { "@": root },
    nodePaths: [path.join(root, "node_modules")],
    loader: { ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
    plugins: [
      {
        name: "mocks",
        setup(b) {
          b.onResolve({ filter: /^@\/app\/actions\// }, (a) => ({
            path: a.path,
            namespace: "actions",
          }));
          b.onLoad({ filter: /.*/, namespace: "actions" }, () => ({
            contents: mockActions,
          }));
          b.onResolve({ filter: /^next\/link$/ }, (a) => ({
            path: a.path,
            namespace: "link",
          }));
          b.onLoad({ filter: /.*/, namespace: "link" }, () => ({
            contents:
              'import React from "react";export default function Link({href,children,...p}){return <a href={href} {...p}>{children}</a>}',
            loader: "jsx",
            resolveDir: root,
          }));
        },
      },
    ],
  });
  require("node:child_process").execFileSync(
    path.join(root, "node_modules/.bin/tailwindcss"),
    [
      "-i",
      path.join(root, "app/globals.css"),
      "-o",
      path.join(out, "global.css"),
      "--content",
      path.join(root, "components/**/*.{tsx,css}"),
      "--minify",
    ],
    { stdio: "pipe" },
  );
  const html =
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><style>:root{--font-en:Tinos;--font-bn:QmPaperKalpurush;--qk-body:QmPaperKalpurush;--qk-head:QmPaperKalpurush}@font-face{font-family:Tinos;src:url(/fonts/Tinos-Regular.ttf)}body{margin:0;background:#f5f7fb}</style><body><main class="qm-app" style="padding:16px"><div id="root"></div></main><script src="/app.js"></script></body></html>';
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://local");
    if (u.pathname.endsWith("slide-fixture.svg")) {
      res.setHeader("Content-Type", "image/svg+xml");
      return res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="230" viewBox="0 0 360 230"><rect width="360" height="230" fill="white"/><path d="M35 15V195H335M35 195L280 35" stroke="#183247" stroke-width="3" fill="none"/><text x="10" y="20" font-size="16">v</text><text x="325" y="220" font-size="16">t</text></svg>',
      );
    }
    let file;
    if (u.pathname.startsWith("/fonts/"))
      file = path.join(root, "public/fonts", path.basename(u.pathname));
    else if (u.pathname.startsWith("/vendor/ocr/"))
      file = path.join(root, "public/vendor/ocr", path.basename(u.pathname));
    else if (["/app.js", "/app.css", "/global.css"].includes(u.pathname))
      file = path.join(out, u.pathname.slice(1));
    if (file && fs.existsSync(file)) {
      res.setHeader(
        "Content-Type",
        file.endsWith(".js")
          ? "text/javascript"
          : file.endsWith(".css")
            ? "text/css"
            : file.endsWith(".ttf")
              ? "font/ttf"
              : "font/woff2",
      );
      return res.end(fs.readFileSync(file));
    }
    if (u.pathname.startsWith("/fonts/") || u.pathname.startsWith("/vendor/")) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader("Content-Type", "text/html");
    res.end(html);
  });
  await new Promise((r) => server.listen(0, "0.0.0.0", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = require(path.join(tools, "playwright-core"));
  const browser = await chromium.launch({
    executablePath: "/tmp/chromium",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const results = [],
    errors = [];
  async function proof(page, name) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(out, name + ".png"),
      fullPage: true,
    });
    if (await page.locator(".qe-preview-width [data-slide-canvas]").count())
      await page
        .locator(".qe-preview-width [data-slide-canvas]")
        .screenshot({ path: path.join(out, name + "-canvas.png") });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 2,
      ),
      false,
      "page overflow " + name,
    );
    assert.equal(
      await page
        .locator(".qe-dialog")
        .last()
        .evaluate((el) => el.scrollWidth > el.clientWidth + 2),
      false,
      "dialog overflow " + name,
    );
  }
  async function choices(page) {
    await page.getByRole("button", { name: "ডাউনলোড", exact: true }).click();
    await page
      .getByRole("dialog", { name: "কোন ফরম্যাটে ডাউনলোড করবেন?" })
      .waitFor();
  }
  async function enter(page) {
    await choices(page);
    await page.getByRole("button", { name: /^স্লাইড PowerPoint/ }).click();
    await page
      .getByRole("heading", { name: "স্লাইডের সেটিংস", exact: true })
      .waitFor();
  }
  try {
    for (const width of [390, 768, 1440]) {
      const ctx = await browser.newContext({
          viewport: { width, height: 960 },
        }),
        page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route(
        "https://proshnobook.com/question-bank/**",
        async (route) => {
          const r = await page.request.get(
            base + new URL(route.request().url()).pathname,
          );
          await route.fulfill({ response: r });
        },
      );
      await page.goto(base + "/question-builder/create");
      await page.locator("#paper .paper-sheet").first().waitFor();
      await choices(page);
      await proof(page, `download-options-${width}`);
      await page.getByRole("button", { name: /^PDF A4/ }).click();
      await page.waitForFunction(() => window.printCalls === 1);
      assert.equal(await page.locator(".qe-dialog").count(), 0);
      await enter(page);
      await page
        .getByLabel("প্রেজেন্টেশনের নাম", { exact: true })
        .fill("পদার্থবিজ্ঞান ক্লাস স্লাইড");
      await page
        .getByLabel("হেডার (প্রতি স্লাইডের উপরে)")
        .fill("আমাদের বিদ্যালয়");
      await page
        .getByLabel("ফুটার (প্রতি স্লাইডের নিচে)")
        .fill("শিক্ষকের ক্লাস");
      await page.getByRole("button", { name: /চকবোর্ড \(গ্রাফসহ\)/ }).click();
      await proof(page, `slide-design-${width}`);
      await page
        .getByRole("button", { name: "ডিজাইন শেষ, রিভিউ দেখুন" })
        .click();
      await page.locator(".qe-preview-width [data-slide-canvas]").waitFor();
      await proof(page, `slide-preview-${width}`);
      assert.equal(
        await page.locator(".qe-preview-width .qe-slide-correct").count(),
        0,
      );
      const text = page.locator(".qe-preview-width [data-slide-block=text]");
      await text.click();
      await page
        .getByRole("dialog", { name: "শুধু এই স্লাইডের লেখা সম্পাদনা" })
        .getByRole("textbox")
        .fill("নিচের কোনটি ভেক্টর রাশি? সম্পাদিত $\\frac{1}{2}$");
      await page.getByRole("button", { name: "পরিবর্তন রাখুন" }).click();
      await page.getByText("সম্পাদিত", { exact: false }).first().waitFor();
      await text.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowRight");
      await page
        .getByRole("button", { name: "এর পরে ফাঁকা স্লাইড", exact: false })
        .click();
      await page
        .getByRole("button", { name: "এই ফাঁকা স্লাইড সরান" })
        .waitFor();
      await page.getByRole("button", { name: "এই ফাঁকা স্লাইড সরান" }).click();
      await page.getByRole("button", { name: "পরের →", exact: true }).click();
      await page
        .locator(".qe-preview-width [data-slide-block=image] img")
        .waitFor();
      await proof(page, `slide-figure-${width}`);
      await page.locator(".qe-preview-width [data-slide-block=image]").focus();
      await page.keyboard.press("ArrowRight");
      if (width === 1440) {
        const image = page.locator(
          ".qe-preview-width [data-slide-block=image]",
        );
        const old = parseFloat(await image.evaluate((el) => el.style.width));
        const handle = page.getByRole("button", {
          name: "চিত্রের মাপ টেনে বদলান",
        });
        await handle.scrollIntoViewIfNeeded();
        const rect = await handle.boundingBox();
        await page.mouse.move(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        );
        await page.mouse.down();
        await page.mouse.move(
          rect.x + rect.width / 2 + 20,
          rect.y + rect.height / 2,
          { steps: 6 },
        );
        await page.mouse.up();
        assert.ok(
          parseFloat(await image.evaluate((el) => el.style.width)) > old,
          "corner resize must change actual image width",
        );
        await page.getByText("শুধু এই স্লাইডের লোগো", { exact: true }).click();
        await page
          .getByLabel("এই স্লাইডের লোগোর ছবি", { exact: true })
          .setInputFiles({
            name: "logo.png",
            mimeType: "image/png",
            buffer: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=",
              "base64",
            ),
          });
        await page.locator(".qe-preview-width .qe-slide-logo").waitFor();
        await page
          .getByRole("button", { name: "এই স্লাইডের লোগো সরান" })
          .click();
        assert.equal(
          await page.locator(".qe-preview-width .qe-slide-logo").count(),
          0,
        );
      }
      if (width === 1440) {
        const d = page.waitForEvent("download", { timeout: 90000 });
        await page
          .getByRole("button", { name: "স্লাইড (PPTX) ডাউনলোড", exact: true })
          .click();
        await (await d).saveAs(path.join(out, "classroom-slides.pptx"));
        await page.getByText("PPTX ডাউনলোড হয়েছে।", { exact: true }).waitFor();
        assert.ok((await page.evaluate(() => window.accessChecks)) >= 3);
      }
      await page
        .getByRole("button", { name: "ডাউনলোড উইন্ডো বন্ধ করুন" })
        .click();
      await page
        .getByRole("dialog", { name: "কোন ফরম্যাটে ডাউনলোড করবেন?" })
        .waitFor();
      if (width === 1440) {
        const d = page.waitForEvent("download", { timeout: 90000 });
        await page.getByRole("button", { name: /^DOCX/ }).click();
        await page.waitForFunction(
          () =>
            document.querySelector("[role=alert]") ||
            document.body.innerText.includes("Word ফাইল ডাউনলোড হয়েছে।"),
        );
        assert.deepEqual(
          await page.locator("[role=alert]").allTextContents(),
          [],
        );
        await (await d).saveAs(path.join(out, "question-paper.docx"));
        await page
          .getByText("Word ফাইল ডাউনলোড হয়েছে।", { exact: true })
          .waitFor();
      }
      await page
        .getByRole("button", { name: "ডাউনলোড উইন্ডো বন্ধ করুন" })
        .click();
      await page.reload();
      await page.locator("#paper .paper-sheet").first().waitFor();
      await enter(page);
      assert.equal(
        await page
          .getByLabel("প্রেজেন্টেশনের নাম", { exact: true })
          .inputValue(),
        "পদার্থবিজ্ঞান ক্লাস স্লাইড",
      );
      await page
        .getByRole("button", { name: "ডিজাইন শেষ, রিভিউ দেখুন" })
        .click();
      assert.match(
        await page.locator(".qe-preview-width").innerText(),
        /সম্পাদিত/,
      );
      await page.getByRole("button", { name: "ডিজাইন বদলান" }).click();
      await page
        .getByRole("group", { name: "প্রতিটি প্রশ্নের পরে আলাদা উত্তর স্লাইড" })
        .getByRole("button", { name: "হ্যাঁ", exact: true })
        .click();
      await page
        .getByRole("button", { name: "ডিজাইন শেষ, রিভিউ দেখুন" })
        .click();
      await page.getByRole("button", { name: "পরের →", exact: true }).click();
      assert.match(
        await page.locator(".qe-preview-width").innerText(),
        /উত্তর/,
      );
      await proof(page, `slide-answer-${width}`);
      await ctx.close();
      results.push({
        width,
        passed: true,
        flow:
          "PDF chooser/settings/themes/text editing/keyboard move/figure/blank/restore/answer slide" +
          (width === 1440 ? "/actual PPTX+DOCX downloads" : ""),
      });
    }
    // Fresh server authorization on PPTX download, not only when opening its preview.
    const ctx = await browser.newContext({
        viewport: { width: 390, height: 960 },
      }),
      page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(
      "https://proshnobook.com/question-bank/**",
      async (route) => {
        const r = await page.request.get(
          base + new URL(route.request().url()).pathname,
        );
        await route.fulfill({ response: r });
      },
    );
    await page.goto(base);
    await page.locator("#paper .paper-sheet").first().waitFor();
    await enter(page);
    await page.getByRole("button", { name: "ডিজাইন শেষ, রিভিউ দেখুন" }).click();
    await page.evaluate(() => (window.authorized = false));
    await page.getByRole("button", { name: "স্লাইড (PPTX) ডাউনলোড" }).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "ডাউনলোডের অনুমতি যাচাই হয়নি" })
      .waitFor();
    await proof(page, "slide-access-denied-390");
    await ctx.close();
    results.push({
      width: 390,
      flow: "fresh paid-access denial",
      passed: true,
    });
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify(
        { results, errors, productionWrites: false, realWalletCharges: false },
        null,
        2,
      ),
    );
    console.log(JSON.stringify({ results, errors }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
