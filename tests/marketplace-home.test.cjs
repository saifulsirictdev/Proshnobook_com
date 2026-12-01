const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript"),
  Module = require("node:module");
function load(path, mocks = {}) {
  const m = new Module(path, module);
  m.paths = module.paths;
  m.require = (n) => mocks[n] || require(n);
  m._compile(
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    path,
  );
  return m.exports;
}
const curriculum = load("lib/nctb-data.ts");
const school = load("lib/marketplace-school-catalog.ts", {
  "@/lib/nctb-data": curriculum,
});
test("school catalog covers 6–12, reuses shared books and resolves subject chapters", () => {
  assert.equal(school.MARKET_GRADES.length, 7);
  assert.equal(school.marketGrade("12"), "12");
  assert.equal(school.marketGrade("bad"), "6");
  for (const g of school.MARKET_GRADES)
    assert.ok(school.marketSubjects(g).length > 0);
  assert.deepEqual(school.marketSubjects("10"), school.marketSubjects("9"));
  assert.deepEqual(school.marketSubjects("12"), school.marketSubjects("11"));
  const subject = school.marketSubjects("6")[0].name;
  assert.ok(school.marketChapters("6", subject).length > 0);
  assert.deepEqual(school.marketChapters("6", "unknown"), []);
});
test("PDF-first homepage exposes supported creation paths without retired teacher marketplace", () => {
  const home = fs.readFileSync("components/home/pdf-library-home.tsx", "utf8");
  assert.doesNotMatch(home, /href="\/marketplace"|শিক্ষকদের প্রশ্নপত্র দেখুন/);
  for (const path of ["/question-builder", "/ready-papers", "/online-exams"]) assert.ok(home.includes(`href="${path}"`));
});
test("A4 ratio, mobile two-column cards and safe metadata-only display are explicit", () => {
  const css = fs.readFileSync("components/marketplace-home.css", "utf8");
  assert.match(css, /aspect-ratio:\s*210\s*\/\s*297/);
  assert.match(css, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  const card = fs.readFileSync(
    "components/marketplace-paper-cards.tsx",
    "utf8",
  );
  assert.doesNotMatch(card, /snapshot|dangerouslySetInnerHTML/);
  assert.match(card, /জলছাপসহ সম্পূর্ণ প্রশ্নপত্র দেখুন/);
  const filters = fs.readFileSync("components/marketplace-filters.tsx", "utf8");
  assert.match(filters, /setChapter\(""\)/);
  assert.match(filters, /marketChapters/);
});

test("homepage groups preserve legacy links and shared subjects", () => {
  assert.deepEqual(school.HOME_GRADES, ["HSC", "SSC", "8", "7", "6"]);
  for (const grade of ["9", "10", "SSC"])
    assert.equal(school.homeGrade(grade), "SSC");
  for (const grade of ["11", "12", "HSC"])
    assert.equal(school.homeGrade(grade), "HSC");
  assert.equal(school.homeGrade("bad"), "6");
  assert.deepEqual(school.marketSubjects("SSC"), school.marketSubjects("9"));
  assert.deepEqual(school.marketSubjects("HSC"), school.marketSubjects("11"));
});
