const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
function load(file, mocks = {}) {
  const m = new Module(file, module);
  m.require = (id) => Object.hasOwn(mocks, id) ? mocks[id] : require(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  return m.exports;
}
const search = load("lib/ready-library-search.ts");
const curriculum = load("lib/nctb-data.ts");
const catalog = load("lib/ready-paper-catalog.ts", { "./nctb-data": curriculum });
const link = { default: ({ children, ...props }) => React.createElement("a", props, children) };
let seen;
const Browser = load("components/ready-papers/library-browser.tsx", {
  "next/link": link, "@/lib/ready-library-search": search,
  "./paper-cover": load("components/ready-papers/paper-cover.tsx"),
  "./library-covers.css": {},
}).default;
const HomeView = load("components/home/pdf-library-home.tsx", {
  "next/link": link,
  "@/components/ready-papers/library-browser": { default: (props) => { seen = props; return React.createElement(Browser, props); } },
  "@/components/ads/ad-slot": { default: () => null },
}).default;
const record = { id: "public-paper", title: "বাংলা বোর্ড প্রশ্ন · Part 1", kind: "BOARD", grade: "Class 9", subject: "বাংলা ১ম পত্র", year: "2024", source: "ঢাকা", groupId: "original", groupTitle: "বাংলা বোর্ড প্রশ্ন", partIndex: 0, pageStart: 1, pageEnd: 3 };
async function renderHome(records, params = {}) {
  seen = undefined;
  let calls = 0;
  const Home = load("app/page.tsx", {
    "@/lib/seo": { landingMetadata: () => ({}) },
    "@/lib/ready-paper-data": { readyLibrary: async () => { calls++; if (records instanceof Error) throw records; return records; } },
    "@/lib/ready-library-search": search,
    "@/lib/ready-paper-catalog": catalog,
    "@/components/home/pdf-library-home": { default: HomeView },
    "@/components/ready-papers/ready.css": {},
    "@/components/home/pdf-library-home.css": {},
    "@/lib/ads": { getShowAds: async () => true },
  }).default;
  const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) }));
  return { html, calls, props: seen };
}
test("homepage shows both original creation paths and real searchable PDF cards", async () => {
  const { html, calls, props } = await renderHome([record]);
  assert.equal(calls, 1);
  assert.doesNotMatch(html, /href="\/marketplace"/);
  for (const path of ["/question-builder", "/ready-papers", "/ready-papers/public-paper", "/ready-papers/upload", "/ready-papers/saved", "/online-exams"])
    assert.ok(html.includes(`href="${path}"`), path);
  assert.match(html, /সঠিক প্রশ্ন খুঁজুন/);
  assert.match(html, /<h2 id="ph-library-title">বিগত সালের বোর্ড প্রশ্নপত্র থেকে প্রশ্ন তৈরি করুন মিনিটে<\/h2>/);
  assert.doesNotMatch(html, /আপনার পরের প্রশ্নপত্র এখানেই/);
  assert.match(html, /আপনার প্রশ্নপত্র খুঁজে নিন/);
  assert.match(html, /বাংলা বোর্ড প্রশ্ন/);
  assert.equal(props.papers[0].grade, "SSC");
  assert.match(html, /১<\/strong>টি প্রশ্নপত্র/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
});
test("requested board-paper headline is larger on phones and desktop without changing other headings", () => {
  const css = fs.readFileSync("components/home/pdf-library-home.css", "utf8");
  assert.match(css, /\.ph-home \.ph-section-heading h2 \{ font-size: clamp\(32px, 3\.2vw, 42px\); font-weight: 700/);
  assert.match(css, /\.ph-home \.ph-section-heading h2 \{ font-size: clamp\(28px, 7\.5vw, 32px\)/);
  assert.match(css, /\.ph-section-heading > div \{ min-width: 0; \}/);
});
test("home preserves shareable filters and group/part navigation", async () => {
  const { html, props } = await renderHome([record], { grade: "9", q: "বাংলা", year: "2024", source: "ঢাকা", group: "original" });
  assert.equal(props.initial.grade, "SSC");
  assert.equal(props.initial.group, "original");
  assert.match(html, /সব পার্ট দেখুন/);
  assert.match(html, /href="\/ready-papers\?group=original"/);
  assert.match(html, /একই মূল ফাইলের পার্ট/);
});
test("only allowlisted public display fields cross the homepage client boundary", async () => {
  const { props } = await renderHome([{ ...record, snapshot: { secret: "PAID_ANSWER" }, pdfUrl: "PRIVATE_URL", ownerId: "PRIVATE_OWNER", explanation: "HIDDEN" }]);
  for (const field of ["snapshot", "pdfUrl", "ownerId", "explanation"]) assert.ok(!Object.hasOwn(props.papers[0], field));
  assert.equal(props.papers[0].pageEnd, 3);
});
test("database failure is distinct from an empty public library and does not invent counts", async () => {
  const failed = await renderHome(new Error("unavailable"));
  assert.match(failed.html, /role="alert"/);
  assert.match(failed.html, /সংগ্রহ লোড করা যায়নি/);
  assert.doesNotMatch(failed.html, /পাওয়া গেছে/);
  const empty = await renderHome([]);
  assert.match(empty.html, /মিল পাওয়া যায়নি/);
  assert.match(empty.html, /০<\/strong>টি প্রশ্নপত্র/);
  assert.doesNotMatch(empty.html, /role="alert"/);
});
test("unsupported catalog records and malformed query arrays cannot leak into search state", async () => {
  const { props } = await renderHome([record, { ...record, id: "unsupported", grade: "NOT_A_GRADE" }], { q: ["x", "y"], year: ["2024"] });
  assert.equal(props.papers.length, 1);
  assert.equal(props.initial.q, "");
  assert.equal(props.initial.year, "");
});
test("reference palette, scoped cards, mobile grid and reduced-motion safeguards are retained", () => {
  const css = fs.readFileSync("components/home/pdf-library-home.css", "utf8");
  assert.match(css, /linear-gradient\(130deg, #151f43, #4932ab\)/);
  assert.match(css, /linear-gradient\(130deg, #073d48, #147f85\)/);
  assert.match(css, /\.ph-home \.rp-professional-library/);
  assert.match(css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 767px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /focus-visible/);
  assert.match(css, /\.dark \.ph-home/);
});
test("phone reference keeps creation first, two-column filters and touch-safe search", () => {
  const css = fs.readFileSync("components/home/pdf-library-home.css", "utf8");
  const mobile = css.slice(css.indexOf("@media (max-width: 767px)"), css.indexOf("@media (prefers-reduced-motion"));
  assert.match(mobile, /\.ph-home \.ph-intro \{ display: none; \}/);
  assert.match(mobile, /padding: 8px 15px 45px/);
  assert.match(mobile, /min-height: 110px/);
  assert.match(mobile, /\.ph-section-heading \{ flex-direction: column; align-items: flex-start/);
  assert.match(mobile, /\.rp-fields \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(mobile, /\.rp-library-query input, \.ph-home \.rp-fields select \{ font-size: 16px/);
  assert.doesNotMatch(mobile, /\.rp-fields \{ grid-template-columns: minmax/);
  assert.doesNotMatch(css, /\.qm-site-header|\.qm-bottom-nav\s*\{/);
});
