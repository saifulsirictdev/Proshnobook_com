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

test("exactly the ten madrasa Arabic 1st/2nd paper pairs are covered", () => {
  // ৬ষ্ঠ/৭ম/৮ম separate (2 each) + দাখিল ৯-১০ (2) + আলিম (2).
  assert.equal(arabic.MADRASA_ARABIC_PAPERS.length, 10);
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

test("dakhil 6-8 arabic 1st catalog has only the four section topics", () => {
  const entry = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_8");
  const subject = entry.subjects.find(
    (s) => s.name === arabic.ARABIC_1ST_68_SUBJECT,
  );
  assert.ok(subject, "subject must exist verbatim in catalog");
  // Four section categories first, in الف→ب→ج→د order, marks total 100.
  assert.deepEqual(
    subject.chapters.slice(0, 4),
    arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic),
  );
  assert.equal(arabic.ARABIC_1ST_68_TOTAL_MARKS, 100);
  assert.equal(arabic.ARABIC_1ST_68_MINUTES, 180);
  // Owner decision: category list is ONLY Alif-Dal; generic topics removed
  // from the catalog (their DB rows remain, just unlisted/unselectable).
  assert.equal(subject.chapters.length, 4);
  assert.deepEqual(subject.chapters, arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic));
});

test("section pick: one random item per section, order preserved", () => {
  const topics = arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  const rows = topics.flatMap((topic, i) => [
    { id: `s${i}a`, topic, correct: "", options: { stimulus: "নস", subQuestions: { k: "ক" } } },
    { id: `s${i}b`, topic, correct: "", options: {} },
  ]);
  // random()=0 picks first of each pool; order is section order.
  assert.deepEqual(arabic.pickArabicSectionItems(rows, () => 0), {
    ok: true,
    ids: ["s0a", "s1a", "s2a", "s3a"],
  });
  // random near 1 picks last of each pool.
  assert.deepEqual(arabic.pickArabicSectionItems(rows, () => 0.999).ids, [
    "s0b",
    "s1b",
    "s2b",
    "s3b",
  ]);
});

test("section pick: missing sections named, MCQ rows never eligible", () => {
  const topics = arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  const rows = [
    { id: "a", topic: topics[0], correct: "", options: {} },
    // MCQ row in section ب must not count as a section item.
    {
      id: "mcq",
      topic: topics[1],
      correct: "A",
      options: { A: "ক", B: "খ", C: "গ", D: "ঘ" },
    },
    { id: "old", topic: "নস (গদ্যাংশ ও পদ্যাংশ) থেকে প্রশ্নোত্তর", correct: "", options: {} },
  ];
  const pick = arabic.pickArabicSectionItems(rows, () => 0);
  assert.equal(pick.ok, false);
  assert.deepEqual(pick.missing, [topics[1], topics[2], topics[3]]);
  assert.match(arabic.arabicSectionMissingMessage(pick.missing), /النظم/);
});

test("only section subjects (6/7/8 + 9-10, 1st+2nd) written leave the ready-JSON rule", () => {
  const cat = arabic.ARABIC_1ST_68_CATEGORY;
  for (const sub of [arabic.ARABIC_1ST_68_SUBJECT, arabic.ARABIC_2ND_68_SUBJECT]) {
    assert.equal(arabic.isArabicSectionSubject(cat, sub), true);
    assert.equal(arabic.isMadrasaArabicReadyJson(cat, sub, "CQ"), false);
    assert.equal(arabic.isMadrasaArabicReadyJson(cat, sub, "MCQ"), true);
  }
  assert.equal(arabic.isArabic1st68SectionSubject(cat, arabic.ARABIC_1ST_68_SUBJECT), true);
  assert.equal(arabic.isArabic2nd68SectionSubject(cat, arabic.ARABIC_2ND_68_SUBJECT), true);
  assert.equal(arabic.isArabic2nd68SectionSubject(cat, arabic.ARABIC_1ST_68_SUBJECT), false);
  // Other Arabic papers unchanged for both variants.
  for (const pair of arabic.MADRASA_ARABIC_PAPERS) {
    if (arabic.isArabicSectionSubject(pair.category, pair.subject)) continue;
    assert.equal(arabic.isArabicSectionSubject(pair.category, pair.subject), false);
    assert.equal(arabic.isMadrasaArabicReadyJson(pair.category, pair.subject, "CQ"), true);
    assert.equal(arabic.isMadrasaArabicReadyJson(pair.category, pair.subject, "MCQ"), true);
  }
});

