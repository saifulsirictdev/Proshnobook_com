const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./helpers/class8-reference.cjs");
const {
  fitBoardScale,
  enterBoardFullscreen,
  exitBoardFullscreen,
  boardFullscreenElement,
} = require("../lib/board-fullscreen.ts");
test("board fills the largest centered aspect-fit slot in portrait/landscape/large screens", () => {
  for (const [width, height] of [
    [390, 844],
    [960, 390],
    [844, 390],
    [1440, 960],
    [2560, 1440],
  ]) {
    const s = fitBoardScale(width, height, 1280, 720, true);
    assert.ok(1280 * s <= width + 0.001 && 720 * s <= height + 0.001);
    assert.ok(
      Math.abs(1280 * s - width) < 0.001 || Math.abs(720 * s - height) < 0.001,
    );
  }
  assert.equal(fitBoardScale(2560, 1440, 1280, 720, true), 2);
  assert.equal(fitBoardScale(2560, 1, 1280, 720, false), 1);
  for (const n of [0, -1, NaN, Infinity])
    assert.equal(fitBoardScale(n, 390, 1280, 720, true), 0);
});
test("fullscreen requests root directly with hidden navigation, never the modal dialog", async () => {
  const calls = [];
  const doc = {
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: async (options) => {
        calls.push(options);
        doc.fullscreenElement = doc.documentElement;
      },
    },
    exitFullscreen: async () => {
      doc.fullscreenElement = null;
    },
  };
  assert.equal(await enterBoardFullscreen(doc), true);
  assert.deepEqual(calls, [{ navigationUI: "hide" }]);
  assert.equal(boardFullscreenElement(doc), doc.documentElement);
  await exitBoardFullscreen(doc);
  assert.equal(boardFullscreenElement(doc), null);
});
test("unsupported/denied APIs keep the viewport fallback usable and exit never throws", async () => {
  assert.equal(await enterBoardFullscreen({ documentElement: {} }), false);
  assert.equal(
    await enterBoardFullscreen({
      documentElement: {
        requestFullscreen: () => Promise.reject(new Error("denied")),
      },
    }),
    false,
  );
  const doc = {
    documentElement: {},
    fullscreenElement: null,
    exitFullscreen: () => {
      throw Error("must not leave other fullscreen");
    },
  };
  doc.fullscreenElement = {};
  await exitBoardFullscreen(doc);
  doc.fullscreenElement = doc.documentElement;
  await exitBoardFullscreen(doc);
});
test("prefixed fullscreen entry/change/exit supported without a standard API", async () => {
  const doc = {
    documentElement: {
      webkitRequestFullscreen: async () => {
        doc.webkitFullscreenElement = doc.documentElement;
      },
    },
    webkitExitFullscreen: async () => {
      doc.webkitFullscreenElement = null;
    },
  };
  assert.equal(await enterBoardFullscreen(doc), true);
  await exitBoardFullscreen(doc);
  assert.equal(boardFullscreenElement(doc), null);
});
