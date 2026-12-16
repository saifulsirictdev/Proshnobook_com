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
const { translateHeaderText, convertHeaderDigits } = require(
  path.join(root, "lib/header-translate.ts"),
);

test("class labels translate both directions, all Madrasah/NCTB forms", () => {
  assert.equal(translateHeaderText("দাখিল ৮ম শ্রেণি", "en"), "Dakhil Class 8");
  assert.equal(
    translateHeaderText("দাখিল ৮ম শ্রেণি", "ar"),
    "الداخل: الصف الثامن",
  );
  assert.equal(translateHeaderText("Dakhil Class 8", "bn"), "দাখিল ৮ম শ্রেণি");
  assert.equal(
    translateHeaderText("الداخل: الصف الثامن", "bn"),
    "দাখিল ৮ম শ্রেণি",
  );
  assert.equal(translateHeaderText("অষ্টম শ্রেণি", "en"), "Class 8");
  assert.equal(translateHeaderText("Class 6", "bn"), "ষষ্ঠ শ্রেণি");
  assert.equal(translateHeaderText("Class 6", "ar"), "الصف السادس");
  assert.equal(
    translateHeaderText("দাখিল ৯ম - ১০ম শ্রেণি", "en"),
    "Dakhil Class 9–10",
  );
  assert.equal(
    translateHeaderText("Dakhil Class 9–10", "bn"),
    "দাখিল ৯ম - ১০ম শ্রেণি",
  );
  assert.equal(
    translateHeaderText("আলিম ১১শ - ১২শ শ্রেণি", "ar"),
    "العالم: الصفوف ١١–١٢",
  );
});

test("catalog subjects translate both directions", () => {
  assert.equal(
    translateHeaderText("আরবি ২য় পত্র (কাওয়াইদুল লুগাতিল আরাবিয়্যাহ)", "en"),
    "Arabic 2nd Paper",
  );
  assert.equal(
    translateHeaderText("আরবি ১ম পত্র", "ar"),
    "اللغة العربية: الورقة الأولى",
  );
  assert.equal(
    translateHeaderText("Arabic 1st Paper", "bn"),
    "আরবি ১ম পত্র",
  );
  assert.equal(translateHeaderText("গণিত", "en"), "Mathematics");
  assert.equal(translateHeaderText("Mathematics", "bn"), "গণিত");
  assert.equal(
    translateHeaderText("কুরআন মাজিদ ও তাজভিদ", "ar"),
    "القرآن المجيد والتجويد",
  );
});

test("exam names translate both directions", () => {
  assert.equal(
    translateHeaderText("মডেল টেস্ট — অনুশীলন", "en"),
    "Model Test — Practice",
  );
  assert.equal(
    translateHeaderText("Model Test — Practice", "bn"),
    "মডেল টেস্ট — অনুশীলন",
  );
  assert.equal(
    translateHeaderText("অর্ধ-বার্ষিক পরীক্ষা", "en"),
    "Half-Yearly Examination",
  );
  assert.equal(
    translateHeaderText("বার্ষিক পরীক্ষা", "ar"),
    "الامتحان السنوي",
  );
  assert.equal(
    translateHeaderText("Annual Examination", "bn"),
    "বার্ষিক পরীক্ষা",
  );
});

test("time and marks convert numerals and units", () => {
  assert.equal(translateHeaderText("৩ ঘণ্টা", "en"), "3 hours");
  assert.equal(translateHeaderText("৩ ঘণ্টা", "ar"), "٣ ساعات");
  assert.equal(translateHeaderText("3 hours", "bn"), "৩ ঘণ্টা");
  assert.equal(translateHeaderText("١٠٠", "bn"), "১০০");
  assert.equal(translateHeaderText("১০০", "en"), "100");
  assert.equal(translateHeaderText("১০০", "ar"), "١٠٠");
  assert.equal(translateHeaderText("৩০ মিনিট", "en"), "30 minutes");
  assert.equal(convertHeaderDigits("২০২৭", "en"), "2027");
});

test("institution words translate, proper nouns stay unchanged", () => {
  assert.equal(
    translateHeaderText("প্রশ্নবুক.কম উচ্চ বিদ্যালয় ও কলেজ", "en"),
    "Proshnobook.com High School and College",
  );
  assert.equal(
    translateHeaderText("এস এন পি উচ্চ বিদ্যালয় ও কলেজ", "en"),
    "এস এন পি High School and College",
  );
  assert.equal(
    translateHeaderText("দারুল উলুম মাদরাসা", "en"),
    "দারুল উলুম Madrasah",
  );
  assert.equal(translateHeaderText("SAIFUL SIR", "ar"), "SAIFUL SIR");
});

test("switching back restores known values", () => {
  for (const value of [
    "দাখিল ৮ম শ্রেণি",
    "আরবি ২য় পত্র",
    "মডেল টেস্ট — অনুশীলন",
    "৩ ঘণ্টা",
    "১০০",
  ]) {
    assert.equal(
      translateHeaderText(translateHeaderText(value, "en"), "bn"),
      value,
    );
  }
});

test("translated subjects are bracket-free, no Bengali left (catalog audit)", () => {
  const bn = /[\u0980-\u09ff]/;
  // Exact screenshot case: catalog spelling uses precomposed য়.
  assert.equal(
    translateHeaderText(
      "আরবি ১ম পত্র (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)",
      "ar",
    ),
    "اللغة العربية: الورقة الأولى",
  );
  assert.equal(
    translateHeaderText(
      "আরবি ২য় পত্র (কাওয়াইদুল লুগাতিল আরাবিয়্যাহ)",
      "ar",
    ),
    "اللغة العربية: الورقة الثانية",
  );
  assert.equal(
    translateHeaderText(
      "আরবি ১ম পত্র (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)",
      "en",
    ),
    "Arabic 1st Paper",
  );
  // Every Madrasah catalog subject.
  const madrasah = JSON.parse(
    fs.readFileSync(path.join(root, "lib/madrasah-curriculum.json"), "utf8"),
  ).madrasah_curriculum;
  const subjects = new Set();
  for (const cls of madrasah)
    for (const sub of cls.subjects) subjects.add(sub.subject_bn);
  // Every NCTB catalog subject name.
  const nctb = fs.readFileSync(path.join(root, "lib/nctb-data.ts"), "utf8");
  for (const m of nctb.matchAll(/name:\s*"([^"]+)"/g)) subjects.add(m[1]);
  assert.ok(subjects.size > 50, `catalog subjects found: ${subjects.size}`);
  for (const subject of subjects) {
    for (const lang of ["en", "ar"]) {
      const out = translateHeaderText(subject, lang);
      assert.ok(
        !bn.test(out),
        `${subject} -> ${lang}: Bengali left in "${out}"`,
      );
      assert.ok(
        !/\([^)]*\)/.test(out) || !bn.test(out),
        `${subject} -> ${lang}: bracket Bengali in "${out}"`,
      );
    }
  }
  // Bangla format unchanged.
  assert.equal(
    translateHeaderText(
      "আরবি ১ম পত্র (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)",
      "bn",
    ),
    "আরবি ১ম পত্র (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)",
  );
});