test("dakhil 6-8 arabic 2nd catalog has only the three section topics", () => {
  const entry = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_8");
  const subject = entry.subjects.find(
    (s) => s.name === arabic.ARABIC_2ND_68_SUBJECT,
  );
  assert.ok(subject, "subject must exist verbatim in catalog");
  assert.deepEqual(
    subject.chapters,
    arabic.ARABIC_2ND_68_SECTIONS.map((s) => s.topic),
  );
  assert.deepEqual(
    arabic.ARABIC_2ND_68_SECTIONS.map((s) => s.marks),
    [30, 30, 40],
  );
  assert.equal(arabic.ARABIC_2ND_68_TOTAL_MARKS, 100);
  assert.equal(arabic.ARABIC_2ND_68_MINUTES, 180);
  assert.equal(arabic.ARABIC_2ND_68_CONFIG.shortSubject.startsWith("আরবি ২"), true);
});

test("2nd paper section pick: order, missing named, quota exemption, topics", () => {
  const cat = arabic.ARABIC_1ST_68_CATEGORY;
  const sub = arabic.ARABIC_2ND_68_SUBJECT;
  const topics = arabic.ARABIC_2ND_68_SECTIONS.map((s) => s.topic);
  const rows = topics.flatMap((topic, i) => [
    { id: `q${i}a`, topic, correct: "", options: {} },
    { id: `q${i}b`, topic, correct: "", options: {} },
  ]);
  assert.deepEqual(
    arabic.pickArabicSectionItems(rows, () => 0, arabic.ARABIC_2ND_68_CONFIG),
    { ok: true, ids: ["q0a", "q1a", "q2a"] },
  );
  const missing = arabic.pickArabicSectionItems(
    rows.slice(0, 2),
    () => 0,
    arabic.ARABIC_2ND_68_CONFIG,
  );
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missing, [topics[1], topics[2]]);
  assert.match(arabic.arabicSectionMissingMessage(missing.missing), /الترجمة/);
  // MCQ row in a 2nd-paper section is never a section item.
  const mcqOnly = arabic.pickArabicSectionItems(
    [{ id: "m", topic: topics[0], correct: "A", options: { A: "ক", B: "খ", C: "গ", D: "ঘ" } }],
    () => 0,
    arabic.ARABIC_2ND_68_CONFIG,
  );
  assert.deepEqual(mcqOnly.missing, topics);
  assert.deepEqual(arabic.arabicSectionPreparationTopics(cat, sub), topics);
  assert.deepEqual(
    arabic.arabicSectionPreparationTopics(cat, sub, [topics[2], "পুরোনো টপিক"]),
    [topics[2]],
  );
  assert.deepEqual(
    arabic.restrictArabicSectionTopics(cat, sub, [...topics, "ইলমুস সরফ (সিগাহ, বাহাস ও তাহকিক)"]),
    topics,
  );
  for (const section of arabic.ARABIC_2ND_68_SECTIONS) {
    assert.equal(
      arabic.isArabicSectionPaperItem({ category: cat, subject: sub, topic: section.topic }),
      true,
    );
  }
  // 1st-paper topic under 2nd subject (and vice versa) is not a section item.
  assert.equal(
    arabic.isArabicSectionPaperItem({ category: cat, subject: sub, topic: arabic.ARABIC_1ST_68_SECTIONS[0].topic }),
    false,
  );
});

