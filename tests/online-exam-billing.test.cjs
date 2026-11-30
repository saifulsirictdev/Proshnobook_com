const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/online-exam.cjs");
const { service: s, settings, setup } = h;
const {
  quoteInTransaction,
  walletTransaction,
  changeWalletFunds,
} = require("../lib/wallet.ts");
const { normalizeWallet } = require("../lib/wallet-funds.ts");
beforeEach(() => h.reset());
const create = () => s.createTeacherExam("teacher-one", setup);
const quote = (e) =>
  s.teacherExamPublishQuote("teacher-one", e.code, e.version);
const publish = (e, total = 100) =>
  s.changeTeacherExam("teacher-one", e.code, {
    action: "publish",
    version: e.version,
    expectedTotal: total,
  });
const entries = (prefix) => [...settings].filter(([k]) => k.startsWith(prefix));
const balance = () =>
  JSON.parse(settings.get("wallet:account:teacher-one")).balance;
const seed = (amount) =>
  settings.set(
    "wallet:account:teacher-one",
    JSON.stringify(normalizeWallet({ balance: amount, bonus: amount })),
  );
const owned = (e, n) =>
  e.questions
    .slice(0, n)
    .forEach((q) =>
      settings.set(
        `wallet:question:teacher-one:${q.id}`,
        JSON.stringify({ questionId: q.id, amount: 20 }),
      ),
    );
const snapshot = () => new Map(settings);

