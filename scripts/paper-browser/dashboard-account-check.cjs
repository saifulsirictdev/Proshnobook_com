/** Real Dashboard/Wallet/BalanceCard/Workspace/RechargeForm, server data mocked only.
 * No production data, payment providers, database writes or charges. */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../.."),
  out = path.join(root, ".cache/dashboard-account-browser");
fs.mkdirSync(out, { recursive: true });
(async () => {
  fs.writeFileSync(
    path.join(out, "entry.jsx"),
    `import React from 'react';import{createRoot}from'react-dom/client';import Dashboard from '${root}/app/dashboard/page';import Wallet from '${root}/app/wallet/page';import MobileBottomNav from '${root}/components/MobileBottomNav';import '${root}/components/design-system.css';import '${root}/components/desktop-polish.css';import '${root}/components/ui-typography.css';
const p=new URLSearchParams(location.search);window.testRole=p.get('role')||'TEACHER';window.testCase=p.get('case')||'normal';window.testPage=p.get('page')||'dashboard';window.testSubmits=0;async function run(){const page=window.testPage==='wallet'?await Wallet():await Dashboard({searchParams:Promise.resolve({})});createRoot(document.getElementById('root')).render(<>{page}<MobileBottomNav user={{role:window.testRole}}/></>);}run().catch(e=>{document.body.innerHTML='<pre>'+e.message+'</pre>';throw e});`,
  );
  const mocks = {
    "@/auth": `export async function auth(){return {user:{id:'test',name:'SAIFUL SIR COM',email:'private@example.com',role:window.testRole}}}`,
    "@/lib/db": `export const db={user:{findUnique:async()=>({id:'test',name:'SAIFUL SIR COM',email:'private@example.com',role:window.testRole})},teacherProfile:{findUnique:async()=>({institution:'সিলেট মডেল স্কুল'})},setting:{findUnique:async()=>null,findMany:async()=>[]}};`,
    "@/lib/wallet": `export function teacherTid(){return 'QB-PRIVATE-TEST'};export function formatMoney(v){return '৳'+(v/100).toLocaleString('bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}`,
    "@/lib/workspace-summary": `export async function workspaceSummary(){const amount=window.testCase==='zero'?0:window.testCase==='large'?123456789:12550;return {wallet:window.testCase==='failure'?null:{admin:window.testRole==='ADMIN',balance:amount,funds:{bonus:2000,recharge:amount-2000,earnings:0,received:0}},saved:10,english:11,purchased:42,packagePurchase:null}};export function safeWalletRecord(v){try{return JSON.parse(v)}catch{return null}};export function displayDate(){return 'আজ'}`,
    "@/lib/wallet-limits": `export async function readWalletLimits(){return {transferDaily:500000,recipientLookups:20}}`,
    "@/app/actions/wallet": `export async function submitRecharge(){window.testSubmits++;return {ok:true,message:'পরীক্ষার অনুরোধ জমা হয়েছে—ব্যালেন্স এখনও অপরিবর্তিত'}}`,
    "@/app/actions/wallet-transfer": `export async function prepareWalletTransfer(){return {ok:false,message:'Test only'}};export async function confirmWalletTransfer(){return {ok:false,message:'Test only'}}`,
    "@/app/actions/social-profiles": `export async function followProfile(){return {ok:false,message:''}};export const verifyTeacher=followProfile,savePublicPhoto=followProfile,savePublicDetails=followProfile;`,
    "next-auth/react": `export async function signOut(){}`,
    "next/navigation": `export function usePathname(){return '/'+window.testPage};export function redirect(url){throw Error('redirect:'+url)}`,
    "next/link": `import React from 'react';export default function Link({href,children,...p}){return <a href={href} {...p}>{children}</a>}`,
  };
  await require("esbuild").build({
    entryPoints: [path.join(out, "entry.jsx")],
    bundle: true,
    outfile: path.join(out, "app.js"),
    jsx: "automatic",
    alias: { "@": root },
    nodePaths: [path.join(root, "node_modules")],
    plugins: [
      {
        name: "server-data-only",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            mocks[a.path] ? { path: a.path, namespace: "mock" } : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
            loader: "jsx",
            resolveDir: root,
          }));
        },
      },
    ],
  });
  execFileSync(
    path.join(root, "node_modules/.bin/tailwindcss"),
    [
      "-i",
      path.join(root, "app/globals.css"),
      "-o",
      path.join(out, "global.css"),
      "--content",
      path.join(root, "{components,app}/**/*.{tsx,css}"),
      "--minify",
    ],
    { stdio: "pipe" },
  );
  // Match the production PostCSS type pass for both Tailwind and component CSS.
  for (const name of ["app.css", "global.css"]) {
    const file = path.join(out, name);
    const built = await require("postcss")([require(path.join(root, "scripts/postcss-desktop-type.cjs"))()]).process(fs.readFileSync(file, "utf8"), { from: file });
    fs.writeFileSync(file, built.css);
  }
  fs.writeFileSync(
    path.join(out, "index.html"),
    `<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><style>@font-face{font-family:Kalpurush;src:url(/fonts/Kalpurush.woff2)}:root{--qm-bangla:Kalpurush;--qm-latin:sans-serif;--font-bn:Kalpurush;--font-en:sans-serif;--qk-body:Kalpurush}body{margin:0}</style><body class="qm-app"><div id="root"></div><script src="/app.js"></script></body></html>`,
  );
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://local"),
      f = u.pathname.startsWith("/fonts/")
        ? path.join(root, "public/fonts", path.basename(u.pathname))
        : u.pathname === "/proshnobook-p-logo.png"
          ? path.join(root, "public/proshnobook-p-logo.png")
          : path.join(
              out,
              u.pathname === "/" ? "index.html" : path.basename(u.pathname),
            );
    if (!fs.existsSync(f)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      f.endsWith(".js")
        ? "text/javascript"
        : f.endsWith(".css")
          ? "text/css"
          : f.endsWith(".woff2")
            ? "font/woff2"
            : f.endsWith(".png")
              ? "image/png"
              : "text/html",
    );
    res.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, "0.0.0.0", r));
  const browser = await require("playwright-core").chromium.launch({
    executablePath: "/tmp/chromium",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const errors = [],
    results = [];
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    for (const width of [320, 390, 980, 1440])
      for (const role of ["TEACHER", "ADMIN"])
        for (const pageName of ["dashboard", "wallet"]) {
          await page.setViewportSize({ width, height: 960 });
          await page.goto(
            `http://127.0.0.1:${server.address().port}/?role=${role}&page=${pageName}`,
          );
          const card = page.getByRole("region", {
            name: "অ্যাকাউন্ট ব্যালেন্স",
            exact: true,
          });
          await card.waitFor();
          await page.evaluate(() => document.fonts.ready);
          assert.ok(
            (await card.innerText()).includes(
              role === "ADMIN" ? "চার্জমুক্ত" : "১২৫.৫০",
            ),
          );
          assert.equal(
            await page
              .locator(
                'a[href="/wallet/withdraw"],a[href="/marketplace"],a[href="/dashboard/sell"],a[href="/my-profile"]',
              )
              .count(),
            0,
          );
          assert.equal(
            (await page.locator('a[href^="/teachers/"]').count()) > 0,
            role === "ADMIN" && pageName === "dashboard",
          );
          assert.equal(
            await page
              .locator(
                'a[href^="/teachers/"]:not([href="/teachers/proshnobook"])',
              )
              .count(),
            0,
          );
          assert.equal(
            await card.locator('a[href="/wallet#recharge"]').count(),
            role === "ADMIN" ? 0 : 1,
          );
          assert.equal(
            await page
              .locator('nav[aria-label="দ্রুত নেভিগেশন"] a[href="/profile"]')
              .count(),
            1,
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth + 2,
            ),
            false,
            `overflow ${width} ${role} ${pageName}`,
          );
          if (pageName === "dashboard") {
            const exam = page.locator('a.tw-exam-card[href="/online-exams"]');
            assert.equal(await exam.count(), 1);
            assert.ok((await exam.innerText()).includes('অনলাইনে ছাত্রছাত্রীদের পরীক্ষা নিন'));
            assert.equal(await page.locator('main a[href="/wallet/send"]').count(), 0);
            assert.ok(await exam.evaluate(el => el.previousElementSibling.classList.contains('tw-creation-options') && el.nextElementSibling.classList.contains('tw-cards')));
            await exam.focus();
            assert.equal(await exam.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
            if (width === 1440 && role === 'TEACHER') {
              await exam.hover();
              await page.waitForTimeout(250);
              assert.notEqual(await exam.evaluate(el => getComputedStyle(el).transform), 'none');
              await page.emulateMedia({ reducedMotion: 'reduce' });
              assert.equal(await exam.evaluate(el => getComputedStyle(el).transform), 'none');
              await page.emulateMedia({ reducedMotion: 'no-preference' });
            }
            await page.mouse.move(0, 0);
            await exam.evaluate(el => el.blur());
          }
          if (pageName === "wallet" && role === "TEACHER") {
            const recharge = page.locator("#recharge");
            assert.ok(await recharge.count());
            assert.ok(
              await recharge.evaluate(
                (el) =>
                  el.getBoundingClientRect().top <
                  document
                    .querySelector("#wallet-sources-title")
                    .getBoundingClientRect().top,
              ),
              "recharge precedes legacy balance breakdown",
            );
            if (width === 390) {
              const form = recharge.locator("form");
              await form.locator('input[name="amount"]').fill("50");
              await form.locator('input[name="phone"]').fill("01712345678");
              await form
                .locator('input[name="transactionId"]')
                .fill("TEST12345");
              await form
                .getByRole("button", {
                  name: "যাচাইয়ের অনুরোধ পাঠান",
                  exact: true,
                })
                .click();
              await form
                .getByRole("status")
                .filter({ hasText: "পরীক্ষার অনুরোধ জমা হয়েছে" })
                .waitFor();
              assert.equal(await page.evaluate(() => window.testSubmits), 1);
              assert.ok(
                (await card.innerText()).includes("১২৫.৫০"),
                "recharge request must not invent an approval or change balance",
              );
            }
          }
          await page.screenshot({
            path: path.join(out, `${pageName}-${role}-${width}.png`),
            fullPage: true,
            animations: "disabled",
          });
          results.push({ width, role, page: pageName, passed: true });
        }
    for (const variant of ["zero", "large", "failure"]) {
      await page.setViewportSize({ width: 390, height: 960 });
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?case=${variant}`,
      );
      const card = page.getByRole("region", {
        name: "অ্যাকাউন্ট ব্যালেন্স",
        exact: true,
      });
      await card.waitFor();
      assert.ok(
        (await card.innerText()).includes(
          variant === "failure"
            ? "যাচাই করা যায়নি"
            : variant === "zero"
              ? "০.০০"
              : "১২,৩৪,৫৬৭.৮৯",
        ),
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 2,
        ),
        false,
      );
      results.push({ variant, passed: true });
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify({ results, errors, productionWrites: false }, null, 2),
    );
    console.log(JSON.stringify({ cases: results.length, errors }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