test("section subject is exempt from AI preparation quota, others are not", () => {
  const cat = arabic.ARABIC_1ST_68_CATEGORY;
  const sub = arabic.ARABIC_1ST_68_SUBJECT;
  const sections = arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  assert.deepEqual(arabic.arabicSectionPreparationTopics(cat, sub), sections);
  assert.deepEqual(
    arabic.arabicSectionPreparationTopics(cat, sub, [sections[0], "পুরোনো টপিক"]),
    [sections[0]],
  );
  assert.equal(arabic.arabicSectionPreparationTopics(cat, "আকাইদ ও ফিকহ"), null);
  // দাখিল ৯-১০ আরবি ১ম is now a section subject too (five sections).
  assert.deepEqual(
    arabic.arabicSectionPreparationTopics("Madrasa class_9_10", sub),
    arabic.ARABIC_1ST_910_SECTIONS.map((x) => x.topic),
  );
  assert.equal(arabic.arabicSectionPreparationTopics("SSC", "গণিত"), null);
});

test("admin topic list for dakhil 6-8 arabic 1st keeps only the four sections", () => {
  const cat = arabic.ARABIC_1ST_68_CATEGORY;
  const sub = arabic.ARABIC_1ST_68_SUBJECT;
  const sections = arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  const merged = [
    ...sections,
    "একবচন ও বহুবচন (المفرد والجمع)",
    "নস (গদ্যাংশ ও পদ্যাংশ) থেকে প্রশ্নোত্তর",
  ];
  assert.deepEqual(arabic.restrictArabic1st68Topics(cat, sub, merged), sections);
  // Other subjects keep their merged catalog+DB topic list untouched.
  assert.deepEqual(
    arabic.restrictArabic1st68Topics(cat, "আকাইদ ও ফিকহ", merged),
    merged,
  );
  // ৯-১০ আরবি ১ম topic list is only its five sections as well.
  assert.deepEqual(
    arabic.restrictArabic1st68Topics("Madrasa class_9_10", sub, merged),
    arabic.ARABIC_1ST_910_SECTIONS.map((x) => x.topic),
  );
});

test("arabic section items are recognised for serial/badge suppression", () => {
  const cat = arabic.ARABIC_1ST_68_CATEGORY;
  const sub = arabic.ARABIC_1ST_68_SUBJECT;
  for (const section of arabic.ARABIC_1ST_68_SECTIONS) {
    assert.equal(
      arabic.isArabicSectionPaperItem({ category: cat, subject: sub, topic: section.topic }),
      true,
    );
  }
  // Old topics, other subjects and other classes keep serial + badge.
  assert.equal(
    arabic.isArabicSectionPaperItem({ category: cat, subject: sub, topic: "একবচন ও বহুবচন (المفرد والجمع)" }),
    false,
  );
  assert.equal(
    arabic.isArabicSectionPaperItem({
      category: "Madrasa class_9_10",
      subject: "আকাইদ ও ফিকহ",
      topic: arabic.ARABIC_1ST_68_SECTIONS[0].topic,
    }),
    false,
  );
  assert.equal(arabic.isArabicSectionPaperItem({ category: "SSC", subject: "গণিত", topic: "১. বাস্তব সংখ্যা" }), false);
});

test("madrasah classes 6, 7, 8 separate with all subjects; 9-10/alim grouped", () => {
  const labels = MADRASA_CLASSES.map((c) => [c.class, c.label]);
  assert.deepEqual(labels.slice(0, 3), [
    ["Madrasa class_6", "দাখিল ৬ষ্ঠ শ্রেণি"],
    ["Madrasa class_7", "দাখিল ৭ম শ্রেণি"],
    ["Madrasa class_8", "দাখিল ৮ম শ্রেণি"],
  ]);
  assert.equal(MADRASA_CLASSES[3].class, "Madrasa class_9_10");
  assert.equal(MADRASA_CLASSES[4].class, "Madrasa class_11_12");
  const names = (i) => MADRASA_CLASSES[i].subjects.map((s) => s.name);
  assert.deepEqual(names(0), names(2));
  assert.deepEqual(names(1), names(2));
  assert.equal(names(2).length, 4);
  // Section system per class; legacy grouped key is not a section class.
  for (const cat of ["Madrasa class_6", "Madrasa class_7", "Madrasa class_8"]) {
    assert.equal(arabic.isArabicSectionSubject(cat, arabic.ARABIC_1ST_68_SUBJECT), true);
    assert.equal(arabic.isArabicSectionSubject(cat, arabic.ARABIC_2ND_68_SUBJECT), true);
    assert.equal(arabic.arabicSectionSubjectConfig(cat, arabic.ARABIC_1ST_68_SUBJECT).category, cat);
  }
  assert.equal(arabic.isArabicSectionSubject("Madrasa class_6_8", arabic.ARABIC_1ST_68_SUBJECT), false);
  // Ready-JSON pairs include 6/7/8 arabic papers.
  for (const cat of ["Madrasa class_6", "Madrasa class_7", "Madrasa class_8"])
    assert.equal(arabic.isMadrasaArabicPaper(cat, arabic.ARABIC_1ST_68_SUBJECT), true);
});

