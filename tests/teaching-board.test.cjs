const { test } = require("node:test"),
  assert = require("node:assert/strict");
require("./helpers/class8-reference.cjs");
const b = require("../lib/teaching-board.ts"),
  w = require("../lib/question-word-layout.ts"),
  JSZip = require("jszip");
const mark = (
  tool = "pen",
  points = [
    [10, 10],
    [100, 100],
  ],
) => ({ id: "m1", tool, points, color: "#ffe066", width: 4 });
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=";
test("board pointer normalization is zoom independent and clamps offscreen touches", () => {
  const rect = { left: 10, top: 20, width: 640, height: 360 };
  assert.deepEqual(b.boardPoint(330, 200, rect, 1280, 720), [640, 360]);
  assert.deepEqual(b.boardPoint(-50, 1000, rect, 1280, 720), [0, 720]);
});
test("board schema rejects unsafe markup styles and unbounded payloads", () => {
  assert.ok(b.boardMarkSchema.safeParse(mark()).success);
  for (const patch of [
    { color: "url(javascript:x)" },
    { width: 0 },
    { tool: "html" },
    { points: [[NaN, 10]] },
    { points: [[1500, 10]] },
    { points: Array(1001).fill([0, 0]) },
    { text: "x".repeat(501) },
  ])
    assert.equal(
      b.boardMarkSchema.safeParse({ ...mark(), ...patch }).success,
      false,
    );
  assert.equal(
    b.boardDeckSchema.safeParse({ q: Array(201).fill(mark()) }).success,
    false,
  );
  assert.equal(
    b.boardDeckSchema.safeParse({
      q: Array(60).fill(mark("pen", Array(1000).fill([1, 1]))),
    }).success,
    false,
  );
});
test("per-slide draft is versioned and can contain answer and blank slide ink independently", () => {
  const draft = {
    version: 1,
    signature: "paper1",
    slides: {
      "q:question": [mark()],
      "q:answer": [mark("line")],
      "blank:q:0": [mark("rect")],
    },
  };
  assert.ok(b.boardDraftSchema.safeParse(draft).success);
  assert.equal(
    b.boardDraftSchema.safeParse({ ...draft, version: 2 }).success,
    false,
  );
});
test("undo redo and clear preserve earlier arrays without mutating source questions", () => {
  const first = [mark()],
    second = [...first, { ...mark("rect"), id: "m2" }],
    empty = b.emptyBoardHistory();
  let h = b.commitBoard(empty, first);
  h = b.commitBoard(h, second);
  assert.equal(b.undoBoard(h).present.length, 1);
  assert.equal(b.redoBoard(b.undoBoard(h)).present.length, 2);
  h = b.commitBoard(h, []);
  assert.equal(h.present.length, 0);
  assert.deepEqual(b.undoBoard(h).present, second);
  assert.equal(first.length, 1);
  assert.equal(empty.present.length, 0);
  h = b.commitBoard(b.undoBoard(h), [mark("ellipse")]);
  assert.equal(h.future.length, 0);
  for (let i = 0; i < 40; i++) h = b.commitBoard(h, [mark()]);
  assert.equal(h.past.length, 30);
});
test("eraser hits ink, shape outlines and typed text but not arbitrary background pixels", () => {
  assert.equal(b.boardHit(mark(), [50, 50]), true);
  assert.equal(b.boardHit(mark(), [80, 20]), false);
  assert.equal(b.boardHit(mark("line"), [30, 30]), true);
  assert.equal(b.boardHit(mark("rect"), [10, 50]), true);
  assert.equal(b.boardHit(mark("rect"), [50, 50]), false);
  assert.equal(b.boardHit(mark("ellipse"), [10, 55]), true);
  assert.equal(b.boardHit(mark("ellipse"), [55, 55]), false);
  assert.equal(
    b.boardHit({ ...mark("text", [[20, 60]]), text: "বোর্ড" }, [50, 40]),
    true,
  );
});
test("Word font obfuscation changes only initial 32 bytes and is reversible", () => {
  const font = Uint8Array.from({ length: 128 }, (_, i) => i),
    encoded = w.obfuscateWordFont(font);
  assert.notDeepEqual(encoded.slice(0, 32), font.slice(0, 32));
  assert.deepEqual(encoded.slice(32), font.slice(32));
  assert.deepEqual(w.obfuscateWordFont(encoded), font);
  assert.throws(() => w.obfuscateWordFont(new Uint8Array(4)));
});
test("layout DOCX preserves physical page size, two column coordinates, editable text and font relationship", async () => {
  const text = {
    text: "প্রশ্ন <এক> & উত্তর",
    x: 40,
    y: 150,
    width: 220,
    height: 20,
    font: "Kalpurush",
    fontSize: 16,
    color: "183247",
    bold: true,
    italic: false,
    underline: false,
    strike: false,
  };
  const pages = [
    {
      width: 794,
      height: 1123,
      background: png,
      text: [text, { ...text, x: 420, text: "দ্বিতীয় কলাম" }],
    },
    {
      width: 794,
      height: 1123,
      background: png,
      text: [{ ...text, text: "দ্বিতীয় পৃষ্ঠা" }],
    },
  ];
  const z = await JSZip.loadAsync(
    await (
      await w.packageWordLayout("সম্পাদিত", pages, [
        { name: "Kalpurush", data: new Uint8Array(64) },
      ])
    ).arrayBuffer(),
  );
  const doc = await z.file("word/document.xml").async("string");
  assert.match(doc, /w:w="11910" w:h="16845"/);
  assert.match(doc, /margin-left:30.000pt/);
  assert.match(doc, /margin-left:315.000pt/);
  assert.match(doc, /প্রশ্ন &lt;এক&gt; &amp; উত্তর/);
  assert.equal((doc.match(/<w:txbxContent>/g) || []).length, 3);
  assert.equal((doc.match(/<wp:anchor /g) || []).length, 2);
  assert.ok(z.file("word/fonts/font1.odttf"));
  assert.match(
    await z.file("word/fontTable.xml").async("string"),
    /w:embedRegular/,
  );
  assert.match(
    await z.file("word/_rels/document.xml.rels").async("string"),
    /fontTable.xml/,
  );
});
test("Word layout rejects invalid page/images/text coordinates instead of downloading empty output", async () => {
  await assert.rejects(() => w.packageWordLayout("x", []));
  await assert.rejects(() =>
    w.packageWordLayout("x", [
      { width: 0, height: 10, text: [], background: png },
    ]),
  );
  await assert.rejects(() =>
    w.packageWordLayout("x", [
      { width: 794, height: 1123, text: [], background: "data:text/html,bad" },
    ]),
  );
});

test("Word section preserves setup margins instead of changing the physical print area", async () => {
  const z = await JSZip.loadAsync(
    await (
      await w.packageWordLayout("margins", [
        {
          width: 794,
          height: 1123,
          background: png,
          text: [],
          margins: { top: 40, right: 48, bottom: 32, left: 56 },
        },
      ])
    ).arrayBuffer(),
  );
  assert.match(
    await z.file("word/document.xml").async("string"),
    /<w:pgMar w:top="600" w:right="720" w:bottom="480" w:left="840"/,
  );
  await assert.rejects(() =>
    w.packageWordLayout("bad", [
      {
        width: 794,
        height: 1123,
        background: png,
        text: [],
        margins: { top: 0, right: 900, bottom: 0, left: 0 },
      },
    ]),
  );
});
