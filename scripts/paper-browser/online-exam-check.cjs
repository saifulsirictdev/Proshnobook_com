/** Real online-exam React components + real HTTP handlers/services, with an in-memory
 * Prisma/auth double. Exercises no production database, accounts, cookies or bank writes. */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../.."),
  out = path.join(root, ".cache/online-exam-browser");
fs.mkdirSync(out, { recursive: true });
const h = require("../../tests/helpers/online-exam.cjs"),
  route = require("../../app/api/online-exams/route.ts"),
  { NextRequest } = require("next/server");
const tools =
  "/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules";
(async () => {
  fs.writeFileSync(
    path.join(out, "entry.jsx"),
    `import React from 'react';import{createRoot}from'react-dom/client';import Teacher from '${root}/components/online-exam/teacher';import Student from '${root}/components/online-exam/student';import{ExamWelcome}from'${root}/components/online-exam/shared';import Home from '${root}/components/home/pdf-library-home';import {readyPaperCatalog} from '${root}/lib/ready-paper-catalog';import '${root}/components/online-exam/online-exam.css';import '${root}/components/home/pdf-library-home.css';import '${root}/components/ready-papers/ready.css';const p=location.pathname.split('/');createRoot(document.getElementById('root')).render(p[1]==='join'?<Student code={p[2]}/>:p[1]==='welcome'?<ExamWelcome/>:p[1]==='home'?<Home papers={[]} catalog={readyPaperCatalog} initial={{q:'',grade:'',subject:'',kind:'',year:''}}/>:<Teacher create={p[2]==='new'} code={p[2]!=='new'?p[2]:undefined}/>);`,
  );
  await require(path.join(tools, "esbuild")).build({
    entryPoints: [path.join(out, "entry.jsx")],
    bundle: true,
    outfile: path.join(out, "app.js"),
    jsx: "automatic",
    alias: { "@": root },
    nodePaths: [path.join(root, "node_modules")],
    loader: { ".woff2": "dataurl" },
    plugins: [
      {
        name: "link",
        setup(b) {
          b.onResolve({ filter: /^next\/link$/ }, (a) => ({
            path: a.path,
            namespace: "link",
          }));
          b.onLoad({ filter: /.*/, namespace: "link" }, () => ({
            contents:
              'import React from "react";export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}',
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
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/katex.css"><style>:root{--qm-bangla:QmPaperKalpurush;--font-bn:QmPaperKalpurush;--qk-head:QmPaperKalpurush;--qk-body:QmPaperKalpurush;--font-en:serif;--qm-latin:serif}body{font-family:QmPaperKalpurush,serif;margin:0;background:#f5f7fb}a{color:inherit}*{box-sizing:border-box}</style><body class="qm-app"><header class="qm-site-header" style="padding:16px 28px;border-bottom:1px solid #e1e7ef;background:white"><b style="color:#183247;font:700 22px QmPaperKalpurush">প্রশ্নবুক.কম</b></header><div id="root"></div><script src="/app.js"></script></body></html>';
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, "http://local");
      if (u.pathname === "/api/online-exams") {
        const chunks = [];
        for await (const b of req) chunks.push(b);
        const url = `http://${req.headers.host}${req.url}`;
        const n = new NextRequest(url, {
          method: req.method,
          headers: req.headers,
          ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
        });
        const response = await route[req.method](n);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        return res.end(Buffer.from(await response.arrayBuffer()));
      }
      let file;
      if (
        u.pathname === "/app.js" ||
        u.pathname === "/app.css" ||
        u.pathname === "/global.css"
      )
        file = path.join(out, u.pathname.slice(1));
      else if (u.pathname === "/katex.css")
        file = path.join(root, "node_modules/katex/dist/katex.min.css");
      else if (u.pathname.startsWith("/fonts/"))
        file = path.join(root, "public/fonts", path.basename(u.pathname));
      if (file) {
        res.setHeader(
          "Content-Type",
          file.endsWith(".js")
            ? "text/javascript"
            : file.endsWith(".css")
              ? "text/css"
              : "font/woff2",
        );
        return res.end(fs.readFileSync(file));
      }
      res.setHeader("Content-Type", "text/html");
      res.end(html);
    } catch (err) {
      console.error(err);
      res.writeHead(500);
      res.end("Harness error");
    }
  });
  await new Promise((r) => server.listen(0, "0.0.0.0", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = require(path.join(tools, "playwright-core")),
    browser = await chromium.launch({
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
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    );
    assert.equal(overflow, false, `Overflow: ${name}`);
  }
  try {
    for (const width of [390, 768, 1440]) {
      h.reset();
      const ctx = await browser.newContext({
          viewport: { width, height: 920 },
        }),
        page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(base + "/home");
      await page.locator(".ph-create-online").waitFor();
      assert.equal(await page.locator(".ph-create-card").count(), 3);
      await proof(page, `homepage-${width}`);
      await page.locator(".ph-create-online").click();
      await page
        .getByRole("heading", { name: "এখানে এখনো কোনো পরীক্ষা নেই" })
        .waitFor();
      await proof(page, `dashboard-empty-${width}`);
      await page.goto(base + "/welcome");
      await page.locator(".oe-welcome").waitFor();
      await proof(page, `welcome-${width}`);
      await page.goto(base + "/online-exams/new");
      await page.getByRole("button", { name: "Class 8" }).click();
      await proof(page, `wizard-class-${width}`);
      await page.getByRole("button", { name: "পরের ধাপ" }).click();
      await page.getByRole("button", { name: "গণিত" }).click();
      await page.getByRole("button", { name: "পরের ধাপ" }).click();
      await page.getByRole("button", { name: "সংখ্যা", exact: false }).click();
      await proof(page, `wizard-topics-${width}`);
      await page.getByRole("button", { name: "পরের ধাপ" }).click();
      await page.getByLabel("বহুনির্বাচনি প্রশ্ন (MCQ)").fill("5");
      await page.getByLabel("প্রতি শিক্ষার্থী যত মিনিট পাবে").fill("5");
      await proof(page, `wizard-settings-${width}`);
      await page
        .getByLabel("সবার জন্য শুরুর সময় (ঐচ্ছিক)")
        .fill("2027-12-01T12:30");
      await page.getByRole("button", { name: "পরের ধাপ" }).click();
      await page
        .getByRole("heading", { name: "পরীক্ষার সারসংক্ষেপ" })
        .waitFor();
      await page.getByRole("button", { name: "পেছনে", exact: true }).click();
      assert.equal(
        await page.getByLabel("সবার জন্য শুরুর সময় (ঐচ্ছিক)").inputValue(),
        "2027-12-01T12:30",
      );
      await page.getByLabel("সবার জন্য শুরুর সময় (ঐচ্ছিক)").fill("");
      await page.getByRole("button", { name: "পরের ধাপ" }).click();
      await page.getByLabel("পরীক্ষার নাম").fill("সাপ্তাহিক গণিত মূল্যায়ন");
      await proof(page, `wizard-review-${width}`);
      await page
        .getByRole("button", { name: "খসড়া ও প্রিভিউ তৈরি করুন" })
        .click();
      await page.waitForURL(/online-exams\/[A-Z2-9]{8}$/);
      await page
        .getByRole("heading", { name: "প্রশ্নপত্রের প্রিভিউ" })
        .waitFor();
      const code = page.url().split("/").pop();
      await proof(page, `teacher-draft-${width}`);
      await page
        .getByRole("button", { name: "সময় ও নিয়ম", exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByLabel("প্রতি শিক্ষার্থীর সময় (মিনিট)")
        .fill("6");
      await proof(page, `draft-settings-edit-${width}`);
      await page.getByRole("button", { name: "সেটিংস সেভ করুন" }).click();
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await page
        .getByRole("button", { name: "সময় ও নিয়ম", exact: true })
        .click();
      assert.equal(
        await page
          .getByRole("dialog")
          .getByLabel("প্রতি শিক্ষার্থীর সময় (মিনিট)")
          .inputValue(),
        "6",
      );
      await page
        .getByRole("dialog")
        .getByLabel("প্রতি শিক্ষার্থীর সময় (মিনিট)")
        .fill("99");
      await page
        .getByRole("button", { name: "বাতিল করুন", exact: true })
        .click();
      await page.reload();
      await page
        .getByRole("heading", { name: "প্রশ্নপত্রের প্রিভিউ" })
        .waitFor();
      const old = await page.locator(".oe-question-stem").first().innerText();
      await page.getByRole("button", { name: "বদলান" }).first().click();
      await page.waitForFunction(
        (t) => document.querySelector(".oe-question-stem")?.textContent !== t,
        old,
      );
      await page.getByRole("button", { name: "বাদ দিন" }).last().click();
      await page.waitForFunction(
        () => document.querySelectorAll(".oe-question").length === 4,
      );
      assert.equal(
        [...h.settings.keys()].some((k) => k.startsWith("wallet:")),
        false,
      );
      if (width === 390) {
        h.settings.set(
          "wallet:account:teacher-one",
          JSON.stringify({ balance: 0, bonus: 0 }),
        );
        await page.getByRole("button", { name: "পরীক্ষা প্রকাশ করুন" }).click();
        await page
          .getByRole("dialog")
          .getByText("ব্যালেন্স পর্যাপ্ত নয়।", { exact: false })
          .waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "টাকা কেটে প্রকাশ করুন" })
            .isDisabled(),
          true,
        );
        await proof(page, `publish-insufficient-balance-${width}`);
        await page.keyboard.press("Escape");
        assert.equal(
          JSON.parse(h.settings.get(`oe:v1:exam:${code}`)).status,
          "DRAFT",
        );
        h.settings.set(
          "wallet:account:teacher-one",
          JSON.stringify({ balance: 2000, bonus: 2000 }),
        );
      }
      await page.getByRole("button", { name: "পরীক্ষা প্রকাশ করুন" }).click();
      await page.getByRole("dialog").waitFor();
      await page.getByText("এখন কাটা হবে:", { exact: false }).waitFor();
      assert.ok(
        await page
          .getByRole("dialog")
          .evaluate((el) => el.contains(document.activeElement)),
      );
      assert.match(
        await page.getByRole("region", { name: "প্রকাশের খরচ" }).innerText(),
        /এখন কাটা হবে: ৳0.80/,
      );
      await proof(page, `publish-price-confirm-${width}`);
      await page.keyboard.press("Escape");
      assert.equal(await page.getByRole("dialog").count(), 0);
      assert.equal(
        JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
        2000,
      );
      assert.equal(
        [...h.settings.keys()].filter((k) => k.startsWith("wallet:ledger:"))
          .length,
        0,
      );
      await page.getByRole("button", { name: "পরীক্ষা প্রকাশ করুন" }).click();
      await page.getByRole("button", { name: "টাকা কেটে প্রকাশ করুন" }).click();
      await page.locator(".oe-share").waitFor();
      assert.equal(
        JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
        1920,
      );
      assert.equal(
        [...h.settings.keys()].filter((k) => k.startsWith("wallet:ledger:"))
          .length,
        1,
      );
      await page
        .getByText("প্রকাশের সময় কাটা হয়েছে: ৳0.80।", { exact: false })
        .waitFor();
      await proof(page, `teacher-share-${width}`);
      const studentCtx = await browser.newContext({
          viewport: { width, height: 920 },
        }),
        student = await studentCtx.newPage();
      student.on("pageerror", (e) => errors.push(e.message));
      await student.goto(`${base}/join/${code}`);
      await student
        .getByRole("heading", { name: "কে পরীক্ষা দিচ্ছে?" })
        .waitFor();
      await proof(student, `student-identity-${width}`);
      await student.locator("input[name=name]").fill("রাহিম উদ্দিন");
      await student.locator("input[name=roll]").fill("১২");
      await student.getByRole("button", { name: "পরের ধাপ" }).click();
      await student
        .getByRole("button", { name: "পরীক্ষা শুরু করুন" })
        .waitFor();
      await proof(student, `student-instructions-${width}`);
      await student.getByRole("button", { name: "পরীক্ষা শুরু করুন" }).click();
      await student.getByRole("radiogroup").waitFor();
      await proof(student, `student-exam-${width}`);
      if (width === 390) {
        await student.route("**/api/online-exams", (r) =>
          r.request().method() === "POST" &&
          r.request().postDataJSON()?.action === "save"
            ? r.abort()
            : r.continue(),
        );
        await student.getByRole("radio").first().click();
        await student.getByRole("alert").waitFor();
        await proof(student, "student-network-warning-390");
        await student.unroute("**/api/online-exams");
      }
      await student.getByRole("radio").first().click();
      await student
        .getByRole("button", { name: "পরে দেখব", exact: true })
        .click();
      await student.getByText("সব উত্তর সেভ হয়েছে", { exact: true }).waitFor();
      await student.reload();
      await student.getByRole("radio").first().waitFor();
      assert.equal(
        await student.getByRole("radio").first().getAttribute("aria-checked"),
        "true",
      );
      await student.getByRole("button", { name: "পরের", exact: true }).click();
      await student.getByRole("radio").nth(1).click();
      await student.getByText("সব উত্তর সেভ হয়েছে", { exact: true }).waitFor();
      await student
        .getByRole("button", { name: "জমা দিন", exact: true })
        .click();
      await student.getByRole("dialog").waitFor();
      await proof(student, `student-submit-${width}`);
      await student
        .getByRole("button", { name: "জমা দাও", exact: true })
        .click();
      await student
        .getByRole("heading", { name: "তোমার পরীক্ষা জমা হয়েছে" })
        .waitFor();
      await proof(student, `student-waiting-${width}`);
      assert.equal(await student.locator(".oe-score").count(), 0);
      const stale = await studentCtx.newPage();
      await stale.goto(`${base}/join/${code}`);
      await stale.getByRole("button", { name: "অবস্থা দেখুন" }).waitFor();
      // An older successful GET must not undo an intentional same-tab switch.
      let releaseRead, markRead;
      const holdRead = new Promise((r) => (releaseRead = r)),
        readCaptured = new Promise((r) => (markRead = r));
      await student.route(
        "**/api/online-exams?mode=guest*",
        async (r) => {
          const response = await r.fetch();
          markRead();
          await holdRead;
          await r.fulfill({ response });
        },
        { times: 1 },
      );
      await student.getByRole("button", { name: "অবস্থা দেখুন" }).click();
      await readCaptured;
      await student
        .getByRole("button", { name: "এই ফোনে অন্য শিক্ষার্থী", exact: true })
        .click();
      await student
        .getByRole("heading", { name: "কে পরীক্ষা দিচ্ছে?" })
        .waitFor();
      const oldReadDone = student.waitForResponse(
        (r) => r.request().method() === "GET" && r.url().includes("mode=guest"),
      );
      releaseRead();
      await oldReadDone;
      await student.waitForTimeout(150);
      assert.equal(
        await student
          .getByRole("heading", { name: "এই ট্যাবের শিক্ষার্থী বদলেছে" })
          .count(),
        0,
      );
      await proof(student, `shared-phone-entry-${width}`);
      await stale.getByRole("button", { name: "অবস্থা দেখুন" }).click();
      await stale
        .getByRole("heading", { name: "এই ট্যাবের শিক্ষার্থী বদলেছে" })
        .waitFor();
      await proof(stale, `shared-phone-stale-tab-${width}`);
      await stale.close();
      await student.locator("input[name=name]").fill("করিম উদ্দিন");
      await student.locator("input[name=roll]").fill("১৩");
      await student.getByRole("button", { name: "পরের ধাপ" }).click();
      await student.getByRole("button", { name: "পরীক্ষা শুরু করুন" }).click();
      await student.getByRole("radiogroup").waitFor();
      assert.equal(
        await student.getByRole("radio", { checked: true }).count(),
        0,
      );
      await student.getByRole("radio").nth(2).click();
      await student.getByText("সব উত্তর সেভ হয়েছে", { exact: true }).waitFor();
      await student
        .getByRole("button", { name: "জমা দিন", exact: true })
        .click();
      await student
        .getByRole("button", { name: "জমা দাও", exact: true })
        .click();
      await student
        .getByRole("heading", { name: "তোমার পরীক্ষা জমা হয়েছে" })
        .waitFor();
      await student.getByRole("button", { name: /রাহিম উদ্দিন.*12/ }).click();
      await student
        .getByText("রাহিম উদ্দিন · রোল: 12", { exact: true })
        .waitFor();
      await proof(student, `shared-phone-resume-${width}`);
      await page.reload();
      await page.locator(".oe-table tbody tr").first().waitFor();
      await proof(page, `teacher-results-open-${width}`);
      await page.getByRole("button", { name: "পরীক্ষা বন্ধ করুন" }).click();
      await page.getByRole("button", { name: "নিশ্চিত করুন" }).click();
      await page.locator(".oe-status.oe-closed").waitFor();
      await student.getByRole("button", { name: "অবস্থা দেখুন" }).click();
      await student.locator(".oe-score").waitFor();
      await proof(student, `student-results-${width}`);
      await proof(page, `teacher-results-closed-${width}`);
      await page
        .getByRole("button", { name: "খাতা দেখুন", exact: true })
        .first()
        .click();
      await page.locator(".oe-participant-review").waitFor();
      await proof(page, `teacher-answer-sheet-${width}`);
      await page
        .locator(".oe-participant-review")
        .getByRole("button", { name: "বন্ধ করুন" })
        .click();
      if (width === 1440) {
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "CSV", exact: true }).click();
        await (await download).saveAs(path.join(out, "teacher-results.csv"));
      }
      if (width === 1440) {
        await page.emulateMedia({ media: "print" });
        assert.equal(
          await page
            .locator(".oe-root")
            .evaluate((el) => getComputedStyle(el).visibility),
          "visible",
        );
        await page.pdf({
          path: path.join(out, "teacher-results.pdf"),
          format: "A4",
          printBackground: true,
        });
        await page.screenshot({
          path: path.join(out, "teacher-print.png"),
          fullPage: true,
        });
      }
      await page.goto(base + "/online-exams");
      await page
        .getByRole("heading", { name: "সাপ্তাহিক গণিত মূল্যায়ন" })
        .waitFor();
      await proof(page, `dashboard-populated-${width}`);
      assert.equal(
        JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
        1920,
      );
      assert.equal(
        [...h.settings.keys()].filter((k) => k.startsWith("wallet:ledger:"))
          .length,
        1,
      );
      results.push({
        width,
        flow: "create/edit-settings/cancel/exchange/remove/price-quote/free-cancel/wallet-debit-once/publish/QR/guest-join/start/save/reload/flag/submit/shared-phone/new-student/old-result/stale-tab-guard/hidden-result/close/result/rank/report",
        passed: true,
      });
      await studentCtx.close();
      await ctx.close();
    }
    // A changed wallet quote requires fresh consent, not a hidden price change.
    h.reset();
    const paidDraft = await h.service.createTeacherExam("teacher-one", h.setup);
    const billingCtx = await browser.newContext({
        viewport: { width: 390, height: 920 },
      }),
      billingPage = await billingCtx.newPage();
    billingPage.on("pageerror", (e) => errors.push(e.message));
    await billingPage.goto(`${base}/online-exams/${paidDraft.code}`);
    await billingPage
      .getByRole("button", { name: "পরীক্ষা প্রকাশ করুন" })
      .click();
    await billingPage.getByText("এখন কাটা হবে:", { exact: false }).waitFor();
    h.settings.set(
      `wallet:question:teacher-one:${paidDraft.questions[0].id}`,
      JSON.stringify({ amount: 20 }),
    );
    await billingPage
      .getByRole("button", { name: "টাকা কেটে প্রকাশ করুন" })
      .click();
    await billingPage
      .getByRole("dialog")
      .getByText("মূল্য বদলেছে বা নিশ্চিত করা হয়নি।", { exact: false })
      .waitFor();
    assert.equal(
      JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
      2000,
    );
    assert.equal(
      [...h.settings.keys()].filter((k) => k.startsWith("wallet:ledger:"))
        .length,
      0,
    );
    await proof(billingPage, "publish-stale-price-390");
    await billingPage
      .getByRole("button", { name: "আবার মূল্য দেখুন", exact: true })
      .click();
    await billingPage
      .getByText("এখন কাটা হবে: ৳0.80", { exact: false })
      .waitFor();
    await billingPage
      .getByRole("button", { name: "টাকা কেটে প্রকাশ করুন" })
      .click();
    await billingPage.locator(".oe-share").waitFor();
    assert.equal(
      JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
      1920,
    );
    await billingCtx.close();
    results.push({
      width: 390,
      flow: "changed-price/no-debit/requote/confirmed-publication",
      passed: true,
    });
    h.reset();
    h.packages.push({
      id: "approved-active-package",
      userId: "teacher-one",
      status: "APPROVED",
      expiresAt: new Date(Date.now() + 60000),
    });
    const packageDraft = await h.service.createTeacherExam(
      "teacher-one",
      h.setup,
    );
    const packageCtx = await browser.newContext({
        viewport: { width: 390, height: 920 },
      }),
      packagePage = await packageCtx.newPage();
    packagePage.on("pageerror", (e) => errors.push(e.message));
    await packagePage.goto(`${base}/online-exams/${packageDraft.code}`);
    await packagePage
      .getByRole("button", { name: "পরীক্ষা প্রকাশ করুন" })
      .click();
    await packagePage
      .getByText("অনুমোদিত সক্রিয় প্যাকেজে অন্তর্ভুক্ত: চার্জ নেই।", {
        exact: true,
      })
      .waitFor();
    await proof(packagePage, "publish-package-covered-390");
    await packagePage
      .getByRole("button", { name: "বিনা চার্জে প্রকাশ করুন" })
      .click();
    await packagePage.locator(".oe-share").waitFor();
    assert.equal(
      JSON.parse(h.settings.get("wallet:account:teacher-one")).balance,
      2000,
    );
    assert.equal(
      [...h.settings.keys()].filter((k) => k.startsWith("wallet:ledger:"))
        .length,
      0,
    );
    await packageCtx.close();
    results.push({
      width: 390,
      flow: "active-package/zero-price/no-debit/publication",
      passed: true,
    });
    // Exercise browser expiry with a deliberately shortened fixture clock (never production data).
    h.reset();
    let exp = await h.service.createTeacherExam("teacher-one", h.setup);
    await h.service.changeTeacherExam("teacher-one", exp.code, {
      action: "publish",
      expectedTotal: 100,
      version: exp.version,
    });
    const ek = `oe:v1:exam:${exp.code}`,
      short = JSON.parse(h.settings.get(ek));
    short.minutes = 0.02;
    h.settings.set(ek, JSON.stringify(short));
    const expiryCtx = await browser.newContext({
        viewport: { width: 390, height: 920 },
      }),
      expiry = await expiryCtx.newPage();
    await expiry.goto(`${base}/join/${exp.code}`);
    await expiry.locator("input[name=name]").fill("সময় পরীক্ষা");
    await expiry.locator("input[name=roll]").fill("99");
    await expiry.getByRole("button", { name: "পরের ধাপ" }).click();
    await expiry.getByRole("button", { name: "পরীক্ষা শুরু করুন" }).click();
    await expiry
      .getByRole("heading", { name: "তোমার পরীক্ষা জমা হয়েছে" })
      .waitFor();
    await proof(expiry, "student-expired-390");
    await expiryCtx.close();
    results.push({
      width: 390,
      flow: "server-deadline/browser-auto-finalize",
      passed: true,
    });
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify(
        {
          results,
          errors,
          database: "in-memory Prisma double",
          productionWrites: false,
        },
        null,
        2,
      ),
    );
    console.log(JSON.stringify({ results, errors }, null, 2));
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
