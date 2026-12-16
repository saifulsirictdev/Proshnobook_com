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
const arabic = require("../lib/madrasa-arabic-model.ts");
const premade = require("../lib/premade-model.ts");
const { MADRASA_CLASSES } = require("../lib/madrasa-data.ts");

test("exactly the six madrasa Arabic 1st/2nd paper pairs are covered", () => {
  assert.equal(arabic.MADRASA_ARABIC_PAPERS.length, 6);
  for (const pair of arabic.MADRASA_ARABIC_PAPERS) {
    assert.equal(arabic.isMadrasaArabicPaper(pair.category, pair.subject), true);
    // Pair must exist verbatim in the catalog.
    const entry = MADRASA_CLASSES.find((c) => c.class === pair.category);
    assert.ok(entry.subjects.some((s) => s.name === pair.subject));
  }
  const alim = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_11_12");
  // Alim gained a 2nd paper next to আরবি সাহিত্য; বালাগাত ও মানতিক stays out.
  assert.ok(alim.subjects.length >= 9);
  const balagat = alim.subjects.find((s) => s.name.includes("বালাগাত"));
  assert.equal(
    arabic.isMadrasaArabicPaper("Madrasa class_11_12", balagat.name),
    false,
  );
  const quran = alim.subjects[0];
  assert.equal(
    arabic.isMadrasaArabicPaper("Madrasa class_11_12", quran.name),
    false,
  );
  // Wrong-level pairing and non-madrasa scopes are not covered.
  const [first] = arabic.MADRASA_ARABIC_PAPERS;
  assert.equal(
    arabic.isMadrasaArabicPaper("Madrasa class_11_12", first.subject),
    false,
  );
  assert.equal(arabic.isMadrasaArabicPaper("SSC", "গণিত"), false);
  assert.equal(arabic.isMadrasaArabicPaper("", ""), false);
});

function arabicMcqModel(patch = {}) {
  const pair = arabic.MADRASA_ARABIC_PAPERS[5]; // Alim 2nd paper
  return {
    category: pair.category,
    subject: pair.subject,
    variant: "MCQ",
    title: "আরবি ২য় পত্র MCQ মডেল",
    minutes: 25,
    totalMarks: 25,
    items: [
      {
        id: "q1",
        type: "MCQ",
        text: "প্রশ্ন ১",
        options: { A: "ক", B: "খ", C: "গ", D: "ঘ" },
        correct: "A",
      },
    ],
    ...patch,
  };
}

test("hand-written Arabic JSON without settings imports with defaults filled", () => {
  const model = premade.parsePremadeModel(JSON.stringify(arabicMcqModel()));
  assert.equal(model.settings.info.subject, model.subject);
  assert.equal(model.settings.info.exam, model.title);
  assert.equal(model.settings.info.minutes, "25");
  assert.equal(model.settings.info.marks, "25");
  assert.ok(!model.settings.info.cls.includes("class_"));
  assert.equal(model.settings.cfg.expectedMCQ, 1);
  assert.deepEqual(premade.premadeItemCounts(model.items), {
    MCQ: 1,
    SHORT: 0,
    CQ: 0,
  });
});

test("import rejects dead or malformed models with Bengali errors", () => {
  const bad = (patch) =>
    assert.throws(
      () => premade.parsePremadeModel(JSON.stringify(arabicMcqModel(patch))),
      /[\u0980-\u09FF]/,
    );
  bad({ category: "Madrasa class_99" });
  bad({ subject: "আরবি ৩য় পত্র" });
  bad({ variant: "XX" });
  bad({ items: [] });
  bad({
    items: [
      { id: "q1", type: "MCQ", text: "x", options: { A: "ক" }, correct: "A" },
    ],
  });
  bad({
    items: [
      {
        id: "q1",
        type: "MCQ",
        text: "x",
        options: { A: "ক", B: "ক", C: "গ", D: "ঘ" },
        correct: "A",
      },
    ],
  });
  bad({
    items: [
      {
        id: "q1",
        type: "MCQ",
        text: "x",
        options: { A: "ক", B: "খ", C: "গ", D: "ঘ" },
        correct: "Z",
      },
    ],
  });
  const item = arabicMcqModel().items[0];
  bad({ items: [item, item] }); // duplicate id
  bad({ items: [{ ...item, type: "SHORT" }] }); // MCQ variant, written item
  bad({
    variant: "CQ",
    items: [item], // written variant, MCQ item
  });
  bad({ items: [{ ...item, subject: "অন্য বিষয়" }] });
  assert.throws(() => premade.parsePremadeModel("{not json"), /JSON/);
});

test("written Arabic model with SHORT + CQ counts correctly", () => {
  const pair = arabic.MADRASA_ARABIC_PAPERS[4]; // Alim আরবি সাহিত্য
  const model = premade.parsePremadeModel(
    JSON.stringify({
      category: pair.category,
      subject: pair.subject,
      variant: "CQ",
      title: "আরবি সাহিত্য লিখিত মডেল",
      minutes: 150,
      totalMarks: 50,
      items: [
        { id: "s1", type: "SHORT", text: "সংক্ষিপ্ত প্রশ্ন", marks: 2 },
        {
          id: "c1",
          type: "CQ",
          text: "সৃজনশীল প্রশ্ন",
          stimulus: "নস",
          subQuestions: { k: "ক", kh: "খ", g: "গ", gh: "ঘ" },
          marks: 10,
          partMarks: { k: 1, kh: 2, g: 3, gh: 4 },
        },
      ],
    }),
  );
  assert.deepEqual(premade.premadeItemCounts(model.items), {
    MCQ: 0,
    SHORT: 1,
    CQ: 1,
  });
  assert.equal(model.settings.cfg.expectedCQ, 1);
  assert.equal(model.settings.cfg.expectedSHORT, 1);
});
