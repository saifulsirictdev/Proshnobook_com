const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
require("./helpers/class8-reference.cjs");
const s = require("../lib/question-slides.ts"),
  p = require("../lib/paper-builder.ts"),
  o = require("../lib/question-office-export.ts"),
  JSZip = require("jszip");
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=";
const item = {
  id: "q1",
  text: "একটি প্রশ্ন $\\frac{1}{2}$",
  type: "MCQ",
  correct: "B",
  options: { A: "প্রথম", B: "দ্বিতীয়", C: "তৃতীয়", D: "চতুর্থ" },
  explanation: "ব্যাখ্যা",
};
const q = () =>
  s.slideQuestion(
    structuredClone(item),
    1,
    Object.entries(item.options),
    p.defaults(),
  );
test("defaults retain Kalpurush, own-site theme and projector aspect ratios", () => {
  const d = s.defaultSlideSettings();
  assert.equal(d.font, "kalpurush");
  assert.equal(d.theme, "brand");
  assert.equal(d.layout, "question");
  assert.equal(d.answerSlide, false);
  assert.equal(d.fontSize, 30);
  for (const [r, h] of [
    ["16:9", 720],
    ["16:10", 800],
    ["4:3", 960],
  ])
    assert.deepEqual(s.slideSize(r), { width: 1280, height: h });
  assert.equal(
    new Set(s.slideThemes.map((t) => t.id)).size,
    s.slideThemes.length,
  );
  assert.ok(s.slideThemes.length >= 13);
});
test("settings validate bounds, palettes and closed-vocabulary controls", () => {
  for (const patch of [
    { ratio: "1:1" },
    { fontSize: 0 },
    { fontSize: 65 },
    { imageScale: 500 },
    { theme: "<script>" },
    { font: "remote" },
    { logo: "data:image/svg+xml;base64,evil" },
    { title: "x".repeat(161) },
  ])
    assert.equal(
      s.slideSettingsSchema.safeParse({ ...s.defaultSlideSettings(), ...patch })
        .success,
      false,
    );
});
test("shuffled options retain their own answer key, not the original index", () => {
  const original = structuredClone(item);
  const mapped = s.slideQuestion(
    original,
    1,
    [
      ["D", "চতুর্থ"],
      ["B", "দ্বিতীয়"],
      ["A", "প্রথম"],
      ["C", "তৃতীয়"],
    ],
    p.defaults(),
  );
  assert.equal(mapped.options.filter((x) => x.correct).length, 1);
  assert.equal(mapped.options[1].correct, true);
  assert.equal(mapped.answer, "দ্বিতীয়");
  assert.deepEqual(original, item);
});
test("CQ metadata does not become fake MCQ choices; stimulus and subparts retained once", () => {
  const x = {
    id: "cq",
    type: "CQ",
    text: "মূল উদ্দীপক",
    stimulus: "মূল উদ্দীপক",
    subQuestions: { k: "জ্ঞান", kh: "অনুধাবন", g: "প্রয়োগ", gh: "উচ্চতর" },
    answers: { k: "উত্তর" },
    options: { stimulus: "মূল উদ্দীপক", k: "জ্ঞান" },
  };
  const out = s.slideQuestion(x, 2, Object.entries(x.options), p.defaults());
  assert.equal(out.options.length, 0);
  assert.equal(out.parts.length, 4);
  assert.equal(out.stimulus, "মূল উদ্দীপক");
  assert.equal(out.text, "সৃজনশীল প্রশ্ন");
  assert.equal(out.answer, "k: উত্তর");
});
test("short written solution becomes available answer without fabricating missing answers", () => {
  const out = s.slideQuestion(
    {
      id: "sq",
      text: "বল কী?",
      correct: "",
      type: "SHORT",
      explanation: "ভর ও ত্বরণের গুণফল",
    },
    1,
    [],
    p.defaults(),
  );
  assert.equal(out.answer, "ভর ও ত্বরণের গুণফল");
  assert.equal(
    s.slideQuestion(
      { id: "none", text: "কী?", type: "SHORT" },
      2,
      [],
      p.defaults(),
    ).answer,
    "",
  );
});
test("source labels come only from verified provenance, never a filename/source guess", () => {
  assert.equal(q().source, "");
  const withFake = s.slideQuestion(
    { ...item, source: "Dhaka2026.pdf" },
    1,
    Object.entries(item.options),
    p.defaults(),
  );
  assert.equal(withFake.source, "");
  const withReal = s.slideQuestion(
    {
      ...item,
      provenance: [
        {
          kind: "board",
          board: "sylhet",
          examYear: 2025,
          sourceFile: "real.pdf",
          pdfPage: 1,
          questionNumber: "2",
        },
      ],
    },
    1,
    Object.entries(item.options),
    p.defaults(),
  );
  assert.match(withReal.source, /সিলেট বোর্ড/);
  assert.match(withReal.source, /২০২৫/);
});
test("canonical figures and extra HTTPS attachments survive as movable images without bank edits", () => {
  const x = {
    ...item,
    text: "গ্রাফটি দেখো\n![গতির গ্রাফ](https://proshnobook.com/question-bank/ssc-physics-ch5-v1/test.svg)",
  };
  const paper = p.defaults();
  paper.attachments.q1 = {
    image: "https://example.test/teacher.png",
    division: "",
    important: false,
  };
  const before = JSON.stringify([x, paper]);
  const out = s.slideQuestion(x, 1, Object.entries(item.options), paper);
  assert.equal(out.images.length, 2);
  assert.equal(out.images[0].src, "/question-bank/ssc-physics-ch5-v1/test.svg");
  assert.doesNotMatch(out.text, /!\[/);
  assert.equal(JSON.stringify([x, paper]), before);
});
test("tables remain structured Markdown, not silently lost in figure extraction", () => {
  const text = "তথ্য\n|দিন|মান|\n|---|---|\n|১|২|";
  const out = s.slideQuestion(
    { ...item, text },
    1,
    Object.entries(item.options),
    p.defaults(),
  );
  assert.match(out.text, /\|দিন\|মান\|/);
  assert.match(out.text, /\|১\|২\|/);
  assert.equal(out.images.length, 0);
});
test("invalid attachment schemes are rejected instead of dropping saved figures", () => {
  const paper = p.defaults();
  paper.attachments.q1 = {
    image: "javascript:alert(1)",
    division: "",
    important: false,
  };
  assert.throws(() => s.slideQuestion(item, 1, [], paper), /ছবির/);
  for (const x of [
    "javascript:alert(1)",
    "data:text/html,x",
    "http://unsafe.test/x",
  ])
    assert.equal(s.slideAsset(x), "");
});
test("question, answer and blank slides have stable separate edits and exact sequencing", () => {
  let deck = s.buildDeck([q()], s.defaultSlideSettings());
  assert.equal(deck.length, 1);
  assert.equal(deck[0].kind, "question");
  const settings = { ...s.defaultSlideSettings(), answerSlide: true };
  deck = s.buildDeck([q()], settings, [0]);
  assert.deepEqual(
    deck.map((x) => x.kind),
    ["question", "blank", "answer"],
  );
  assert.equal(new Set(deck.map((x) => x.id)).size, 3);
  assert.deepEqual(
    s.buildDeck([q()], { ...settings, layout: "answer" }).map((x) => x.kind),
    ["answer"],
  );
});
test("deck size boundaries reject, never silently truncate papers", () => {
  assert.throws(() => s.buildDeck([], s.defaultSlideSettings()), /অন্তত/);
  assert.throws(
    () => s.buildDeck(Array(101).fill(q()), s.defaultSlideSettings()),
    /১০০/,
  );
  assert.throws(
    () =>
      s.buildDeck(
        Array.from({ length: 100 }, (_, i) => ({ ...q(), id: "q" + i })),
        { ...s.defaultSlideSettings(), answerSlide: true },
        Array(60).fill(0),
      ),
    /২৫০/,
  );
});
test("dragging/keyboard movements clamp to the canvas, partial boxes validate", () => {
  assert.deepEqual(s.moveSlideBox({ x: 5, y: 30, w: 40 }, 500, -500), {
    x: 60,
    y: 0,
    w: 40,
  });
  assert.equal(
    s.slideEditSchema.safeParse({ boxes: { text: { x: 3, y: 10, w: 94 } } })
      .success,
    true,
  );
  assert.equal(
    s.slideEditSchema.safeParse({ boxes: { text: { x: 50, y: 10, w: 90 } } })
      .success,
    false,
  );
  assert.equal(
    s.slideEditSchema.safeParse({ boxes: { script: { x: 0, y: 0, w: 10 } } })
      .success,
    false,
  );
});
test("slide preferences are isolated from main paper settings and paper identity changes with edits", () => {
  const paper = p.defaults(),
    before = structuredClone(paper),
    sig = s.deckSignature([item], paper);
  const d = s.slideSettingsSchema.parse({
    ...s.defaultSlideSettings(),
    fontSize: 40,
  });
  assert.equal(d.fontSize, 40);
  assert.deepEqual(paper, before);
  assert.equal(s.deckSignature([item], paper), sig);
  assert.notEqual(s.deckSignature([{ ...item, text: "সম্পাদিত" }], paper), sig);
  assert.notEqual(s.deckSignature([item], { ...paper, seed: 123 }), sig);
});
test("saved draft validates version/signature, data bounds and logo type", () => {
  const draft = {
    version: 1,
    signature: "sample",
    settings: s.defaultSlideSettings(),
    edits: { "q1:question": { text: "সম্পাদিত" } },
    blanks: [0],
  };
  assert.equal(s.slideDraftSchema.safeParse(draft).success, true);
  assert.equal(
    s.slideDraftSchema.safeParse({ ...draft, version: 2 }).success,
    false,
  );
  assert.equal(
    s.slideDraftSchema.safeParse({ ...draft, blanks: Array(101).fill(0) })
      .success,
    false,
  );
});
test("OOXML escaping and filenames cannot inject markup or path components", () => {
  assert.equal(
    o.officeXml('<tag a="x">&\u0000'),
    "&lt;tag a=&quot;x&quot;&gt;&amp;",
  );
  assert.equal(o.officeFilename("../a:b?.pptx", "pptx").includes("/"), false);
  assert.equal(o.officeFilename("", "docx"), "প্রশ্নবুক.docx");
});
test("PPTX is a real self-contained Office package with correct slide order, media and ratio", async () => {
  const blob = await o.packagePresentation("বাংলা <পরীক্ষা>", "16:9", [
    { png, description: "প্রথম" },
    { png, description: "দ্বিতীয়" },
  ]);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  assert.ok(zip.file("[Content_Types].xml"));
  assert.ok(zip.file("ppt/slideMasters/slideMaster1.xml"));
  assert.ok(zip.file("ppt/slideLayouts/slideLayout1.xml"));
  assert.ok(zip.file("ppt/theme/theme1.xml"));
  const presentation = await zip.file("ppt/presentation.xml").async("string");
  assert.match(presentation, /cx="12192000" cy="6858000"/);
  assert.equal((presentation.match(/<p:sldId /g) || []).length, 2);
  assert.match(
    await zip.file("ppt/slides/slide2.xml").async("string"),
    /দ্বিতীয়/,
  );
  const image = await zip.file("ppt/media/image1.png").async("uint8array");
  assert.deepEqual([...image.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  for (const key of Object.keys(zip.files).filter((k) => k.endsWith(".rels")))
    assert.doesNotMatch(
      await zip.file(key).async("string"),
      /TargetMode="External"|https?:\/\/evil/,
    );
});
test("all three PPTX projector sizes preserve dimensions", async () => {
  for (const [ratio, height] of [
    ["16:9", 6858000],
    ["16:10", 7620000],
    ["4:3", 9144000],
  ]) {
    const z = await JSZip.loadAsync(
      await (
        await o.packagePresentation("Ratio", ratio, [
          { png, description: "sample" },
        ])
      ).arrayBuffer(),
    );
    assert.match(
      await z.file("ppt/presentation.xml").async("string"),
      new RegExp(`cy="${height}"`),
    );
  }
});
test("PPTX invalid image data and unbounded decks fail without a placeholder file", async () => {
  await assert.rejects(() => o.packagePresentation("x", "16:9", []));
  await assert.rejects(() =>
    o.packagePresentation("x", "16:9", [
      { png: "data:image/svg+xml;base64,x", description: "" },
    ]),
  );
  await assert.rejects(() =>
    o.packagePresentation(
      "x",
      "16:9",
      Array(251).fill({ png, description: "" }),
    ),
  );
});
test("DOCX contains editable escaped Bangla text and embedded image relationships, not renamed HTML", async () => {
  const z = await JSZip.loadAsync(
    await (
      await o.packageWord("বাংলা", [
        [
          { text: "প্রশ্ন <এক>", bold: true },
          { text: " উত্তর", italic: true },
        ],
        [{ image: png, width: 100, height: 50 }],
      ])
    ).arrayBuffer(),
  );
  assert.ok(z.file("word/document.xml"));
  const doc = await z.file("word/document.xml").async("string");
  assert.match(doc, /প্রশ্ন &lt;এক&gt;/);
  assert.match(doc, /<w:b\/>/);
  assert.match(doc, /<w:i\/>/);
  assert.match(doc, /<w:drawing>/);
  assert.match(doc, /r:embed="rId1"/);
  assert.ok(z.file("word/media/image1.png"));
  assert.match(
    await z.file("[Content_Types].xml").async("string"),
    /wordprocessingml.document.main/,
  );
});
test("builder routes both download entries to choices and every export retains server authorization", () => {
  const builder = fs.readFileSync("components/qb-builder.tsx", "utf8"),
    studio = fs.readFileSync("components/question-slides/studio.tsx", "utf8");
  assert.match(builder, /onClick=\{\(\) => setDownloadChoices\(true\)\}/);
  assert.match(builder, /onPrint=\{\(\) => setDownloadChoices\(true\)\}/);
  assert.match(builder, /if \(!\(await authorizeDownload\(\)\)\) return/);
  assert.match(studio, /await authorize\(\)/);
  assert.match(builder, /checkQuestionAccess\([\s\S]*?\.filter\([\s\S]*?source !== "docx_import"[\s\S]*?\.map\(/);
  assert.match(builder, /Passage-সহ English গ্রুপ/);
  assert.doesNotMatch(
    studio,
    /dangerouslySetInnerHTML|walletTransaction|changeWalletFunds/,
  );
});

test("label/title/source controls and per-slide logo overrides are schema validated", () => {
  const d = s.slideSettingsSchema.parse({
    firstTitle: true,
    optionLabels: false,
    separateSizes: true,
    sourceSize: 22,
  });
  assert.equal(d.firstTitle, true);
  assert.equal(d.optionLabels, false);
  assert.equal(d.sourceSize, 22);
  assert.ok(s.slideEditSchema.safeParse({ logo: png }).success);
  assert.ok(s.slideEditSchema.safeParse({ logo: "" }).success);
  assert.equal(
    s.slideEditSchema.safeParse({ logo: "javascript:x" }).success,
    false,
  );
});
