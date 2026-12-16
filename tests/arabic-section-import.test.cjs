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
  assert.equal(value.category, "Madrasa class_8");
  assert.equal(value.subject, arabic.ARABIC_1ST_68_SUBJECT);
  assert.deepEqual(
    value.items.map((i) => i.section),
    ["alif", "ba", "jim", "dal"],
  );
});

test("2nd paper file with paper field and qawaid/ikhtibar/tarjama keys", () => {
  const parsed = imp.parseArabicSectionImport(
    JSON.stringify({
      category: "Madrasa class_6_8",
      subject: arabic.ARABIC_2ND_68_SUBJECT,
      paper: "2nd",
      items: [item("qawaid", 1), item("ikhtibar", 1), item("tarjama", 1), item("qawaid", 2)],
    }),
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.paper, "2nd");
  assert.equal(parsed.subject, arabic.ARABIC_2ND_68_SUBJECT);
  assert.deepEqual(parsed.counts, { qawaid: 2, ikhtibar: 1, tarjama: 1 });
  assert.deepEqual(parsed.items.map((i) => i.marks), [30, 30, 40, 30]);
  assert.equal(parsed.items[0].topic, arabic.ARABIC_2ND_68_SECTIONS[0].topic);
});

test("2nd paper inferred from subject, short subject, keys and exact topics", () => {
  const bySubject = imp.parseArabicSectionImport({
    subject: arabic.ARABIC_2ND_68_CONFIG.shortSubject,
    items: [item("tarjama", 1)],
  });
  assert.equal(bySubject.paper, "2nd");
  assert.deepEqual(bySubject.errors, []);
  const byKeys = imp.parseArabicSectionImport({
    items: [item("ikhtibar", 1)],
  });
  assert.equal(byKeys.paper, "2nd");
  assert.deepEqual(byKeys.counts, { qawaid: 0, ikhtibar: 1, tarjama: 0 });
  const byTopic = imp.parseArabicSectionImport({
    items: [item(arabic.ARABIC_2ND_68_SECTIONS[2].topic, 1)],
  });
  assert.equal(byTopic.paper, "2nd");
  assert.equal(byTopic.items[0].sectionKey, "tarjama");
});

test("mixed papers and paper/subject mismatch rejected, 1st files unchanged", () => {
  const mixed = imp.parseArabicSectionImport({
    paper: "2nd",
    items: [item("qawaid", 1), item("alif", 1)],
  });
  assert.equal(mixed.items.length, 1);
  assert.ok(mixed.errors.some((e) => e.includes("এক ফাইলে এক পত্রের")));
  const mismatch = imp.parseArabicSectionImport({
    paper: "1st",
    subject: arabic.ARABIC_2ND_68_SUBJECT,
    items: [item("qawaid", 1)],
  });
  assert.ok(mismatch.errors.some((e) => e.includes("মিলছে না")));
  const badPaper = imp.parseArabicSectionImport({
    paper: "3rd",
    items: [item("alif", 1)],
  });
  assert.ok(badPaper.errors.some((e) => e.includes("paper")));
  // Backward compat: no paper/subject, 1st keys -> 1st paper as before.
  const old = imp.parseArabicSectionImport({ items: [item("ba", 1)] });
  assert.equal(old.paper, "1st");
  assert.equal(old.subject, arabic.ARABIC_1ST_68_SUBJECT);
  assert.deepEqual(old.counts, { alif: 0, ba: 1, jim: 0, dal: 0 });
});

test("2nd paper template is valid JSON, placeholders rejected", () => {
  const value = JSON.parse(imp.arabicSectionImportTemplate("2nd"));
  assert.equal(value.paper, "2nd");
  assert.equal(value.subject, arabic.ARABIC_2ND_68_SUBJECT);
  assert.deepEqual(
    value.items.map((i) => i.section),
    ["qawaid", "ikhtibar", "tarjama"],
  );
  const parsed = imp.parseArabicSectionImport(
    imp.arabicSectionImportTemplate("2nd"),
  );
  assert.equal(parsed.paper, "2nd");
  assert.equal(parsed.items.length, 0);
  assert.equal(parsed.errors.length, 3);
});

