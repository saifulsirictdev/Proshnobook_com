const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript"),
  Module = require("node:module");
const root = path.resolve(__dirname, ".."),
  resolve = Module._resolveFilename;
Module._resolveFilename = function (id, parent, ...rest) {
  return resolve.call(
    this,
    id.startsWith("@/") ? path.join(root, id.slice(2)) : id,
    parent,
    ...rest,
  );
};
for (const ext of [".ts", ".tsx"])
  require.extensions[ext] = (m, file) =>
    m._compile(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
const imp = require("../lib/arabic-section-import.ts");
const arabic = require("../lib/madrasa-arabic-model.ts");

const item = (section, n) => ({
  section,
  question: `প্রশ্ন সেট ${section} ${n} النص الكامل هنا`,
  answer: `উত্তর সেট ${section} ${n}`,
});

test("valid multi-section file with keys and exact topics", () => {
  const parsed = imp.parseArabicSectionImport(
    JSON.stringify({
      category: "Madrasa class_6_8",
      subject: arabic.ARABIC_1ST_68_SUBJECT,
      items: [
        item("alif", 1),
        item("alif", 2),
        item(arabic.ARABIC_1ST_68_SECTIONS[1].topic, 1),
        item("jim", 1),
        item("dal", 1),
      ],
    }),
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.items.length, 5);
  assert.deepEqual(parsed.counts, { alif: 2, ba: 1, jim: 1, dal: 1 });
  assert.equal(parsed.items[2].topic, arabic.ARABIC_1ST_68_SECTIONS[1].topic);
  assert.equal(parsed.items[0].marks, 32);
});

test("partial file (one section only) is allowed", () => {
  const parsed = imp.parseArabicSectionImport({ items: [item("dal", 1)] });
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.counts, { alif: 0, ba: 0, jim: 0, dal: 1 });
});

test("malformed JSON, wrong subject, bad section, empty answer rejected in Bengali", () => {
  assert.match(imp.parseArabicSectionImport("{nope").errors[0], /JSON/);
  const wrong = imp.parseArabicSectionImport({
    subject: "গণিত",
    items: [item("alif", 1)],
  });
  assert.ok(wrong.errors.some((e) => e.includes("বিষয় মিলছে না")));
  const bad = imp.parseArabicSectionImport({
    items: [{ section: "xyz", question: "q", answer: "a" }],
  });
  assert.ok(bad.errors.some((e) => e.includes("section চেনা যাচ্ছে না")));
  const empty = imp.parseArabicSectionImport({
    items: [{ section: "ba", question: "প্রশ্ন", answer: "  " }],
  });
  assert.ok(empty.errors.some((e) => e.includes("answer")));
  assert.equal(empty.items.length, 0);
});

test("oversize, in-file duplicate and template placeholder rejected", () => {
  const big = imp.parseArabicSectionImport({
    items: [{ section: "alif", question: "x".repeat(12001), answer: "a" }],
  });
  assert.ok(big.errors.some((e) => e.includes("অতিরিক্ত বড়")));
  const dup = imp.parseArabicSectionImport({
    items: [item("jim", 1), item("jim", 1)],
  });
  assert.equal(dup.items.length, 1);
  assert.ok(dup.errors.some((e) => e.includes("আগেই আছে")));
  // The downloadable template itself must never import as live questions.
  const template = imp.parseArabicSectionImport(
    imp.arabicSectionImportTemplate(),
  );
  assert.equal(template.items.length, 0);
  assert.equal(template.errors.length, 4);
});

test("template is valid JSON with the 4 sections in order", () => {
  const value = JSON.parse(imp.arabicSectionImportTemplate());
  assert.equal(value.category, "Madrasa class_6_8");
  assert.equal(value.subject, arabic.ARABIC_1ST_68_SUBJECT);
  assert.deepEqual(
    value.items.map((i) => i.section),
    ["alif", "ba", "jim", "dal"],
  );
});