test("dakhil 9-10 arabic 1st catalog has only the five 20-mark sections", () => {
  const entry = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_9_10");
  const subject = entry.subjects.find(
    (s) => s.name === arabic.ARABIC_1ST_910_SUBJECT,
  );
  assert.ok(subject, "subject must exist verbatim in catalog");
  assert.deepEqual(subject.chapters, [
    "(الف) النص المدروس (২০ নম্বর)",
    "(ب) النص غير المدروس (২০ নম্বর)",
    "(ج) قسم النظم (২০ নম্বর)",
    "(د) اختبار المفردات (২০ নম্বর)",
    "(هـ) اختبار الكتابة (২০ নম্বর)",
  ]);
  assert.deepEqual(
    arabic.ARABIC_1ST_910_SECTIONS.map((s) => [s.id, s.key, s.marks]),
    [
      ["d910_ar1_sec_alif", "alif", 20],
      ["d910_ar1_sec_ba", "ba", 20],
      ["d910_ar1_sec_jim", "jim", 20],
      ["d910_ar1_sec_dal", "dal", 20],
      ["d910_ar1_sec_ha", "ha", 20],
    ],
  );
  const config = arabic.ARABIC_1ST_910_CONFIG;
  assert.equal(config.category, "Madrasa class_9_10");
  assert.equal(config.totalMarks, 100);
  assert.equal(config.minutes, 180);
  assert.equal(arabic.isArabic1st910SectionSubject(config.category, config.subject), true);
  assert.equal(arabic.isArabicSectionSubject(config.category, config.subject), true);
  // Written section-assembled, not ready-JSON; MCQ variant stays out of
  // the section rule (written-only subject, MCQ button hidden upstream).
  assert.equal(arabic.isMadrasaArabicReadyJson(config.category, config.subject, "CQ"), false);
  // ৯-১০ আরবি ২য় পত্র is a section subject too now (الف ৫৫ + ب ৪৫);
  // covered in detail by its own test below.
  const second = entry.subjects.find((s) => s.name.startsWith("আরবি ২"));
  assert.equal(second.name, arabic.ARABIC_2ND_910_SUBJECT);
  assert.equal(arabic.isArabicSectionSubject(config.category, second.name), true);
  assert.equal(arabic.isMadrasaArabicReadyJson(config.category, second.name, "CQ"), false);
  // Admin topic list + serial/badge suppression cover the five sections.
  assert.deepEqual(
    arabic.restrictArabicSectionTopics(config.category, config.subject, [
      ...subject.chapters,
      "পঠিত ও অপঠিত নস (গদ্যাংশ) থেকে প্রশ্নোত্তর",
    ]),
    subject.chapters,
  );
  for (const section of arabic.ARABIC_1ST_910_SECTIONS)
    assert.equal(
      arabic.isArabicSectionPaperItem({
        category: config.category,
        subject: config.subject,
        topic: section.topic,
      }),
      true,
    );
  // Class-8 dal topic under ৯-১০ (and vice versa) is not this paper.
  assert.equal(
    arabic.isArabicSectionPaperItem({
      category: config.category,
      subject: config.subject,
      topic: arabic.ARABIC_1ST_68_SECTIONS[3].topic,
    }),
    false,
  );
});