test("২য় পত্র qawaid item with Bangla (ক) labels approves as SQ", () => {
  const schema = require("../lib/admin-question-bank-schema.ts");
  const question =
    "(الف) القواعد\nقسم الصرف\n(ক) صرف কাকে বলে? (খ) اسم-এর প্রকার লিখ।";
  const options = { _provenance: { kind: "ARABIC_SECTION_IMPORT" } };
  // Without provenance the legacy heuristic still treats (ক) text as CQ.
  assert.equal(
    schema.bankKind({ correct: "", options: {}, text: question }),
    "CQ",
  );
  assert.equal(
    schema.bankKind({
      correct: "",
      options,
      text: question,
      source: "ADMIN_ARABIC_SECTION_IMPORT",
    }),
    "SQ",
  );
  const parsed = imp.parseArabicSectionImport(
    JSON.stringify({
      subject: arabic.ARABIC_2ND_68_SUBJECT,
      items: [{ section: "qawaid", question, answer: "(ক) উত্তর (খ) উত্তর" }],
    }),
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.paper, "2nd");
  assert.equal(parsed.items[0].topic, "(الف) القواعد (৩০ নম্বর)");
  assert.deepEqual(
    Object.keys(parsed.counts).sort(),
    ["ikhtibar", "qawaid", "tarjama"],
  );
  // Approval completeness simulation (create draft + bankKind) passes.
  const draft = schema.bankDraftSchema.safeParse({
    category: parsed.items[0].category,
    subject: parsed.items[0].subject,
    topic: parsed.items[0].topic,
    type: "SQ",
    lang: "Arabic",
    difficulty: "MEDIUM",
    text: question,
    explanation: "(ক) উত্তর (খ) উত্তর",
    options,
    correct: "",
  });
  assert.equal(draft.success, true);
  // ২য় পত্র section labels/marks are the catalog topics.
  assert.deepEqual(
    arabic.ARABIC_2ND_68_SECTIONS.map((s) => s.topic),
    [
      "(الف) القواعد (৩০ নম্বর)",
      "(ب) اختبار القواعد (৩০ নম্বর)",
      "(ج) الترجمة والإنشاء (৪০ নম্বর)",
    ],
  );
});

test("class selection: file category, UI mismatch, legacy only with class 8", () => {
  const legacy = { category: "Madrasa class_6_8", items: [item("alif", 1)] };
  // Legacy file + UI class 8 (default) -> class 8.
  const okLegacy = imp.parseArabicSectionImport(legacy, { category: "Madrasa class_8" });
  assert.deepEqual(okLegacy.errors, []);
  assert.equal(okLegacy.category, "Madrasa class_8");
  assert.equal(okLegacy.items[0].category, "Madrasa class_8");
  // Legacy file + UI class 6 -> explicit Bengali error.
  const badLegacy = imp.parseArabicSectionImport(legacy, { category: "Madrasa class_6" });
  assert.ok(badLegacy.errors.some((e) => e.includes("অষ্টম শ্রেণির প্রশ্ন")));
  // File class 7 + UI class 7 ok; UI class 8 mismatch error.
  const c7 = { category: "Madrasa class_7", items: [item("ba", 1)] };
  assert.equal(imp.parseArabicSectionImport(c7, { category: "Madrasa class_7" }).category, "Madrasa class_7");
  assert.ok(imp.parseArabicSectionImport(c7, { category: "Madrasa class_8" }).errors.some((e) => e.includes("শ্রেণি মিলছে না")));
  // No category anywhere defaults class 8; template reflects chosen class.
  assert.equal(imp.parseArabicSectionImport({ items: [item("dal", 1)] }).category, "Madrasa class_8");
  assert.equal(JSON.parse(imp.arabicSectionImportTemplate("2nd", "Madrasa class_6")).category, "Madrasa class_6");
});

