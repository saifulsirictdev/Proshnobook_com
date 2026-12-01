const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Module = require("node:module"),
  ts = require("typescript"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
async function render(role) {
  const m = new Module("dashboard", module);
  m.paths = module.paths;
  const mocks = {
    "@/components/social-profile-controls": { PublicPhotoEditor: () => null },
    "@/components/question-feed.css": {},
    "@/components/account-balance-card": { __esModule: true, default: ({balance}) => React.createElement("section", {"aria-label":"অ্যাকাউন্ট ব্যালেন্স"}, balance) },
    "@/auth": { auth: async () => ({ user: { id: "u" } }) },
    "@/lib/db": {
      db: {
        user: {
          findUnique: async () => ({
            id: "u",
            role,
            name: "Teacher",
            email: "test@example.com",
          }),
        },
        setting: { findUnique: async () => null },
        teacherProfile: { findUnique: async () => null },
      },
    },
    "@/lib/wallet": { formatMoney: () => "৳২০", teacherTid: () => "TID-test" },
    "@/lib/workspace-summary": {
      workspaceSummary: async () => ({
        wallet: { admin: role === "ADMIN", balance: 2000 },
        saved: 0,
        english: 0,
        purchased: 0,
        packagePurchase: null,
      }),
    },
    "@/components/teacher-onboarding": {
      __esModule: true,
      default: () => null,
    },
    "@/components/teacher-workspace": {
      __esModule: true,
      default: ({ children }) => React.createElement("div", null, children),
      WorkspaceCards: () => null,
    },
    "next/link": {
      __esModule: true,
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "next/navigation": {
      redirect: () => {
        throw Error("redirect");
      },
    },
  };
  m.require = (n) => (Object.hasOwn(mocks, n) ? mocks[n] : require(n));
  m._compile(
    ts.transpileModule(fs.readFileSync("app/dashboard/page.tsx", "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    "dashboard",
  );
  return renderToStaticMarkup(
    await m.exports.default({ searchParams: Promise.resolve({}) }),
  );
}
test("package button targets current packages and no retired withdrawal is promoted", async () => {
  const html = await render("TEACHER");
  assert.match(html, /href="\/packages"[^>]*>[\s\S]*?প্যাকেজ দেখুন<\/a>/);
  assert.equal((html.match(/href="\/packages"/g) || []).length, 1);
  assert.doesNotMatch(html, /href="\/wallet\/withdraw"|উইথড্র/);
  assert.match(html, /class="tw-creation-options"/);
  for (const path of ["/question-builder", "/ready-papers", "/online-exams"])
    assert.ok(html.includes(`href="${path}"`));
});
test("account shortcuts preserve historical copies and admin panel without retired seller/transfer promotion", async () => {
  for (const role of ["ADMIN", "TEACHER"]) {
    const html = await render(role);
    assert.equal(html.includes('href="/admin"'), role === "ADMIN");
    assert.ok(html.includes('href="/dashboard/library"'));
    assert.ok(html.includes('href="/wallet"'));
    for (const path of ["/marketplace", "/admin/marketplace", "/wallet/send", "/wallet/withdraw"])
      assert.ok(!html.includes(`href="${path}"`));
  }
});
