const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Module = require("node:module"),
  ts = require("typescript");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
function gate(path, showOnHome) {
  const m = new Module("gate", module);
  m.paths = module.paths;
  m.require = (n) =>
    n === "next/navigation" ? { usePathname: () => path } : require(n);
  m._compile(
    ts.transpileModule(
      fs.readFileSync("components/proshnoday/shell/path-gate.tsx", "utf8"),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
        },
      },
    ).outputText,
    "gate",
  );
  return renderToStaticMarkup(
    React.createElement(m.exports.default, { showOnHome }, "shared-header"),
  );
}
test("header can show on homepage without enabling footer or workspace chrome", () => {
  assert.equal(gate("/", true), "shared-header");
  assert.equal(gate("/", false), "");
  for (const path of ["/login", "/wallet", "/dashboard", "/dashboard/library"])
    assert.equal(gate(path, true), "");
  assert.equal(gate("/admin", false), "shared-header");
  const layout = fs.readFileSync("app/layout.tsx", "utf8");
  assert.match(layout, /<PathGate showOnHome>\s*<SiteHeader/);
  assert.match(layout, /<PathGate>\s*<SiteFooter/);
});
test("shared brand uses larger responsive typography and bounded mobile layout", () => {
  const header = fs.readFileSync("components/site-header.tsx", "utf8");
  assert.ok(header.includes("text-[22px]"));
  assert.ok(header.includes("sm:text-2xl"));
  assert.ok(header.includes("bg-clip-text"));
  assert.ok(header.includes("min-w-0"));
  assert.ok(header.includes("truncate"));
  assert.ok(header.includes("{BRAND.nameBn}"));
  assert.ok(header.includes("<ThemeToggle />"));
});

function header(user) {
  const m = new Module("header", module);
  m.paths = module.paths;
  m.require = (n) => {
    if (n === "next/navigation") return { usePathname: () => "/" };
    if (n === "next/link")
      return ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children);
    if (n === "@/lib/brand")
      return { BRAND: { nameBn: "প্রশ্নবুক.কম", tagline: "প্রশ্ন তৈরি" } };
    if (n === "@/components/theme-toggle")
      return () => React.createElement("button", null, "Theme");
    if (n.endsWith(".css")) return {};
    return require(n);
  };
  m._compile(
    ts.transpileModule(fs.readFileSync("components/site-header.tsx", "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    "header",
  );
  return renderToStaticMarkup(
    React.createElement(m.exports.default, {
      user,
      logout: async () => {},
      notice: "",
    }),
  );
}
test("guest account button is beside Packages and outside breakpoint-hidden actions", () => {
  const html = header(null);
  const top = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  assert.match(top, /href="\/packages"[^>]*qm-header-package/);
  assert.match(top, /href="\/login"[^>]*qm-header-account/);
  assert.ok(
    top.indexOf("qm-header-package") < top.indexOf("qm-header-account"),
  );
  assert.ok(
    top.indexOf("qm-header-account") <
      top.indexOf("hidden items-center gap-2 xl:flex"),
  );
  assert.ok(!top.includes('href="/dashboard"'));
});
test("teachers, students and admins see Dashboard instead of Login; other actions retained", () => {
  for (const role of ["TEACHER", "STUDENT", "ADMIN"]) {
    const html = header({ name: "Test", role });
    const top = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    assert.match(top, /href="\/dashboard"[^>]*qm-header-account/);
    assert.ok(top.includes("ড্যাশবোর্ড"));
    assert.ok(!html.includes('href="/login"'));
    assert.ok(html.includes("লগআউট"));
    assert.ok(html.includes('href="/question-builder"'));
    assert.equal(html.includes('href="/admin"'), role === "ADMIN");
  }
});