test("cleaned-heading re-import updates in place; exact duplicate skips; new inserts", () => {
  const body = "১। যে কোনো ২টি প্রশ্নের উত্তর দাও : ৫×২=১০\n(ক) إعلال কয় প্রকার ও কী কী? বর্ণনা কর।";
  const oldText = `মডেল টেস্ট-৫\nদাখিল অষ্টম শ্রেণি\nআরবি দ্বিতীয় পত্র\nসময় : ৩ ঘণ্টা\nপূর্ণমান : ১০০\n(الف) القواعد\nالدرجات: ٣٠\n${body}`;
  const cleaned = `(الف) القواعد\nالدرجات: ٣٠\n${body}`;
  assert.equal(imp.sectionBodyKey(oldText), imp.sectionBodyKey(cleaned));
  const parsed = imp.parseArabicSectionImport({
    category: "Madrasa class_8",
    paper: "2nd",
    items: [
      { section: "qawaid", question: cleaned, answer: "উত্তর" },
      { section: "ikhtibar", question: "(ب) اختبار القواعد\nالدرجات: ٣٠\n৩। নতুন প্রশ্ন", answer: "উত্তর" },
      { section: "tarjama", question: "(ج) الترجمة والإنشاء\nالدرجات: ٤٠\n৪। অনুবাদ কর", answer: "উত্তর" },
    ],
  }, { category: "Madrasa class_8" });
  assert.deepEqual(parsed.errors, []);
  const rows = [
    // Legacy grouped approved row, embedded header -> update + migrate.
    { id: "old1", category: "Madrasa class_6_8", subject: parsed.subject, topic: parsed.items[0].topic, text: oldText, approved: true, source: "ADMIN_ARABIC_SECTION_IMPORT" },
    // Exact approved duplicate in class 8 -> skip.
    { id: "old2", category: "Madrasa class_8", subject: parsed.subject, topic: parsed.items[1].topic, text: parsed.items[1].question, approved: true, source: "ADMIN_ARABIC_SECTION_IMPORT" },
  ];
  const classified = imp.classifyArabicSectionImport(parsed.items, rows);
  assert.deepEqual(classified.map((c) => c.action), ["update", "skip", "new"]);
  assert.equal(classified[0].row.id, "old1");
  // Same cleaned item for class 6 must NOT match legacy/class-8 rows.
  const parsed6 = imp.parseArabicSectionImport({
    category: "Madrasa class_6", paper: "2nd",
    items: [{ section: "qawaid", question: cleaned, answer: "উত্তর" }],
  }, { category: "Madrasa class_6" });
  assert.equal(imp.classifyArabicSectionImport(parsed6.items, rows)[0].action, "new");
  // Exact legacy shapes from the 2026-12-16 class_6_8 rows: marks on
  // the SAME heading line ("(الدرجات-٣٠)" / "(الدرجات : ٣٠)" /
  // "(الدرجات- ৪০)" Bangla digits, والانشاء without hamza). These must
  // body-match the cleaned two-line heading or re-import duplicates.
  const qawaidBody = "قسم الصرف\n১। যে কোনো ২টি প্রশ্নের উত্তর দাও : ৫×২=১০\n(ক) إعلال কয় প্রকার ও কী কী? বর্ণনা কর।";
  for (const legacyHeading of [
    "মডেল টেস্ট-১\n(الف) القواعد (الدرجات-٣٠)",
    "মডেল টেস্ট-৫\n(الف) القواعد (الدرجات : ٣٠)",
  ])
    assert.equal(
      imp.sectionBodyKey(`${legacyHeading}\n${qawaidBody}`),
      imp.sectionBodyKey(`(الف) القواعد\nالدرجات: ٣٠\n${qawaidBody}`),
      legacyHeading,
    );
  const ikhtibarBody = "৩। যে কোনো ৬টি প্রশ্নের উত্তর দাও : ৫×৬=৩০\n(ক) نظر، قتل، شكر ফেলগুলোকে রূপান্তর কর।";
  for (const legacyHeading of [
    "(ب) اختبار القواعد (الدرجات ٣٠)",
    "(ب) اختبار القواعد (الدرجات - ٣٠)",
    "(ب) اختبار القواعد (الدرجات : ٣٠)",
  ])
    assert.equal(
      imp.sectionBodyKey(
        `মডেল টেস্ট-১\nদাখিল অষ্টম শ্রেণি\nবিষয় : আরবি দ্বিতীয় পত্র\nসময় : ৩ ঘণ্টা\nপূর্ণমান : ১০০\n${legacyHeading}\n${ikhtibarBody}`,
      ),
      imp.sectionBodyKey(`(ب) اختبار القواعد\nالدرجات: ٣٠\n${ikhtibarBody}`),
      legacyHeading,
    );
  assert.equal(
    imp.sectionBodyKey(
      `মডেল টেস্ট-১\nদাখিল অষ্টম শ্রেণি\nবিষয় : আরবি দ্বিতীয় পত্র\nসময় : ৩ ঘণ্টা\nপূর্ণমান : ১০০\n(ج) الترجمة والانشاء (الدرجات- ৪০)\n${tarjamaBodyForHeading()}`,
    ),
    imp.sectionBodyKey(
      `(ج) الترجمة والإنشاء\nالدرجات: ٤٠\n${tarjamaBodyForHeading()}`,
    ),
  );
  function tarjamaBodyForHeading() {
    return "৪। বাংলায় অনুবাদ কর (যে কোনো ৫টি)\n(الف) الرجل الكاذب مذموم";
  }
  // Classify: exact legacy qawaid row + cleaned class-8 item -> update.
  const parsedQawaid = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_8",
      paper: "2nd",
      items: [
        {
          section: "qawaid",
          question: `(الف) القواعد\nالدرجات: ٣٠\n${qawaidBody}`,
          answer: "উত্তর",
        },
      ],
    },
    { category: "Madrasa class_8" },
  );
  const legacyQawaidRow = {
    id: "legacy-qawaid-1",
    category: "Madrasa class_6_8",
    subject: parsedQawaid.subject,
    topic: parsedQawaid.items[0].topic,
    text: `মডেল টেস্ট-১\n(الف) القواعد (الدرجات-٣٠)\n${qawaidBody}`,
    approved: true,
    source: "ADMIN_ARABIC_SECTION_IMPORT",
  };
  assert.equal(
    imp.classifyArabicSectionImport(parsedQawaid.items, [legacyQawaidRow])[0]
      .action,
    "update",
  );
  // Tarjama heading restored (old only قسم الانشاء) still body-matches.
  const tarjamaBody = "৪। বাংলায় অনুবাদ কর\n(الف) الرجل الكاذب مذموم";
  assert.equal(
    imp.sectionBodyKey(`মডেল টেস্ট-৬\nقسم الانشاء\n${tarjamaBody}`),
    imp.sectionBodyKey(`(ج) الترجمة والإنشاء\nالدرجات: ٤٠\n${tarjamaBody}`),
  );
});

