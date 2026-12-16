const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const root = path.resolve(__dirname, "..");
require.extensions[".ts"] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const rtl = require("../lib/arabic-rtl.ts");

test("mixed Bengali+Arabic line is LTR (Arabic 2nd paper instruction)", () => {
  assert.equal(
    rtl.lineDirection("(ক) علم الصرف এর উদ্দেশ্য ও আলোচ্য বিষয় কী? বর্ণনা কর।"),
    "ltr",
  );
  assert.equal(rtl.lineDirection("(খ) الميزان الصرف উদ্দেশ্য কী?"), "ltr");
  assert.equal(
    rtl.lineDirection("নিচের দাগ দেওয়া শব্দের ই'রাব বর্ণনা কর : (দাগ দেওয়া: الطعام)"),
    "ltr",
  );
});

test("marks and question-number lines with Bengali numerals are LTR", () => {
  assert.equal(rtl.lineDirection("১। যেকোনো ২টি প্রশ্নের উত্তর দাও : ৫×২=১০"), "ltr");
  assert.equal(rtl.lineDirection("২। যেকোনো ৪টি প্রশ্নের উত্তর দাও : ৫×৪=২০"), "ltr");
});

test("Arabic-only heading and marks lines are RTL", () => {
  assert.equal(rtl.lineDirection("(الف) القواعد"), "rtl");
  assert.equal(rtl.lineDirection("الدرجات: ٣٠"), "rtl");
  assert.equal(rtl.lineDirection("(ج) الترجمة والإنشاء"), "rtl");
  assert.equal(rtl.lineDirection("قسم الصرف"), "rtl");
});

test("Arabic-only passage line is RTL; Bengali-only and neutral lines LTR", () => {
  assert.equal(
    rtl.lineDirection("عاصمتنا داكا، اسمها القديم جهانغير نغر، وهي في وسط البلاد"),
    "rtl",
  );
  assert.equal(rtl.lineDirection("বাংলায় অনুবাদ কর (যেকোনো ৫টি) :"), "ltr");
  assert.equal(rtl.lineDirection(""), "ltr");
  assert.equal(rtl.lineDirection("123"), "ltr");
});

test("directedLines preserves order and blank lines", () => {
  const lines = rtl.directedLines("(الف) القواعد\nالدرجات: ٣٠\n\n১। যেকোনো ২টি : ৫×২=১০");
  assert.deepEqual(
    lines.map((l) => l.dir),
    ["rtl", "rtl", "ltr", "ltr"],
  );
  assert.equal(lines[2].text, "");
});

test("table row cells classify independently", () => {
  // Matching-table / word-box cells: Arabic cell RTL, Bengali cell LTR.
  assert.equal(rtl.lineDirection("المسجد"), "rtl");
  assert.equal(rtl.lineDirection("মসজিদ"), "ltr");
  assert.equal(rtl.lineDirection("الكتاب (বই)"), "ltr");
});

test("Arabic 1st paper invariance: pure-Arabic text never needs per-line", () => {
  const firstPaperItem = [
    "(الف) النص المدروس",
    "الدرجات: ٣٢",
    "اقرأ النص الآتي ثم أجب عن الأسئلة",
    "عاصمتنا داكا هي عاصمة بنغلاديش",
  ].join("\n");
  assert.equal(rtl.hasBengaliText(firstPaperItem), false);
  assert.equal(rtl.needsPerLineDirection(firstPaperItem), false);
  assert.equal(rtl.isArabicText(firstPaperItem), true);
});

test("Arabic 2nd paper mixed text needs per-line direction", () => {
  const secondPaperItem = [
    "(الف) القواعد",
    "الدرجات: ٣٠",
    "قسم الصرف",
    "১। যেকোনো ২টি প্রশ্নের উত্তর দাও : ৫×২=১০",
    "(ক) علم الصرف এর উদ্দেশ্য কী? বর্ণনা কর।",
  ].join("\n");
  assert.equal(rtl.needsPerLineDirection(secondPaperItem), true);
  assert.deepEqual(
    rtl.directedLines(secondPaperItem).map((l) => l.dir),
    ["rtl", "rtl", "rtl", "ltr", "ltr"],
  );
});

test("alignment: Arabic-only headings right, Bengali/mixed lines left", () => {
  // Arabic 2nd paper heading fragments must sit at the right margin,
  // like Arabic 1st paper headings.
  assert.equal(rtl.lineAlignment("(الف) القواعد"), "right");
  assert.equal(rtl.lineAlignment("الدرجات: ٣٠"), "right");
  assert.equal(rtl.lineAlignment("قسم الصرف"), "right");
  assert.equal(rtl.lineAlignment("قسم النحو"), "right");
  assert.equal(rtl.lineAlignment("(ب) اختبار القواعد"), "right");
  assert.equal(rtl.lineAlignment("(ج) الترجمة والإنشاء"), "right");
  assert.equal(
    rtl.lineAlignment("عاصمتنا داكا، اسمها القديم جهانغير نغر"),
    "right",
  );
  assert.equal(
    rtl.lineAlignment("(ক) إعلال কয় প্রকার ও কী কী? বর্ণনা কর।"),
    "left",
  );
  assert.equal(
    rtl.lineAlignment("১। যেকোনো ২টি প্রশ্নের উত্তর দাও : ৫×২=১০"),
    "left",
  );
  assert.equal(rtl.lineAlignment("বাংলায় অনুবাদ কর :"), "left");
  assert.equal(rtl.lineAlignment(""), "left");
  assert.equal(rtl.lineAlignment("123"), "left");
});

test("directedLines carries alignment per line", () => {
  const lines = rtl.directedLines(
    "(الف) القواعد\nالدرجات: ٣٠\nقسم الصرف\n১। যেকোনো ২টি : ৫×২=১০\n(ক) علم الصرف এর উদ্দেশ্য কী?",
  );
  assert.deepEqual(
    lines.map((l) => l.align),
    ["right", "right", "right", "left", "left"],
  );
});

test("table cell alignment classification", () => {
  assert.equal(rtl.lineAlignment("المسجد"), "right");
  assert.equal(rtl.lineAlignment("মসজিদ"), "left");
  assert.equal(rtl.lineAlignment("الكتاب (বই)"), "left");
});

test("Bengali-only text (non-Arabic subjects) is untouched", () => {
  assert.equal(rtl.needsPerLineDirection("বাংলা প্রশ্নের উত্তর দাও।"), false);
  assert.equal(rtl.isArabicText("বাংলা প্রশ্ন"), false);
});