test("preview and draft edits are free; quote displays existing MCQ price without debit or ownership", async () => {
  let e = await create();
  await s.teacherExamDetail("teacher-one", e.code);
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "remove",
    version: e.version,
    questionId: e.questions[0].id,
  });
  e = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  assert.equal(entries("wallet:").length, 0);
  const q = await quote(e);
  assert.equal(q.count, 4);
  assert.equal(q.unitPrice, 20);
  assert.equal(q.total, 80);
  assert.equal(q.balance, 2000);
  assert.equal(q.version, e.version);
  assert.equal("unpaid" in q, false);
  assert.equal(q.alreadyOwned, 0);
  assert.equal(q.canAfford, true);
  assert.equal(balance(), 2000);
  assert.equal(entries("wallet:ledger:").length, 0);
  assert.equal(entries("wallet:question:").length, 0);
});
test("publish atomically charges integer paisa, records history and owns questions for standard checkout reuse", async () => {
  const e = await create();
  await publish(e);
  assert.equal(balance(), 1900);
  const next = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  assert.equal(next.status, "OPEN");
  assert.equal(next.publication.charged, 100);
  assert.equal(next.publication.balanceAfter, 1900);
  assert.equal(entries("wallet:question:teacher-one:").length, 5);
  assert.equal(entries("wallet:ledger:").length, 1);
  assert.equal(entries("wallet:history:").length, 1);
  const ledger = JSON.parse(entries("wallet:ledger:")[0][1]);
  assert.equal(ledger.direction, "DEBIT");
  assert.equal(ledger.amount, 100);
  assert.equal(ledger.operationId, `online-exam:publish:${e.code}`);
  assert.equal(ledger.balanceAfter, 1900);
  const normal = await walletTransaction((tx) =>
    quoteInTransaction(
      tx,
      "teacher-one",
      e.questions.map((q) => q.id),
    ),
  );
  assert.equal(normal.total, 0);
  assert.deepEqual(next.questions, e.questions);
});
test("insufficient balance leaves draft, wallet and all financial records untouched", async () => {
  const e = await create();
  seed(99);
  assert.equal((await quote(e)).canAfford, false);
  const before = snapshot();
  await assert.rejects(() => publish(e), /ব্যালেন্স পর্যাপ্ত নয়/);
  assert.deepEqual(snapshot(), before);
  assert.equal(
    (await s.teacherExamDetail("teacher-one", e.code)).exam.status,
    "DRAFT",
  );
});
test("client cannot forge or omit confirmed total, including decimal or string amounts", async () => {
  const e = await create();
  await quote(e);
  const before = snapshot();
  for (const expectedTotal of [
    undefined,
    null,
    -1,
    0,
    0.1,
    99,
    101,
    10000,
    "100",
  ])
    await assert.rejects(
      () =>
        s.changeTeacherExam("teacher-one", e.code, {
          action: "publish",
          version: e.version,
          expectedTotal,
        }),
      /মূল্য/,
    );
  assert.deepEqual(snapshot(), before);
});
test("already purchased questions are not billed twice across database and online exam tools", async () => {
  const e = await create();
  owned(e, 2);
  let q = await quote(e);
  assert.equal(q.total, 60);
  assert.equal(q.alreadyOwned, 2);
  await publish(e, 60);
  assert.equal(balance(), 1940);
});
test("entirely owned paper publishes without balance, debit or a new paid ownership record", async () => {
  const e = await create();
  owned(e, 5);
  seed(0);
  const q = await quote(e);
  assert.equal(q.total, 0);
  assert.equal(q.canAfford, true);
  await publish(e, 0);
  assert.equal(balance(), 0);
  assert.equal(entries("wallet:ledger:").length, 0);
  assert.equal(entries("wallet:question:").length, 5);
});
test("only currently approved unexpired packages exempt the publication fee", async () => {
  for (const [status, expires, covered] of [
    ["APPROVED", 60000, true],
    ["PENDING", 60000, false],
    ["APPROVED", -60000, false],
  ]) {
    h.reset();
    const e = await create();
    h.packages.push({
      id: "pkg",
      userId: "teacher-one",
      status,
      expiresAt: new Date(Date.now() + expires),
    });
    const q = await quote(e);
    assert.equal(q.packageCovered, covered);
    await publish(e, covered ? 0 : 100);
    assert.equal(balance(), covered ? 2000 : 1900);
    if (covered) {
      assert.equal(entries("wallet:ledger:").length, 0);
      assert.equal(entries("wallet:question:").length, 0);
    }
  }
});
test("fresh database ADMIN role exemption matches website wallet policy", async () => {
  const e = await create();
  h.users.set("teacher-one", { id: "teacher-one", role: "ADMIN" });
  const q = await quote(e);
  assert.equal(q.admin, true);
  assert.equal(q.total, 0);
  await publish(e, 0);
  assert.equal(entries("wallet:ledger:").length, 0);
  assert.equal(entries("wallet:account:").length, 0);
});
test("package expiry or changed ownership after quote requires fresh consent, never a hidden higher/lower charge", async () => {
  const e = await create();
  h.packages.push({
    id: "pkg",
    userId: "teacher-one",
    status: "APPROVED",
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal((await quote(e)).total, 0);
  h.packages.length = 0;
  await assert.rejects(() => publish(e, 0), /মূল্য/);
  assert.equal(balance(), 2000);
  assert.equal(entries("wallet:ledger:").length, 0);
  const q = await quote(e);
  owned(e, 1);
  await assert.rejects(() => publish(e, q.total), /মূল্য/);
  assert.equal(balance(), 2000);
  await publish(e, 80);
  assert.equal(balance(), 1920);
});
test("stale version, foreign owner and missing user never debit", async () => {
  const e = await create();
  await assert.rejects(
    () => s.teacherExamPublishQuote("other", e.code, e.version),
    /অনুমতি/,
  );
  await assert.rejects(
    () => s.teacherExamPublishQuote("teacher-one", e.code, "stale"),
    /অন্য ট্যাবে/,
  );
  await assert.rejects(
    () =>
      s.changeTeacherExam("other", e.code, {
        action: "publish",
        version: e.version,
        expectedTotal: 100,
      }),
    /অনুমতি/,
  );
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "publish",
        version: "stale",
        expectedTotal: 100,
      }),
    /অন্য ট্যাবে/,
  );
  assert.equal(entries("wallet:").length, 0);
  h.users.delete("teacher-one");
  await assert.rejects(() => publish(e), /লগইন/);
  assert.equal(entries("wallet:").length, 0);
});
test("approval or question-type changes fail closed before any debit", async () => {
  const e = await create();
  h.bank.find((q) => q.id === e.questions[0].id).approved = false;
  await assert.rejects(() => publish(e), /অনুমোদন/);
  assert.equal(entries("wallet:").length, 0);
  h.bank.find((q) => q.id === e.questions[0].id).approved = true;
  h.bank.find((q) => q.id === e.questions[0].id).correct = "";
  await assert.rejects(() => publish(e), /ধরন/);
  assert.equal(entries("wallet:").length, 0);
});
test("double click, concurrent publish and lost-response retry charge once", async () => {
  const e = await create();
  const r = await Promise.allSettled([publish(e), publish(e)]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(balance(), 1900);
  await assert.rejects(() => publish(e), /অন্য ট্যাবে/);
  const next = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  await assert.rejects(() => publish(next), /প্রকাশের পরে/);
  assert.equal(balance(), 1900);
  assert.equal(entries("wallet:ledger:").length, 1);
});
test("exam write, ownership receipt or ledger failure rolls back balance, history and publication together", async () => {
  for (const prefix of [
    "oe:v1:exam:",
    "wallet:question:",
    "wallet:ledger:",
    "wallet:history:",
  ]) {
    h.reset();
    const e = await create();
    await quote(e);
    const before = snapshot();
    h.setFailKey(prefix);
    await assert.rejects(() => publish(e), /injected/);
    assert.deepEqual(snapshot(), before);
    h.setFailKey("");
    await publish(e);
    assert.equal(balance(), 1900);
    assert.equal(entries("wallet:ledger:").length, 1);
  }
});
test("new publication competes safely with another wallet purchase for the same balance", async () => {
  const e = await create();
  seed(150);
  const r = await Promise.allSettled([
    publish(e),
    walletTransaction((tx) =>
      changeWalletFunds(tx, "teacher-one", {
        operationId: "other-purchase",
        direction: "DEBIT",
        amount: 100,
        description: "Other website purchase",
      }),
    ),
  ]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(balance(), 50);
  assert.equal(entries("wallet:ledger:").length, 1);
});
test("second exam using the same owned paper is free and no student action charges money", async () => {
  const e = await create();
  await publish(e);
  const e2 = await create();
  const key = `oe:v1:exam:${e2.code}`;
  e2.questions = e.questions;
  settings.set(key, JSON.stringify(e2));
  assert.equal((await quote(e2)).total, 0);
  await publish(e2, 0);
  const saved = entries("wallet:");
  const token = s.newGuestToken();
  await s.guestExamRead(e.code, token);
  await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "Student", roll: "1" },
  });
  await s.guestExamWrite(e.code, token, { action: "start" });
  await s.guestExamWrite(e.code, token, {
    action: "submit",
    revision: 0,
    answers: {},
    flags: [],
  });
  assert.deepEqual(entries("wallet:"), saved);
});
test("quote and publish acquire the shared financial lock before the per-exam lock", async () => {
  const e = await create();
  h.locks.length = 0;
  await quote(e);
  assert.match(h.locks[0].sql, /pg_advisory_xact_lock\(937201026\)/);
  assert.match(h.locks[1].sql, /hashtext/);
  h.locks.length = 0;
  await publish(e);
  assert.match(h.locks[0].sql, /pg_advisory_xact_lock\(937201026\)/);
  assert.match(h.locks[1].sql, /hashtext/);
});
test("legacy published exams without billing receipts are not retroactively billed on read or close", async () => {
  const e = await create(),
    key = `oe:v1:exam:${e.code}`;
  e.status = "OPEN";
  settings.set(key, JSON.stringify(e));
  await s.teacherExamDetail("teacher-one", e.code);
  await s.guestExamRead(e.code, s.newGuestToken());
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  assert.equal(entries("wallet:").length, 0);
});