test("dakhil 9-10 arabic 1st file: category+subject, alif..ha keys, counts", () => {
  const parsed = imp.parseArabicSectionImport(
    JSON.stringify({
      category: "Madrasa class_9_10",
      subject: arabic.ARABIC_1ST_910_SUBJECT,
      paper: "1st",
      items: [
        item("alif", 1),
        item("ba", 1),
        item("jim", 1),
        item("dal", 1),
        item("ha", 1),
        item(arabic.ARABIC_1ST_910_SECTIONS[4].topic, 2),
        item("d910_ar1_sec_dal", 2),
      ],
    }),
    { category: "Madrasa class_9_10" },
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.category, "Madrasa class_9_10");
  assert.equal(parsed.subject, arabic.ARABIC_1ST_910_SUBJECT);
  assert.deepEqual(parsed.counts, { alif: 1, ba: 1, jim: 1, dal: 2, ha: 2 });
  assert.deepEqual(
    parsed.items.map((i) => i.topic),
    [
      "(الف) النص المدروس (২০ নম্বর)",
      "(ب) النص غير المدروس (২০ নম্বর)",
      "(ج) قسم النظم (২০ নম্বর)",
      "(د) اختبار المفردات (২০ নম্বর)",
      "(هـ) اختبار الكتابة (২০ নম্বর)",
      "(هـ) اختبار الكتابة (২০ নম্বর)",
      "(د) اختبار المفردات (২০ নম্বর)",
    ],
  );
  assert.ok(parsed.items.every((i) => i.marks === 20 && i.autoModelEligible));
  // Same keys under class 8 still mean the ৩২/১৮/২০/৩০ sections.
  const class8 = imp.parseArabicSectionImport(
    { category: "Madrasa class_8", items: [item("dal", 9)] },
    { category: "Madrasa class_8" },
  );
  assert.equal(class8.items[0].topic, "(د) اختبار المفردات والكتابة (৩০ নম্বর)");
  // UI/file category mismatch is a Bengali error.
  const mismatch = imp.parseArabicSectionImport(
    { category: "Madrasa class_9_10", items: [item("ha", 1)] },
    { category: "Madrasa class_8" },
  );
  assert.ok(mismatch.errors.some((e) => e.includes("শ্রেণি মিলছে না")));
  // ৯-১০ ২য় পত্র imports too now: qawaid is the ৫৫-mark section here.
  const second = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      subject: arabic.ARABIC_2ND_910_SUBJECT,
      items: [item("qawaid", 1)],
    },
    { category: "Madrasa class_9_10" },
  );
  assert.deepEqual(second.errors, []);
  assert.equal(second.paper, "2nd");
  assert.equal(second.items[0].topic, "(الف) القواعد (৫৫ নম্বর)");
  assert.equal(second.items[0].marks, 55);
  // "ha" without the ৯-১০ category names the right class.
  const haWrongClass = imp.parseArabicSectionImport(
    { items: [item("ha", 1)] },
    { category: "Madrasa class_8" },
  );
  assert.equal(haWrongClass.items.length, 0);
  assert.ok(haWrongClass.errors.some((e) => e.includes("class_9_10")));
});

