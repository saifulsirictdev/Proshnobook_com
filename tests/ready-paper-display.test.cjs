const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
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
const { cleanReadyPaperTitle } = require("../lib/ready-paper-display.ts");

test("strips .pdf from card titles", () => {
  assert.equal(
    cleanReadyPaperTitle("ইসলামের ইতিহাস ও সংস্কৃতি ২য় পত্র.pdf · Part 1"),
    "ইসলামের ইতিহাস ও সংস্কৃতি ২য় পত্র · Part 1",
  );
  assert.equal(cleanReadyPaperTitle("কোনো ফাইল.pdf"), "কোনো ফাইল");
});

test("fixes Wnd typo", () => {
  assert.equal(
    cleanReadyPaperTitle("HSC Bangla Wnd Paper Board Question 2026 · Part 1"),
    "HSC Bangla 2nd Paper Board Question 2026 · Part 1",
  );
});

test("leaves clean titles unchanged", () => {
  assert.equal(
    cleanReadyPaperTitle("যুক্তিবিদ্যা ২য় পত্র টেস্ট পেপার ২০২৬ · Part 1"),
    "যুক্তিবিদ্যা ২য় পত্র টেস্ট পেপার ২০২৬ · Part 1",
  );
});

test("generateQuiz requires ADMIN/TEACHER auth before AI call", () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, "../app/actions/generate-quiz.ts"),
    "utf8",
  );
  const fn = src.slice(src.indexOf("export async function generateQuiz"));
  const authAt = fn.indexOf("await auth()");
  const aiAt = fn.indexOf("api.deepseek.com");
  assert.ok(authAt > -1 && aiAt > -1 && authAt < aiAt);
  assert.match(fn, /role !== "ADMIN" && role !== "TEACHER"/);
});