async function post(e, body, origin = "https://example.test") {
  const { NextRequest } = require("next/server"),
    route = require("../app/api/online-exams/route.ts");
  return route.POST(
    new NextRequest("https://example.test/api/online-exams", {
      method: "POST",
      headers: {
        host: "example.test",
        origin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ code: e.code, version: e.version, ...body }),
    }),
  );
}
test("billing HTTP endpoints enforce teacher authentication, owner scope and same-origin", async () => {
  const e = await create();
  for (const action of ["publish-quote", "publish"]) {
    let r = await post(e, { action, expectedTotal: 100 }, "https://evil.test");
    assert.equal(r.status, 403);
    h.setSession(null);
    r = await post(e, { action, expectedTotal: 100 });
    assert.equal(r.status, 400);
    h.setSession({ user: { id: "teacher-one", role: "STUDENT" } });
    r = await post(e, { action, expectedTotal: 100 });
    assert.equal(r.status, 400);
    h.setSession({ user: { id: "other", role: "TEACHER" } });
    r = await post(e, { action, expectedTotal: 100 });
    assert.equal(r.status, 400);
    h.setSession({ user: { id: "teacher-one", role: "TEACHER" } });
  }
  assert.equal(entries("wallet:").length, 0);
});
test("HTTP publish uses only server-owned IDs, rate and privileges; financial data never reaches guest view", async () => {
  const e = await create();
  let r = await post(e, { action: "publish-quote" });
  assert.equal(r.status, 200);
  const q = await r.json();
  assert.equal(q.total, 100);
  assert.match(r.headers.get("cache-control"), /private.*no-store/);
  r = await post(e, {
    action: "publish",
    expectedTotal: 0,
    admin: true,
    packageCovered: true,
    questions: [],
    unitPrice: 0,
  });
  assert.equal(r.status, 400);
  assert.equal(balance(), 2000);
  r = await post(e, { action: "publish", expectedTotal: q.total });
  assert.equal(r.status, 200);
  assert.equal(balance(), 1900);
  const guest = await s.guestExamRead(e.code, s.newGuestToken());
  assert.equal("publication" in guest.exam, false);
  assert.equal("balance" in guest, false);
});
test("HTTP hides infrastructure failures and rolls back debit, then succeeds with one charge on retry", async () => {
  const e = await create();
  await quote(e);
  h.setFailKey("oe:v1:exam:");
  let r = await post(e, { action: "publish", expectedTotal: 100 });
  assert.equal(r.status, 400);
  assert.doesNotMatch(JSON.stringify(await r.json()), /injected|SQL|Prisma/);
  assert.equal(balance(), 2000);
  assert.equal(entries("wallet:ledger:").length, 0);
  h.setFailKey("");
  r = await post(e, { action: "publish", expectedTotal: 100 });
  assert.equal(r.status, 200);
  assert.equal(balance(), 1900);
});
test("removed questions are not billed and old quotes cannot authorize a changed draft", async () => {
  const e = await create(),
    q = await quote(e);
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "remove",
    questionId: e.questions[0].id,
    version: e.version,
  });
  await assert.rejects(() => publish(e, q.total), /অন্য ট্যাবে/);
  const next = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  assert.equal((await quote(next)).total, 80);
  await publish(next, 80);
  assert.equal(balance(), 1920);
  assert.equal(
    settings.has(`wallet:question:teacher-one:${e.questions[0].id}`),
    false,
  );
});
