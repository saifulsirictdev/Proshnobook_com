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
import {wordLayoutFromPaper} from '${root}/lib/question-word-layout';window.testWordLayout=wordLayoutFromPaper;window.authorized=true;window.accessChecks=0;window.printCalls=0;window.print=()=>window.printCalls++;const items=${JSON.stringify(fixtures)};window.fixtures=items;if(!localStorage.getItem('qb:selected'))localStorage.setItem('qb:selected',JSON.stringify(items.map(q=>q.id)));const nativeFetch=window.fetch.bind(window);window.fetch=(url,init)=>url==='/api/qb/questions'?Promise.resolve(Response.json({items})):nativeFetch(url,init);createRoot(document.getElementById('root')).render(<Builder/>);`,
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
  const hash = (buffer) =>
    require("node:crypto").createHash("sha256").update(buffer).digest("hex");
  const results = [],
    errors = [];
  async function proof(page, name) {
    await page.evaluate(() => document.fonts.ready);
    const inClass = await page.locator(".qe-class-dialog").count();
    if (inClass) {
      // Playwright screenshot helpers restore the context's original viewport,
      // undoing a fullscreen device-rotation override. Capture its actual metrics.
      const session = await page.context().newCDPSession(page);
      const shot = await session.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      fs.writeFileSync(
        path.join(out, name + ".png"),
        Buffer.from(shot.data, "base64"),
      );
      await session.detach();
    } else {
      await page.screenshot({
        path: path.join(out, name + ".png"),
        fullPage: true,
      });
      if (await page.locator(".qe-preview-width [data-slide-canvas]").count())
        await page
          .locator(".qe-preview-width [data-slide-canvas]")
          .screenshot({ path: path.join(out, name + "-canvas.png") });
    }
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
    for (const width of process.env.SLIDE_BROWSER_WIDTHS
      ? process.env.SLIDE_BROWSER_WIDTHS.split(",").map(Number)
      : [390, 768, 1440]) {
      const ctx = await browser.newContext({
          viewport: { width, height: 960 },
          hasTouch: width === 390,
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
      const textPosition = await text.getAttribute("style");
      async function ink(tool, x1, y1, x2, y2) {
        await page.getByRole("button", { name: tool, exact: true }).click();
        const surface = page.getByRole("application", {
          name: "ইন্টার‌্যাক্টিভ লেখার বোর্ড",
        });
        await surface.scrollIntoViewIfNeeded();
        const r = await surface.boundingBox();
        await page.mouse.move(r.x + r.width * x1, r.y + r.height * y1);
        await page.mouse.down();
        await page.mouse.move(r.x + r.width * x2, r.y + r.height * y2, {
          steps: 8,
        });
        await page.mouse.up();
      }
      const inkCount = () =>
        page.locator(".qe-preview-width [data-board-mark]").count();
      await ink("কলম", 0.1, 0.63, 0.23, 0.68);
      assert.equal(await inkCount(), 1);
      assert.equal(await text.getAttribute("style"), textPosition);
      for (const [i, tool] of [
        "হাইলাইটার",
        "সরলরেখা",
        "তীর",
        "বৃত্ত",
        "আয়তক্ষেত্র",
      ].entries())
        await ink(tool, 0.32 + i * 0.09, 0.65, 0.38 + i * 0.09, 0.77);
      assert.equal(await inkCount(), 6);
      await page
        .getByRole("button", { name: "বোর্ড Undo", exact: true })
        .click();
      assert.equal(await inkCount(), 5);
      await page
        .getByRole("button", { name: "বোর্ড Redo", exact: true })
        .click();
      assert.equal(await inkCount(), 6);
      await ink("ইরেজার", 0.14, 0.65, 0.2, 0.67);
      assert.ok((await inkCount()) < 6);
      await page
        .getByRole("button", { name: "বোর্ড Undo", exact: true })
        .click();
      assert.equal(await inkCount(), 6);
      await page
        .getByRole("button", { name: "আঁকা মুছুন", exact: true })
        .click();
      await page
        .getByRole("dialog", { name: "এই স্লাইডের আঁকা মুছবেন?" })
        .getByRole("button", { name: "বাতিল", exact: true })
        .click();
      assert.equal(await inkCount(), 6);
      await page
        .getByRole("button", { name: "আঁকা মুছুন", exact: true })
        .click();
      await page
        .getByRole("button", { name: "হ্যাঁ, আঁকা মুছুন", exact: true })
        .click();
      assert.equal(await inkCount(), 0);
      await page
        .getByRole("button", { name: "বোর্ড Undo", exact: true })
        .click();
      assert.equal(await inkCount(), 6);
      await ink("টেক্সট বক্স", 0.1, 0.84, 0.1, 0.84);
      await page
        .getByRole("dialog", { name: "বোর্ডে টেক্সট লিখুন" })
        .getByRole("textbox")
        .fill("বল = ভর × ত্বরণ");
      await page
        .getByRole("button", { name: "বোর্ডে রাখুন", exact: true })
        .click();
      assert.equal(await inkCount(), 7);
      if (width === 390) {
        await page.getByRole("button", { name: "কলম", exact: true }).click();
        const touch = page.getByRole("application", {
          name: "ইন্টার‌্যাক্টিভ লেখার বোর্ড",
        });
        await touch.scrollIntoViewIfNeeded();
        const r = await touch.boundingBox();
        await page.touchscreen.tap(r.x + r.width * 0.85, r.y + r.height * 0.85);
        assert.equal(await inkCount(), 8);
      }
      const savedInk = await inkCount();
      const stage = page.locator(".qe-preview-width [data-slide-canvas]");
      async function fittedBoard() {
        await page.waitForFunction(() => {
          const el = document.querySelector(
            ".qe-class-dialog .qe-preview-width [data-slide-canvas]",
          );
          if (!el) return false;
          const r = el.getBoundingClientRect();
          const scale = Math.min(
            innerWidth / el.offsetWidth,
            innerHeight / el.offsetHeight,
          );
          return (
            Math.abs(r.width - el.offsetWidth * scale) < 2 &&
            Math.abs(r.height - el.offsetHeight * scale) < 2 &&
            Math.abs(r.x - (innerWidth - r.width) / 2) < 2 &&
            Math.abs(r.y - (innerHeight - r.height) / 2) < 2
          );
        });
        return stage.boundingBox();
      }
      await page
        .getByRole("button", { name: "পূর্ণস্ক্রিন ক্লাস", exact: true })
        .click();
      await page.locator(".qe-class-dialog").waitFor();
      await page.waitForFunction(
        () => document.fullscreenElement === document.documentElement,
      );
      assert.equal(
        await page.evaluate(() => document.fullscreenElement.tagName),
        "HTML",
        "activation requests real fullscreen on the valid document root, not a modal dialog",
      );
      const device = await ctx.newCDPSession(page);
      // Window-manager resizing is forbidden during real Chromium fullscreen;
      // device metrics emulate phone rotation without leaving fullscreen.
      async function rotate(viewport) {
        await device.send("Emulation.setDeviceMetricsOverride", {
          ...viewport,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await page.waitForFunction(
          (v) => innerWidth === v.width && innerHeight === v.height,
          viewport,
        );
      }
      for (const viewport of [
        { width, height: 960 },
        { width: 960, height: 390 },
        { width: 390, height: 844 },
        { width: 1024, height: 768 },
      ]) {
        await rotate(viewport);
        const before = await fittedBoard();
        assert.equal(
          await page.locator(".qe-board-tool-row").count(),
          0,
          "class tools start collapsed",
        );
        for (let repeat = 0; repeat < 2; repeat++) {
          await page
            .getByRole("button", { name: "টুল দেখান", exact: true })
            .click();
          const after = await fittedBoard();
          for (const key of ["x", "y", "width", "height"])
            assert.ok(
              Math.abs(before[key] - after[key]) < 1,
              "tools cannot reflow the board",
            );
          const row = await page
            .locator(".qe-board-tool-fields")
            .evaluate((el) => {
              const rects = [...el.children].map((e) =>
                e.getBoundingClientRect(),
              );
              return {
                tops: rects.map((r) => r.top),
                bottoms: rects.map((r) => r.bottom),
              };
            });
          assert.ok(
            Math.max(...row.tops) < Math.min(...row.bottoms),
            "all tools must share one horizontal row",
          );
          // The final tool must remain reachable by horizontal scrolling on phones.
          await page
            .getByRole("button", { name: "আঁকা মুছুন", exact: true })
            .scrollIntoViewIfNeeded();
          if (repeat === 0)
            await proof(
              page,
              `class-tools-${width}-${viewport.width}x${viewport.height}`,
            );
          await page
            .getByRole("button", { name: "টুল গুটান", exact: true })
            .click();
        }
        await page
          .getByRole("button", { name: "টুল দেখান", exact: true })
          .click();
        await ink("কলম", 0.12, 0.42, 0.22, 0.45);
        assert.equal(
          await inkCount(),
          savedInk + 1,
          "rotated drawing still maps pointer coordinates",
        );
        assert.equal(
          await text.getAttribute("style"),
          textPosition,
          "rotated ink never moves question text",
        );
        await page
          .getByRole("button", { name: "বোর্ড Undo", exact: true })
          .click();
        assert.equal(await inkCount(), savedInk);
        await page
          .getByRole("button", { name: "টুল গুটান", exact: true })
          .click();
        await proof(
          page,
          `class-fit-${width}-${viewport.width}x${viewport.height}`,
        );
      }
      await rotate({ width, height: 960 });
      await fittedBoard();
      await page.getByRole("button", { name: "পরের →", exact: true }).click();
      assert.equal(await inkCount(), 0);
      await page.getByRole("button", { name: "← আগের", exact: true }).click();
      assert.equal(
        await inkCount(),
        savedInk,
        "rotation/navigation must retain per-slide ink",
      );
      await proof(page, `teaching-board-${width}`);
      // Browser/Escape exit must return to review too.
      await page.evaluate(() => document.exitFullscreen());
      await page.locator(".qe-class-dialog").waitFor({ state: "detached" });
      await device.send("Emulation.clearDeviceMetricsOverride");
      await device.detach();
      await page.setViewportSize({ width, height: 960 });
      // Denied Fullscreen API must still produce the exact same fitted fallback.
      await page.evaluate(() => {
        window.savedFullscreen = document.documentElement.requestFullscreen;
        document.documentElement.requestFullscreen = () =>
          Promise.reject(new Error("Fullscreen denied"));
      });
      await page
        .getByRole("button", { name: "পূর্ণস্ক্রিন ক্লাস", exact: true })
        .click();
      await fittedBoard();
      assert.equal(
        await page.evaluate(() => !!document.fullscreenElement),
        false,
      );
      await page.setViewportSize({ width: 844, height: 390 });
      await fittedBoard();
      await page
        .getByRole("button", { name: "টুল দেখান", exact: true })
        .click();
      await fittedBoard();
      await proof(page, `class-fallback-landscape-${width}`);
      await page
        .getByRole("button", { name: "ক্লাস মোড বন্ধ", exact: true })
        .click();
      await page.locator(".qe-class-dialog").waitFor({ state: "detached" });
      await page.evaluate(() => {
        document.documentElement.requestFullscreen = window.savedFullscreen;
      });
      await page.setViewportSize({ width, height: 960 });
      await page.getByRole("button", { name: "পরের →", exact: true }).click();
      assert.equal(await inkCount(), 0);
      await page.getByRole("button", { name: "← আগের", exact: true }).click();
      assert.equal(await inkCount(), width === 390 ? 8 : 7);
      await page
        .getByRole("button", { name: "স্লাইড সম্পাদনা", exact: true })
        .click();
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
        await page
          .getByLabel("PPTX-এ বোর্ডের লেখা–আঁকা রাখুন", { exact: true })
          .uncheck();
        const noInk = page.waitForEvent("download", { timeout: 90000 });
        await page
          .getByRole("button", { name: "স্লাইড (PPTX) ডাউনলোড", exact: true })
          .click();
        await (
          await noInk
        ).saveAs(path.join(out, "classroom-slides-no-ink.pptx"));
        const Zip = require(path.join(root, "node_modules/jszip"));
        const withInk = await Zip.loadAsync(
            fs.readFileSync(path.join(out, "classroom-slides.pptx")),
          ),
          withoutInk = await Zip.loadAsync(
            fs.readFileSync(path.join(out, "classroom-slides-no-ink.pptx")),
          );
        assert.notEqual(
          hash(await withInk.file("ppt/media/image1.png").async("nodebuffer")),
          hash(
            await withoutInk.file("ppt/media/image1.png").async("nodebuffer"),
          ),
          "ink export switch must change real PPTX image",
        );
        assert.equal(
          hash(await withInk.file("ppt/media/image2.png").async("nodebuffer")),
          hash(
            await withoutInk.file("ppt/media/image2.png").async("nodebuffer"),
          ),
          "other slide without ink stays identical",
        );
        await page
          .getByLabel("PPTX-এ বোর্ডের লেখা–আঁকা রাখুন", { exact: true })
          .check();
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
        const Zip = require(path.join(root, "node_modules/jszip")),
          doc = await Zip.loadAsync(
            fs.readFileSync(path.join(out, "question-paper.docx")),
          ),
          docXml = await doc.file("word/document.xml").async("string");
        assert.match(docXml, /w:txbxContent/);
        assert.ok(
          docXml.includes("পদার্থবিজ্ঞান") &&
            docXml.includes("প্রশ্নবুক.কম উচ্চ বিদ্যালয় ও কলেজ"),
          "print header must survive DOCX",
        );
        assert.match(docXml, /সময়|সময়/);
        assert.match(docXml, /পূর্ণমান/);
        assert.ok(doc.file("word/fonts/font1.odttf"));
        for (const scenario of [
          { name: "two-column", w: 794, h: 1123, cols: 2 },
          { name: "landscape-three-column", w: 1123, h: 794, cols: 3 },
        ]) {
          const bytes = await page.evaluate(async (scenario) => {
            const root = document.createElement("div");
            root.style.cssText = "position:fixed;left:-20000px;top:0";
            for (let i = 0; i < 2; i++) {
              const sheet = document.createElement("div");
              sheet.className = "paper-sheet";
              sheet.style.cssText = `box-sizing:border-box;width:${scenario.w}px;min-height:${scenario.h}px;padding:40px;font-family:QmPaperKalpurush;font-size:16px;line-height:1.4;background:white`;
              sheet.innerHTML =
                '<div class="default-header-editor"><div data-noprint><button>সম্পাদনা করুন</button></div><div class="default-header-print-only" style="display:none"><h2 style="text-align:center">আমাদের বিদ্যালয়</h2><p style="text-align:center">নির্বাচিত পরীক্ষার হেডার</p></div></div>';
              const body = document.createElement("div");
              body.style.cssText = `display:grid;grid-template-columns:repeat(${scenario.cols},1fr);gap:24px`;
              for (let c = 0; c < scenario.cols; c++) {
                const col = document.createElement("div");
                col.className = "paper-column";
                col.innerHTML = `<p>কলাম ${c + 1}: প্রশ্নের প্রথম লাইন</p><p>শিক্ষকের সম্পাদিত প্রশ্ন ও উত্তর</p><table style="border-collapse:collapse;width:100%"><tr><td style="border:1px solid black">দিন</td><td style="border:1px solid black">মান</td></tr><tr><td style="border:1px solid black">১</td><td style="border:1px solid black">২</td></tr></table>`;
                body.append(col);
              }
              sheet.append(body);
              root.append(sheet);
            }
            document.body.append(root);
            try {
              const blob = await window.testWordLayout(
                root,
                "বিন্যাস পরীক্ষা",
                () => {},
              );
              return Array.from(new Uint8Array(await blob.arrayBuffer()));
            } finally {
              root.remove();
            }
          }, scenario);
          fs.writeFileSync(
            path.join(out, `layout-${scenario.name}.docx`),
            Buffer.from(bytes),
          );
          const zip = await Zip.loadAsync(Buffer.from(bytes)),
            xml = await zip.file("word/document.xml").async("string");
          assert.match(xml, /আমাদের বিদ্যালয়/);
          assert.doesNotMatch(xml, /সম্পাদনা করুন/);
          assert.equal((xml.match(/<wp:anchor /g) || []).length, 2);
          assert.match(
            xml,
            new RegExp(`w:w="${scenario.w * 15}" w:h="${scenario.h * 15}"`),
          );
        }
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
      assert.equal(
        await page.locator(".qe-preview-width [data-board-mark]").count(),
        width === 390 ? 8 : 7,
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
          "PDF chooser/settings/themes/text editing/keyboard move/ink+shapes+text+touch/undo+redo+erase+clear/fullscreen/figure/blank/restore/answer slide" +
          (width === 1440 ? "/actual inked PPTX+layout DOCX downloads" : ""),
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
