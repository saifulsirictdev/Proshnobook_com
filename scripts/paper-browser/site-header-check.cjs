/** Actual shared header + styles, with only Next navigation mocked. No auth/DB writes. */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../.."),
  out = path.join(root, ".cache/site-header-browser");
fs.mkdirSync(out, { recursive: true });
(async () => {
  fs.writeFileSync(
    path.join(out, "entry.jsx"),
    `import React from 'react';import{createRoot}from'react-dom/client';import Header from '${root}/components/site-header';import '${root}/components/design-system.css';import '${root}/components/desktop-polish.css';import '${root}/components/ui-typography.css';const role=new URLSearchParams(location.search).get('role');createRoot(document.getElementById('root')).render(<Header user={role?{name:'Test Teacher',role}:null} logout={async()=>{}} notice="স্বাগতম প্রশ্নবুক.কম-এ"/>);`,
  );
  await require("esbuild").build({
    entryPoints: [path.join(out, "entry.jsx")],
    bundle: true,
    outfile: path.join(out, "app.js"),
    jsx: "automatic",
    alias: { "@": root },
    nodePaths: [path.join(root, "node_modules")],
    plugins: [
      {
        name: "next",
        setup(b) {
          b.onResolve({ filter: /^next\/(link|navigation)$/ }, (a) => ({
            path: a.path,
            namespace: "mock",
          }));
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents:
              a.path === "next/link"
                ? `import React from 'react';export default function Link({href,children,...p}){return <a href={href} {...p}>{children}</a>}`
                : `export function usePathname(){return '/'}`,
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
      path.join(root, "components/**/*.{tsx,css}"),
      "--minify",
    ],
    { stdio: "pipe" },
  );
  fs.writeFileSync(
    path.join(out, "index.html"),
    `<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><style>@font-face{font-family:Kalpurush;src:url(/fonts/Kalpurush.woff2)}:root{--qm-bangla:Kalpurush;--qm-latin:sans-serif;--font-bn:Kalpurush;--font-en:sans-serif}body{margin:0}</style><body class="qm-app"><div id="root"></div><script src="/app.js"></script></body></html>`,
  );
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://local");
    const file = url.pathname.startsWith("/fonts/")
      ? path.join(root, "public/fonts", path.basename(url.pathname))
      : url.pathname === "/proshnobook-p-logo.png"
        ? path.join(root, "public/proshnobook-p-logo.png")
        : path.join(
            out,
            url.pathname === "/" ? "index.html" : path.basename(url.pathname),
          );
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      file.endsWith(".js")
        ? "text/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".png")
            ? "image/png"
            : file.endsWith(".woff2")
              ? "font/woff2"
              : "text/html",
    );
    res.end(fs.readFileSync(file));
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
    for (const width of [320, 360, 390, 640, 980, 1280, 1440])
      for (const role of ["", "TEACHER", "STUDENT", "ADMIN"]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(
          `http://127.0.0.1:${server.address().port}/?role=${role}`,
        );
        await page.evaluate(() => document.fonts.ready);
        const account = page.locator("header .qm-header-account"),
          pkg = page.locator("header .qm-header-package");
        await account.waitFor();
        assert.equal(await account.isVisible(), true);
        assert.equal(await pkg.isVisible(), true);
        assert.equal(await account.innerText(), role ? "ড্যাশবোর্ড" : "লগইন");
        assert.equal(
          await account.getAttribute("href"),
          role ? "/dashboard" : "/login",
        );
        const a = await account.boundingBox(),
          p = await pkg.boundingBox();
        assert.ok(
          a.x >= p.x + p.width - 1 &&
            Math.abs(a.y + a.height / 2 - p.y - p.height / 2) < 2,
          "account stays beside package on same row",
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          ),
          false,
          `overflow ${width} ${role}`,
        );
        const toggle = page.getByRole("button", {
          name: "Switch to dark mode",
          exact: true,
        });
        await toggle.click();
        assert.equal(await account.isVisible(), true);
        await page.screenshot({
          animations: "disabled",
          path: path.join(out, `${width}-${role || "guest"}-dark.png`),
        });
        await page
          .getByRole("button", { name: "Switch to light mode", exact: true })
          .click();
        if (width === 390 || width === 980)
          await page.screenshot({
            animations: "disabled",
            path: path.join(out, `${width}-${role || "guest"}.png`),
          });
        if (width < 1280) {
          await page
            .getByRole("button", { name: "Open menu", exact: true })
            .click();
          assert.equal(
            await page.locator("aside .qm-header-account").isVisible(),
            true,
          );
          await page
            .getByRole("button", { name: "Close menu", exact: true })
            .click();
        }
        results.push({ width, role: role || "guest", passed: true });
      }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify({ results, errors, productionWrites: false }, null, 2),
    );
    console.log(JSON.stringify({ cases: results.length, errors }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