test("9-10 section pick: order الف→هـ, note items never eligible", () => {
  const config = arabic.ARABIC_1ST_910_CONFIG;
  const topics = config.sections.map((s) => s.topic);
  const note = (id, topic) => ({
    id,
    topic,
    correct: "",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: false } },
  });
  const full = (id, topic) => ({
    id,
    topic,
    correct: "",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: true } },
  });
  // Note item first in every pool: pick must skip it for the full section.
  const rows = topics.flatMap((topic, i) => [
    note(`note${i}`, topic),
    full(`full${i}`, topic),
    // Admin manual add (no provenance) is eligible by default.
    { id: `manual${i}`, topic, correct: "", options: {} },
  ]);
  assert.deepEqual(arabic.pickArabicSectionItems(rows, () => 0, config), {
    ok: true,
    ids: ["full0", "full1", "full2", "full3", "full4"],
  });
  assert.deepEqual(
    arabic.pickArabicSectionItems(rows, () => 0.999, config).ids,
    ["manual0", "manual1", "manual2", "manual3", "manual4"],
  );
  // A section with only note questions is missing, named in Bengali.
  const noteOnly = topics.map((topic, i) => note(`n${i}`, topic));
  const pick = arabic.pickArabicSectionItems(noteOnly, () => 0, config);
  assert.equal(pick.ok, false);
  assert.deepEqual(pick.missing, topics);
  assert.match(arabic.arabicSectionMissingMessage(pick.missing), /اختبار الكتابة/);
  // Eligibility helper: absent/true in, explicit false out.
  assert.equal(arabic.arabicSectionAutoModelEligible(undefined), true);
  assert.equal(arabic.arabicSectionAutoModelEligible({}), true);
  assert.equal(
    arabic.arabicSectionAutoModelEligible({ _provenance: { autoModelEligible: true } }),
    true,
  );
  assert.equal(
    arabic.arabicSectionAutoModelEligible({ _provenance: { autoModelEligible: false } }),
    false,
  );
  // Class 8 pick also respects the marker (same storage, no regression).
  const topics68 = arabic.ARABIC_1ST_68_SECTIONS.map((s) => s.topic);
  const rows68 = topics68.flatMap((topic, i) => [
    note(`xnote${i}`, topic),
    { id: `xfull${i}`, topic, correct: "", options: {} },
  ]);
  assert.deepEqual(arabic.pickArabicSectionItems(rows68, () => 0).ids, [
    "xfull0",
    "xfull1",
    "xfull2",
    "xfull3",
  ]);
});

test("9-10 section model settings: header class, 100 marks, 3 hours, 5 items", () => {
  const { arabicSectionModelSettings } = require("../lib/auto-model-paper.ts");
  const s = arabicSectionModelSettings(
    "Madrasa class_9_10",
    arabic.ARABIC_1ST_910_SUBJECT,
  );
  assert.equal(s.info.cls, "দাখিল ৯ম - ১০ম শ্রেণি");
  assert.equal(s.info.subject, "আরবি ১ম পত্র");
  assert.equal(s.info.marks, "100");
  assert.equal(s.info.minutes, "৩ ঘণ্টা");
  assert.equal(s.cfg.expectedCQ, 5);
  assert.equal(s.cfg.expectedMCQ, 0);
  assert.match(s.info.instr, /اختبار الكتابة ২০/);
});