test("autoModelEligible: false note items, default true, invalid rejected", () => {
  const parsed = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      subject: arabic.ARABIC_1ST_910_SUBJECT,
      items: [
        { ...item("alif", 1), autoModelEligible: false },
        { ...item("alif", 2), autoModelEligible: true },
        item("ba", 1),
      ],
    },
    { category: "Madrasa class_9_10" },
  );
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(
    parsed.items.map((i) => i.autoModelEligible),
    [false, true, true],
  );
  const bad = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      items: [{ ...item("ha", 1), autoModelEligible: "false" }],
    },
    { category: "Madrasa class_9_10" },
  );
  assert.equal(bad.items.length, 0);
  assert.ok(bad.errors.some((e) => e.includes("autoModelEligible")));
  // Same question twice with different flags is still an in-file duplicate.
  const dup = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      items: [
        { ...item("jim", 1), autoModelEligible: false },
        { ...item("jim", 1), autoModelEligible: true },
      ],
    },
    { category: "Madrasa class_9_10" },
  );
  assert.equal(dup.items.length, 1);
  assert.ok(dup.errors.some((e) => e.includes("আগেই আছে")));
});

test("9-10 template: five sections, category/subject, placeholders rejected", () => {
  const value = JSON.parse(
    imp.arabicSectionImportTemplate("1st", "Madrasa class_9_10"),
  );
  assert.equal(value.category, "Madrasa class_9_10");
  assert.equal(value.subject, arabic.ARABIC_1ST_910_SUBJECT);
  assert.deepEqual(
    value.items.map((i) => i.section),
    ["alif", "ba", "jim", "dal", "ha"],
  );
  assert.ok(value.items.every((i) => i.autoModelEligible === true));
  const parsed = imp.parseArabicSectionImport(
    imp.arabicSectionImportTemplate("1st", "Madrasa class_9_10"),
    { category: "Madrasa class_9_10" },
  );
  assert.equal(parsed.items.length, 0);
  assert.equal(parsed.errors.length, 5);
  assert.deepEqual(parsed.counts, { alif: 0, ba: 0, jim: 0, dal: 0, ha: 0 });
});

test("classify respects eligibility flip; exact same flag skips", () => {
  const file = (eligible) =>
    imp.parseArabicSectionImport(
      {
        category: "Madrasa class_9_10",
        subject: arabic.ARABIC_1ST_910_SUBJECT,
        items: [{ ...item("ha", 1), autoModelEligible: eligible }],
      },
      { category: "Madrasa class_9_10" },
    );
  const noteRow = {
    id: "note1",
    category: "Madrasa class_9_10",
    subject: arabic.ARABIC_1ST_910_SUBJECT,
    topic: "(هـ) اختبار الكتابة (২০ নম্বর)",
    text: file(false).items[0].question,
    approved: true,
    source: "ADMIN_ARABIC_SECTION_IMPORT",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: false } },
  };
  // Same text + same flag -> skip; flipped flag -> update in place.
  assert.equal(imp.classifyArabicSectionImport(file(false).items, [noteRow])[0].action, "skip");
  const flipped = imp.classifyArabicSectionImport(file(true).items, [noteRow])[0];
  assert.equal(flipped.action, "update");
  assert.equal(flipped.row.id, "note1");
  // Board row (eligible) re-imported as note also updates, never skips.
  const boardRow = {
    ...noteRow,
    id: "board1",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: true } },
  };
  assert.equal(imp.classifyArabicSectionImport(file(false).items, [boardRow])[0].action, "update");
  // Admin manual row (no provenance = eligible) imported as note updates.
  const manualRow = { ...noteRow, id: "manual1", source: "ADMIN_MANUAL", options: {} };
  assert.equal(imp.classifyArabicSectionImport(file(false).items, [manualRow])[0].action, "update");
  assert.equal(imp.classifyArabicSectionImport(file(true).items, [manualRow])[0].action, "skip");
  // Unapproved import row with flipped flag updates (then approves);
  // unapproved other-source row is never overwritten/auto-approved.
  const pendingImport = { ...noteRow, approved: false };
  assert.equal(imp.classifyArabicSectionImport(file(true).items, [pendingImport])[0].action, "update");
  const pendingOther = { ...manualRow, approved: false };
  assert.equal(imp.classifyArabicSectionImport(file(false).items, [pendingOther])[0].action, "skip");
  // ৯-১০ items never match class-8 rows.
  const class8Row = { ...noteRow, category: "Madrasa class_8" };
  assert.equal(imp.classifyArabicSectionImport(file(false).items, [class8Row])[0].action, "new");
});

test("9-10 heading lines strip for body matching (قسم النظم/المفردات/الكتابة)", () => {
  const body = "١- أجب عن الأسئلة التالية:\n(الف) ما اسمك؟";
  for (const heading of [
    "(ج) قسم النظم\nالدرجات: ٢٠",
    "(ج) قسم النظم (الدرجات-٢٠)",
    "মডেল টেস্ট-১\nদাখিল ৯ম-১০ম শ্রেণি\n(د) اختبار المفردات\nالدرجات: ٢٠",
    "(هـ) اختبار الكتابة (الدرجات : ٢٠)",
    "(ه) اختبار الكتابة\nالدرجات: ٢٠",
  ])
    assert.equal(
      imp.sectionBodyKey(`${heading}\n${body}`),
      imp.sectionBodyKey(body),
      heading,
    );
});