test("dakhil 9-10 arabic 2nd catalog has only the two sections 55+45", () => {
  const entry = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_9_10");
  const subject = entry.subjects.find(
    (s) => s.name === arabic.ARABIC_2ND_910_SUBJECT,
  );
  assert.ok(subject, "subject must exist verbatim in catalog");
  // Subject string identical to class 6/7/8 ২য় পত্র — pair distinguishes.
  assert.equal(arabic.ARABIC_2ND_910_SUBJECT, arabic.ARABIC_2ND_68_SUBJECT);
  assert.deepEqual(subject.chapters, [
    "(الف) القواعد (৫৫ নম্বর)",
    "(ب) الترجمة والإنشاء (৪৫ নম্বর)",
  ]);
  assert.deepEqual(
    arabic.ARABIC_2ND_910_SECTIONS.map((s) => [s.id, s.key, s.marks]),
    [
      ["d910_ar2_sec_qawaid", "qawaid", 55],
      ["d910_ar2_sec_tarjama", "tarjama", 45],
    ],
  );
  const config = arabic.ARABIC_2ND_910_CONFIG;
  assert.equal(config.paper, "2nd");
  assert.equal(config.category, "Madrasa class_9_10");
  assert.equal(config.subject, arabic.ARABIC_2ND_910_SUBJECT);
  assert.equal(config.totalMarks, 100);
  assert.equal(config.minutes, 180);
  assert.equal(
    arabic.isArabic2nd910SectionSubject(config.category, config.subject),
    true,
  );
  assert.equal(
    arabic.isArabic2nd910SectionSubject("Madrasa class_8", config.subject),
    false,
  );
  assert.equal(arabic.isArabicSectionSubject(config.category, config.subject), true);
  // Written section-assembled, not ready-JSON; MCQ variant stays out of
  // the section rule (written-only subject, MCQ button hidden upstream).
  assert.equal(arabic.isMadrasaArabicReadyJson(config.category, config.subject, "CQ"), false);
  assert.equal(arabic.isMadrasaArabicReadyJson(config.category, config.subject, "MCQ"), true);
  // Registry: 6/7/8 x (1st,2nd) + 9-10 x (1st,2nd) = 8 configs.
  assert.equal(arabic.ARABIC_SECTION_SUBJECTS.length, 8);
  assert.deepEqual(
    arabic.arabicSectionConfigFor("2nd", "Madrasa class_9_10"),
    config,
  );
  // No fallthrough to the class-8 ৩০/৩০/৪০ sections.
  assert.notDeepEqual(
    config.sections.map((s) => s.marks),
    [30, 30, 40],
  );
  // Admin topic list is only the two sections; old generic DB topics
  // stay unlisted.
  assert.deepEqual(
    arabic.restrictArabicSectionTopics(config.category, config.subject, [
      ...subject.chapters,
      "ইলমুস সরফ (তাহকিক, সিগাহ ও তালিল)",
      "রচনা লিখন (المقالة)",
    ]),
    subject.chapters,
  );
  // Preparation/quota exemption lists the two sections.
  assert.deepEqual(
    arabic.arabicSectionPreparationTopics(config.category, config.subject),
    subject.chapters,
  );
  // Serial/badge suppression covers both sections under ৯-১০…
  for (const section of arabic.ARABIC_2ND_910_SECTIONS)
    assert.equal(
      arabic.isArabicSectionPaperItem({
        category: config.category,
        subject: config.subject,
        topic: section.topic,
      }),
      true,
    );
  // …but class-8 ২য় topics under ৯-১০ (and ৯-১০ topics under class 8)
  // are not this paper's section items.
  for (const section of arabic.ARABIC_2ND_68_SECTIONS)
    assert.equal(
      arabic.isArabicSectionPaperItem({
        category: config.category,
        subject: config.subject,
        topic: section.topic,
      }),
      false,
    );
  for (const section of arabic.ARABIC_2ND_910_SECTIONS)
    assert.equal(
      arabic.isArabicSectionPaperItem({
        category: "Madrasa class_8",
        subject: config.subject,
        topic: section.topic,
      }),
      false,
    );
  // Alim Arabic papers unchanged: ready-JSON, no section config.
  const alim = MADRASA_CLASSES.find((c) => c.class === "Madrasa class_11_12");
  for (const s of alim.subjects.filter((x) => x.name.startsWith("আরবি"))) {
    assert.equal(arabic.isArabicSectionSubject(alim.class, s.name), false);
    assert.equal(arabic.isMadrasaArabicReadyJson(alim.class, s.name, "CQ"), true);
  }
});