test("dakhil 9-10 arabic 2nd file: category+paper, qawaid/tarjama, counts", () => {
  const parsed = imp.parseArabicSectionImport(
    JSON.stringify({
      category: "Madrasa class_9_10",
      subject: arabic.ARABIC_2ND_910_SUBJECT,
      paper: "2nd",
      items: [
        item("qawaid", 1),
        item("tarjama", 1),
        item(arabic.ARABIC_2ND_910_SECTIONS[1].topic, 2),
        item("d910_ar2_sec_qawaid", 2),
        { ...item("qawaid", 3), autoModelEligible: false },
      ],
    }),
    { category: "Madrasa class_9_10" },
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.paper, "2nd");
  assert.equal(parsed.category, "Madrasa class_9_10");
  assert.equal(parsed.subject, arabic.ARABIC_2ND_910_SUBJECT);
  assert.deepEqual(parsed.counts, { qawaid: 3, tarjama: 2 });
  assert.deepEqual(
    parsed.items.map((i) => [i.topic, i.marks, i.autoModelEligible]),
    [
      ["(الف) القواعد (৫৫ নম্বর)", 55, true],
      ["(ب) الترجمة والإنشاء (৪৫ নম্বর)", 45, true],
      ["(ب) الترجمة والإنشاء (৪৫ নম্বর)", 45, true],
      ["(الف) القواعد (৫৫ নম্বর)", 55, true],
      ["(الف) القواعد (৫৫ নম্বর)", 55, false],
    ],
  );
  // Paper inferred from category + keys alone (no paper/subject field).
  const inferred = imp.parseArabicSectionImport(
    { category: "Madrasa class_9_10", items: [item("tarjama", 9)] },
    { category: "Madrasa class_9_10" },
  );
  assert.deepEqual(inferred.errors, []);
  assert.equal(inferred.paper, "2nd");
  assert.equal(inferred.items[0].marks, 45);
  // Same keys under class 8 still mean the ৩০/৪০ sections.
  const class8 = imp.parseArabicSectionImport(
    { category: "Madrasa class_8", paper: "2nd", items: [item("qawaid", 9), item("tarjama", 9)] },
    { category: "Madrasa class_8" },
  );
  assert.deepEqual(
    class8.items.map((i) => [i.topic, i.marks]),
    [
      ["(الف) القواعد (৩০ নম্বর)", 30],
      ["(ج) الترجمة والإنشاء (৪০ নম্বর)", 40],
    ],
  );
  // "ikhtibar" does not exist in ৯-১০ ২য়: Bengali error naming ৫৫/৪৫.
  const ikhtibar = imp.parseArabicSectionImport(
    { category: "Madrasa class_9_10", paper: "2nd", items: [item("ikhtibar", 1)] },
    { category: "Madrasa class_9_10" },
  );
  assert.equal(ikhtibar.items.length, 0);
  assert.ok(ikhtibar.errors.some((e) => e.includes("ikhtibar") && e.includes("৫৫")));
  // Class-8 exact topic under ৯-১০ is rejected, not silently remapped.
  const class8Topic = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      paper: "2nd",
      items: [item(arabic.ARABIC_2ND_68_SECTIONS[0].topic, 1)],
    },
    { category: "Madrasa class_9_10" },
  );
  assert.equal(class8Topic.items.length, 0);
  assert.ok(class8Topic.errors.length > 0);
  // ৯-১০ exact topic under class 8 names the right class.
  const topicWrongClass = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_8",
      paper: "2nd",
      items: [item(arabic.ARABIC_2ND_910_SECTIONS[0].topic, 1)],
    },
    { category: "Madrasa class_8" },
  );
  assert.equal(topicWrongClass.items.length, 0);
  assert.ok(topicWrongClass.errors.some((e) => e.includes("class_9_10") && e.includes("২য়")));
  // UI/file category mismatch stays a Bengali error for ২য় too.
  const mismatch = imp.parseArabicSectionImport(
    { category: "Madrasa class_9_10", paper: "2nd", items: [item("qawaid", 1)] },
    { category: "Madrasa class_8" },
  );
  assert.ok(mismatch.errors.some((e) => e.includes("শ্রেণি মিলছে না")));
  // resolveArabicSection: bare shared key = class 8; ৯-১০ topic/id
  // resolve to ৯-১০ even without category context.
  assert.equal(imp.resolveArabicSection("qawaid", "2nd").category, "Madrasa class_8");
  assert.equal(
    imp.resolveArabicSection("(الف) القواعد (৫৫ নম্বর)", "2nd").category,
    "Madrasa class_9_10",
  );
  assert.equal(
    imp.resolveArabicSection("d910_ar2_sec_tarjama").category,
    "Madrasa class_9_10",
  );
  assert.equal(
    imp.resolveArabicSection("tarjama", undefined, "Madrasa class_9_10").marks,
    45,
  );
  assert.deepEqual(imp.ARABIC_2ND_910_SECTION_KEYS, ["qawaid", "tarjama"]);
  assert.deepEqual(imp.arabicImportPaperKeys("2nd", "Madrasa class_9_10"), [
    "qawaid",
    "tarjama",
  ]);
});