test("9-10 2nd section pick: order الف→ب, note items never eligible", () => {
  const config = arabic.ARABIC_2ND_910_CONFIG;
  const topics = config.sections.map((s) => s.topic);
  const note = (id, topic) => ({
    id,
    topic,
    correct: "",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: false } },
  });
  const full = (id, topic) => ({
    id,
    topic,
    correct: "",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: true } },
  });
  const rows = topics.flatMap((topic, i) => [
    note(`note${i}`, topic),
    full(`full${i}`, topic),
    { id: `manual${i}`, topic, correct: "", options: {} },
  ]);
  assert.deepEqual(arabic.pickArabicSectionItems(rows, () => 0, config), {
    ok: true,
    ids: ["full0", "full1"],
  });
  assert.deepEqual(arabic.pickArabicSectionItems(rows, () => 0.999, config).ids, [
    "manual0",
    "manual1",
  ]);
  // MCQ row in a section is never a section item.
  const mcqOnly = arabic.pickArabicSectionItems(
    [
      { id: "m", topic: topics[0], correct: "A", options: { A: "ক", B: "খ", C: "গ", D: "ঘ" } },
      full("t", topics[1]),
    ],
    () => 0,
    config,
  );
  assert.deepEqual(mcqOnly.missing, [topics[0]]);
  // Note-only sections are missing, named in the Bengali message.
  const pick = arabic.pickArabicSectionItems(
    topics.map((topic, i) => note(`n${i}`, topic)),
    () => 0,
    config,
  );
  assert.equal(pick.ok, false);
  assert.deepEqual(pick.missing, topics);
  assert.match(arabic.arabicSectionMissingMessage(pick.missing), /القواعد \(৫৫ নম্বর\)/);
  assert.match(arabic.arabicSectionMissingMessage(pick.missing), /الترجمة والإنشاء \(৪৫ নম্বর\)/);
});

test("9-10 2nd section model settings: header class, 100 marks, 3 hours, 2 items", () => {
  const { arabicSectionModelSettings } = require("../lib/auto-model-paper.ts");
  const s = arabicSectionModelSettings(
    "Madrasa class_9_10",
    arabic.ARABIC_2ND_910_SUBJECT,
  );
  assert.equal(s.info.cls, "দাখিল ৯ম - ১০ম শ্রেণি");
  assert.ok(s.info.subject.startsWith("আরবি ২"));
  assert.equal(s.info.marks, "100");
  assert.equal(s.info.minutes, "৩ ঘণ্টা");
  assert.equal(s.cfg.expectedCQ, 2);
  assert.equal(s.cfg.expectedMCQ, 0);
  assert.match(s.info.instr, /القواعد ৫৫/);
  assert.match(s.info.instr, /الترجمة والإنشاء ৪৫/);
});

test("paper order: configured section order regardless of stored SQ/CQ type", () => {
  const item = (id, config, section, type) => ({
    id,
    category: config.category,
    subject: config.subject,
    topic: config.sections[section].topic,
    type,
  });
  // Live FAIL 2026-12-17: 9-10 2nd ب (CQ) rendered before الف (SHORT)
  // under generic ক/খ-বিভাগ headings. Configured order must win.
  const c9102 = arabic.ARABIC_2ND_910_CONFIG;
  assert.deepEqual(
    arabic
      .arabicSectionPaperItems([
        item("ba", c9102, 1, "CQ"),
        item("alif", c9102, 0, "SHORT"),
      ])
      .map((q) => q.id),
    ["alif", "ba"],
  );
  // Class 8 both papers and 9-10 1st: reversed input, mixed types,
  // stable within a section.
  for (const config of [
    arabic.ARABIC_1ST_68_CONFIG,
    arabic.ARABIC_2ND_68_CONFIG,
    arabic.ARABIC_1ST_910_CONFIG,
  ]) {
    const reversed = config.sections
      .map((_, i) => item(`s${i}`, config, i, i % 2 ? "CQ" : "SHORT"))
      .reverse();
    assert.deepEqual(
      arabic.arabicSectionPaperItems(reversed).map((q) => q.id),
      config.sections.map((_, i) => `s${i}`),
    );
  }
  const dup = [
    item("b1", c9102, 1, "CQ"),
    item("a1", c9102, 0, "SHORT"),
    item("a2", c9102, 0, "CQ"),
  ];
  assert.deepEqual(
    arabic.arabicSectionPaperItems(dup).map((q) => q.id),
    ["a1", "a2", "b1"],
  );
  // Non-Arabic / mixed papers keep generic type grouping (null).
  assert.equal(arabic.arabicSectionPaperItems([]), null);
  assert.equal(
    arabic.arabicSectionPaperItems([
      { id: "x", category: "SSC", subject: "গণিত", topic: "বীজগণিত" },
    ]),
    null,
  );
  assert.equal(
    arabic.arabicSectionPaperItems([
      item("a", c9102, 0, "SHORT"),
      { id: "x", category: "SSC", subject: "গণিত", topic: "বীজগণিত" },
    ]),
    null,
  );
});