test("9-10 2nd template: two sections, category/subject/paper, placeholders rejected", () => {
  const value = JSON.parse(
    imp.arabicSectionImportTemplate("2nd", "Madrasa class_9_10"),
  );
  assert.equal(value.category, "Madrasa class_9_10");
  assert.equal(value.subject, arabic.ARABIC_2ND_910_SUBJECT);
  assert.equal(value.paper, "2nd");
  assert.deepEqual(
    value.items.map((i) => i.section),
    ["qawaid", "tarjama"],
  );
  assert.ok(value.items.every((i) => i.autoModelEligible === true));
  assert.match(value.items[0].question, /الدرجات: ٥٥/);
  assert.match(value.items[1].question, /الدرجات: ٤٥/);
  const parsed = imp.parseArabicSectionImport(
    imp.arabicSectionImportTemplate("2nd", "Madrasa class_9_10"),
    { category: "Madrasa class_9_10" },
  );
  assert.equal(parsed.paper, "2nd");
  assert.equal(parsed.items.length, 0);
  assert.equal(parsed.errors.length, 2);
  assert.deepEqual(parsed.counts, { qawaid: 0, tarjama: 0 });
  // ৯-১০ ১ম template unchanged by the paper branch.
  const first = JSON.parse(
    imp.arabicSectionImportTemplate("1st", "Madrasa class_9_10"),
  );
  assert.deepEqual(
    first.items.map((i) => i.section),
    ["alif", "ba", "jim", "dal", "ha"],
  );
});

test("9-10 2nd classify: idempotent skip, eligibility flip update, class-8 rows never match", () => {
  const file = (eligible) =>
    imp.parseArabicSectionImport(
      {
        category: "Madrasa class_9_10",
        subject: arabic.ARABIC_2ND_910_SUBJECT,
        paper: "2nd",
        items: [{ ...item("qawaid", 1), autoModelEligible: eligible }],
      },
      { category: "Madrasa class_9_10" },
    );
  const row = {
    id: "board910q",
    category: "Madrasa class_9_10",
    subject: arabic.ARABIC_2ND_910_SUBJECT,
    topic: "(الف) القواعد (৫৫ নম্বর)",
    text: file(true).items[0].question,
    approved: true,
    source: "ADMIN_ARABIC_SECTION_IMPORT",
    options: { _provenance: { kind: "ARABIC_SECTION_IMPORT", autoModelEligible: true } },
  };
  // Exact re-import skips (idempotent); flipped flag updates in place.
  assert.equal(imp.classifyArabicSectionImport(file(true).items, [row])[0].action, "skip");
  const flipped = imp.classifyArabicSectionImport(file(false).items, [row])[0];
  assert.equal(flipped.action, "update");
  assert.equal(flipped.row.id, "board910q");
  // Same text under class 8 / legacy grouped rows never matches ৯-১০.
  for (const category of ["Madrasa class_8", "Madrasa class_6_8"])
    assert.equal(
      imp.classifyArabicSectionImport(file(true).items, [{ ...row, category }])[0].action,
      "new",
    );
  // Cleaned board heading (الدرجات ٥٥ on the heading line + Arabic
  // paper header) body-matches the two-line heading: update, no dup.
  const body = "١- أجب بالعربية عن الأسئلة التالية من قسم الصرف (ثلاثة فقط): ٥×٣=١٥\n(الف) ما الصرف؟";
  const boardText = `امتحان الداخل: ٢٠١٨\nالوقت: ٣ ساعات\nالدرجات الكاملة: ١٠٠\n(الف) القواعد: الدرجات ٥٥\n${body}`;
  const cleaned = `(الف) القواعد\nالدرجات: ٥٥\n${body}`;
  assert.equal(imp.sectionBodyKey(boardText), imp.sectionBodyKey(cleaned));
  const tarjamaBody = "٤- ترجم من العربية إلى البنغالية (خمسة فقط): ٢×٥=١٠\n(الف) العلم نور";
  assert.equal(
    imp.sectionBodyKey(`(ب) الترجمة والإنشاء ٤٥\n${tarjamaBody}`),
    imp.sectionBodyKey(`(ب) الترجمة والإنشاء\nالدرجات: ٤٥\n${tarjamaBody}`),
  );
  const cleanedFile = imp.parseArabicSectionImport(
    {
      category: "Madrasa class_9_10",
      paper: "2nd",
      items: [{ section: "qawaid", question: cleaned, answer: "উত্তর" }],
    },
    { category: "Madrasa class_9_10" },
  );
  const boardRow = { ...row, id: "board-heading", text: boardText };
  assert.equal(
    imp.classifyArabicSectionImport(cleanedFile.items, [boardRow])[0].action,
    "update",
  );
});
