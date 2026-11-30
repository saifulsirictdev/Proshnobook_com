const { test, beforeEach } = require("node:test"),
  assert = require("node:assert/strict");
const h = require("./helpers/online-exam.cjs"),
  { service: s, logic: l, setup, settings } = h;
beforeEach(() => h.reset());
async function open(extra = {}) {
  let e = await s.createTeacherExam("teacher-one", { ...setup, ...extra });
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "publish",
    expectedTotal: 100,
    version: e.version,
  });
  return (await s.teacherExamDetail("teacher-one", e.code)).exam;
}
async function start(e, roll = "12") {
  const token = s.newGuestToken();
  await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "শিক্ষার্থী এক", roll },
  });
  return {
    token,
    view: await s.guestExamWrite(e.code, token, { action: "start" }),
  };
}

test("server setup bounds and schedule ordering reject malformed input", () => {
  for (const p of [
    { count: 0 },
    { count: 101 },
    { minutes: 181 },
    { negative: 2 },
    { subjects: [] },
    { topics: [] },
    { title: "a" },
    { startsAt: "2027-01-02T00:00:00Z", endsAt: "2027-01-01T00:00:00Z" },
  ])
    assert.equal(l.examSetup.safeParse({ ...setup, ...p }).success, false);
});
test("code is strict and token is cryptographically sized", () => {
  assert.equal(s.newGuestToken().length, 64);
  for (const c of ["../admin", "ABCDEFG0", "12345678", "ABC"])
    assert.equal(l.codeSchema.safeParse(c).success, false);
});
test("standalone MCQ parser rejects metadata task groups and malformed options", () => {
  const row = h.bank[0];
  assert.ok(l.bankMCQ(row));
  for (const options of [
    { ...row.options, stimulus: "passage" },
    { ...row.options, A: "" },
    { ...row.options, D: "এক" },
    ["one", "two"],
  ])
    assert.equal(l.bankMCQ({ ...row, options }), null);
  assert.equal(l.bankMCQ({ ...row, correct: "F" }), null);
});
test("draft creation uses approved compatible stock only; no bank writes", async () => {
  h.bank[0].approved = false;
  const before = JSON.stringify(h.bank);
  const e = await s.createTeacherExam("teacher-one", setup);
  assert.equal(e.status, "DRAFT");
  assert.equal(e.questions.length, 5);
  assert.ok(e.questions.every((q) => q.id !== "mcq-0" && q.topic === "সংখ্যা"));
  assert.equal(JSON.stringify(h.bank), before);
});
test("stock shortfall never creates a partial exam or silently fills another chapter", async () => {
  await assert.rejects(
    () => s.createTeacherExam("teacher-one", { ...setup, topics: ["নেই"] }),
    /০|0/,
  );
  assert.equal(settings.size, 0);
});
test("duplicate stems are not selected twice", async () => {
  h.setBank(h.bank.map((q) => ({ ...q, text: "একই প্রশ্ন" })));
  await assert.rejects(() => s.createTeacherExam("teacher-one", setup), /1টি/);
});
test("teacher lists and details are ownership scoped", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  assert.equal((await s.teacherExamList("other")).length, 0);
  await assert.rejects(() => s.teacherExamDetail("other", e.code), /অনুমতি/);
  await assert.rejects(
    () =>
      s.changeTeacherExam("other", e.code, {
        action: "publish",
        expectedTotal: 100,
        version: e.version,
      }),
    /অনুমতি/,
  );
});
test("drafts cannot be read or joined by guests", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  await assert.rejects(() => s.guestExamRead(e.code, ""), /প্রকাশিত/);
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, s.newGuestToken(), {
        action: "join",
        identity: { name: "Test", roll: "1" },
      }),
    /প্রকাশিত/,
  );
});
test("publish rechecks approval and refuses stale owner version", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "publish",
        expectedTotal: 100,
        version: "fake",
      }),
    /রিফ্রেশ/,
  );
  h.bank.find((q) => q.id === e.questions[0].id).approved = false;
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "publish",
        expectedTotal: 100,
        version: e.version,
      }),
    /অনুমোদন/,
  );
});
test("exchange stays within subject/chapter and remove keeps at least one", async () => {
  let e = await s.createTeacherExam("teacher-one", setup),
    old = e.questions[0];
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "exchange",
    questionId: old.id,
    version: e.version,
  });
  e = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  assert.notEqual(e.questions[0].id, old.id);
  assert.equal(e.questions[0].topic, old.topic);
  while (e.questions.length > 1) {
    await s.changeTeacherExam("teacher-one", e.code, {
      action: "remove",
      questionId: e.questions[0].id,
      version: e.version,
    });
    e = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  }
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "remove",
        questionId: e.questions[0].id,
        version: e.version,
      }),
    /অন্তত/,
  );
});
test("published questions cannot be exchanged or removed", async () => {
  const e = await open();
  for (const action of ["exchange", "remove"])
    await assert.rejects(
      () =>
        s.changeTeacherExam("teacher-one", e.code, {
          action,
          questionId: e.questions[0].id,
          version: e.version,
        }),
      /প্রকাশের পরে/,
    );
});
test("prejoin metadata never contains questions, keys or other identities", async () => {
  const e = await open();
  await start(e);
  const v = await s.guestExamRead(e.code, "");
  assert.equal(v.attempt, null);
  assert.deepEqual(v.questions, []);
  assert.equal(v.result, null);
  assert.ok(!JSON.stringify(v).includes("শিক্ষার্থী এক"));
  assert.ok(!JSON.stringify(v).includes("correct"));
});
test("join normalizes Bengali roll and rejects duplicate roll in another browser", async () => {
  const e = await open();
  const token = s.newGuestToken();
  await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "শিক্ষার্থী", roll: "১২" },
  });
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, s.newGuestToken(), {
        action: "join",
        identity: { name: "অন্য শিক্ষার্থী", roll: "12" },
      }),
    /ইতোমধ্যে/,
  );
  assert.ok((await s.guestExamRead(e.code, token)).attempt);
});
test("join is idempotent in same browser without overwriting identity", async () => {
  const e = await open(),
    token = s.newGuestToken();
  const a = await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "শিক্ষার্থী", roll: "1" },
  });
  const b = await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "হ্যাকার", roll: "2" },
  });
  assert.equal(a.attempt.name, b.attempt.name);
});
test("forged guest token and missing identity cannot start or submit", async () => {
  const e = await open();
  await assert.rejects(() =>
    s.guestExamWrite(e.code, "bad", { action: "start" }),
  );
  await assert.rejects(
    () => s.guestExamWrite(e.code, s.newGuestToken(), { action: "start" }),
    /প্রথমে/,
  );
});
test("start is server-timed and repeat starts preserve deadline; answer key stays hidden", async () => {
  const e = await open();
  const { token, view } = await start(e);
  assert.ok(view.attempt.startedAt <= Date.now());
  assert.equal(view.attempt.deadline - view.attempt.startedAt, 300000);
  assert.equal(view.questions.length, 5);
  assert.ok(
    view.questions.every((q) => !("correct" in q) && !("explanation" in q)),
  );
  const again = await s.guestExamWrite(e.code, token, {
    action: "start",
    startedAt: Date.now() + 999999,
  });
  assert.equal(again.attempt.startedAt, view.attempt.startedAt);
});
test("future schedule prevents start; global end caps personal deadline", async () => {
  const e = await open({
    startsAt: new Date(Date.now() + 60000).toISOString(),
    endsAt: new Date(Date.now() + 120000).toISOString(),
  });
  const token = s.newGuestToken();
  await s.guestExamWrite(e.code, token, {
    action: "join",
    identity: { name: "শিক্ষার্থী", roll: "1" },
  });
  await assert.rejects(
    () => s.guestExamWrite(e.code, token, { action: "start" }),
    /নির্ধারিত/,
  );
});
test("saved answer revision rejects cross-tab lost updates", async () => {
  const e = await open();
  const { token } = await start(e);
  let v = await s.guestExamWrite(e.code, token, {
    action: "save",
    revision: 0,
    answers: { 0: 0 },
    flags: [1],
    leaves: 1,
  });
  assert.equal(v.attempt.revision, 1);
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, token, {
        action: "save",
        revision: 0,
        answers: { 0: 1 },
        flags: [],
      }),
    /অন্য ট্যাব/,
  );
  v = await s.guestExamRead(e.code, token);
  assert.equal(v.attempt.answers[0], 0);
});
test("response validator rejects out-of-range, unknown and noncanonical indices", () => {
  for (const answers of [
    { 99: 0 },
    { "-1": 0 },
    { "01": 0 },
    { 0: 4 },
    { x: 0 },
  ])
    assert.throws(() =>
      l.validateResponses({ revision: 0, answers, flags: [] }, 5),
    );
  assert.throws(() =>
    l.validateResponses({ revision: 0, answers: {}, flags: [5] }, 5),
  );
});
test("submit is idempotent and browser supplied score is ignored", async () => {
  const e = await open();
  const { token } = await start(e);
  let v = await s.guestExamWrite(e.code, token, {
    action: "submit",
    revision: 0,
    answers: { 0: 0, 1: 1 },
    flags: [],
    score: 9999,
  });
  assert.equal(v.attempt.done, true);
  assert.equal(v.result, null);
  assert.equal(v.review, null);
  assert.deepEqual(v.questions, []);
  await s.guestExamWrite(e.code, token, {
    action: "submit",
    revision: 1,
    answers: { 0: 1 },
    flags: [],
  });
  const detail = await s.teacherExamDetail("teacher-one", e.code);
  assert.equal(detail.rows[0].score, 0.75);
});
test("negative marking leaves blanks unpenalized", () => {
  const exam = {
    questions: [{ correct: 0 }, { correct: 1 }, { correct: 2 }],
    negative: 0.5,
  };
  assert.deepEqual(l.scoreOnline(exam, { answers: { 0: 0, 1: 2 } }), {
    score: 0.5,
    correct: 1,
    wrong: 1,
    blank: 1,
    total: 3,
  });
});
test("expired attempts finalize saved answers and ignore late changes", async () => {
  const e = await open();
  const { token } = await start(e);
  await s.guestExamWrite(e.code, token, {
    action: "save",
    revision: 0,
    answers: { 0: 0 },
    flags: [],
  });
  const key = [...settings.keys()].find((k) =>
      k.startsWith(`oe:v1:attempt:${e.code}:`),
    ),
    a = JSON.parse(settings.get(key));
  a.startedAt = Date.now() - 400000;
  settings.set(key, JSON.stringify(a));
  const v = await s.guestExamWrite(e.code, token, {
    action: "submit",
    revision: 1,
    answers: { 0: 1, 1: 0 },
    flags: [],
  });
  assert.deepEqual(v.attempt.answers, { 0: 0 });
  assert.equal(v.attempt.done, true);
});
test("close and save serialize; closed answers cannot be modified or reopened", async () => {
  const e = await open();
  const { token } = await start(e);
  await s.guestExamWrite(e.code, token, {
    action: "save",
    revision: 0,
    answers: { 0: 0 },
    flags: [],
  });
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  const v = await s.guestExamWrite(e.code, token, {
    action: "save",
    revision: 1,
    answers: { 0: 1 },
    flags: [],
  });
  assert.equal(v.result.score, 1);
  assert.ok(v.review.every((q) => q.correct === 0));
  assert.equal(v.attempt.done, true);
  const closed = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "publish",
        expectedTotal: 100,
        version: closed.version,
      }),
    /প্রকাশের পরে/,
  );
});
test("closed results give only own identity, own rank and anonymous participant count", async () => {
  const e = await open();
  const { token } = await start(e, "1");
  await start(e, "2");
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  const v = await s.guestExamRead(e.code, token);
  assert.equal(v.result.participants, 2);
  assert.ok(v.result.rank >= 1 && v.result.rank <= 2);
  assert.equal(v.rows, undefined);
  assert.equal(v.attempt.roll, "1");
});
test("closed exam rejects new joins", async () => {
  const e = await open();
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, s.newGuestToken(), {
        action: "join",
        identity: { name: "শিক্ষার্থী", roll: "1" },
      }),
    /বন্ধ/,
  );
});
test("join budget is persistent and bounded per hour", async () => {
  for (let i = 0; i < 1200; i++)
    assert.equal(await s.reserveOnlineJoin("ip1", 10000000), true);
  assert.equal(await s.reserveOnlineJoin("ip1", 10000000), false);
  assert.equal(await s.reserveOnlineJoin("ip1", 20000000), true);
});
test("scheduled global ending reveals results without cron or accepting late answers", async () => {
  const e = await open({ endsAt: new Date(Date.now() + 60000).toISOString() });
  const { token, view } = await start(e);
  assert.ok(view.attempt.deadline <= Date.parse(e.endsAt));
  const key = `oe:v1:exam:${e.code}`,
    saved = JSON.parse(settings.get(key));
  saved.endsAt = new Date(Date.now() - 1).toISOString();
  settings.set(key, JSON.stringify(saved));
  const v = await s.guestExamRead(e.code, token);
  assert.equal(v.exam.status, "CLOSED");
  assert.equal(v.attempt.done, true);
  assert.ok(v.result);
});
test("HTTP route requires teacher role, same origin and validates guest payload", async () => {
  const { NextRequest } = require("next/server"),
    route = require("../app/api/online-exams/route.ts");
  h.setSession(null);
  let r = await route.GET(
    new NextRequest("https://example.test/api/online-exams"),
  );
  assert.equal(r.status, 400);
  h.setSession({ user: { id: "student", role: "STUDENT" } });
  r = await route.GET(
    new NextRequest("https://example.test/api/online-exams?mode=catalog"),
  );
  assert.equal(r.status, 400);
  r = await route.POST(
    new NextRequest("https://example.test/api/online-exams", {
      method: "POST",
      headers: {
        host: "example.test",
        origin: "https://evil.test",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  );
  assert.equal(r.status, 403);
});
test("HTTP join returns HttpOnly same-site cookie and no public cache", async () => {
  const { NextRequest } = require("next/server"),
    route = require("../app/api/online-exams/route.ts"),
    e = await open();
  const r = await route.POST(
    new NextRequest("https://example.test/api/online-exams", {
      method: "POST",
      headers: {
        host: "example.test",
        origin: "https://example.test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        mode: "guest",
        code: e.code,
        action: "join",
        identity: { name: "Student", roll: "1" },
      }),
    }),
  );
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  assert.match(r.headers.get("set-cookie"), /SameSite=lax/i);
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.equal((await r.json()).review, null);
});
test("guest landing establishes resume cookie before a join writes identity", async () => {
  const { NextRequest } = require("next/server"),
    route = require("../app/api/online-exams/route.ts"),
    e = await open();
  const response = await route.GET(
    new NextRequest(
      `https://example.test/api/online-exams?mode=guest&code=${e.code}`,
    ),
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  assert.equal((await response.json()).attempt, null);
  assert.equal(
    [...settings.keys()].filter((k) => k.startsWith("oe:v1:attempt:")).length,
    0,
  );
});
test("concurrent duplicate roll joins serialize, exactly one succeeds", async () => {
  const e = await open();
  const results = await Promise.allSettled(
    [1, 2].map(() =>
      s.guestExamWrite(e.code, s.newGuestToken(), {
        action: "join",
        identity: { name: "শিক্ষার্থী", roll: "1" },
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    [...settings.keys()].filter((k) => k.startsWith("oe:v1:attempt:")).length,
    1,
  );
});
test("concurrent answer revisions cannot overwrite each other", async () => {
  const e = await open(),
    { token } = await start(e);
  const results = await Promise.allSettled(
    [0, 1].map((v) =>
      s.guestExamWrite(e.code, token, {
        action: "save",
        revision: 0,
        answers: { 0: v },
        flags: [],
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await s.guestExamRead(e.code, token)).attempt.revision, 1);
});
test("per-exam participant and per-owner exam bounds fail without partial writes", async () => {
  const e = await open();
  for (let i = 0; i < 500; i++)
    settings.set(`oe:v1:attempt:${e.code}:fixture-${i}`, "{}");
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, s.newGuestToken(), {
        action: "join",
        identity: { name: "শিক্ষার্থী", roll: "new" },
      }),
    /৫০০/,
  );
  assert.equal(
    [...settings.keys()].filter((k) => k.startsWith("oe:v1:roll:")).length,
    0,
  );
  for (let i = 0; i < 200; i++)
    settings.set(`oe:v1:owner:capped:${i}`, "fixture");
  await assert.rejects(() => s.createTeacherExam("capped", setup), /২০০/);
  assert.equal(
    [...settings.keys()].filter((k) => k.startsWith("oe:v1:exam:")).length,
    1,
  );
});
test("HTTP handler never serializes infrastructure errors even with Bengali values", async () => {
  const { NextRequest } = require("next/server"),
    route = require("../app/api/online-exams/route.ts");
  const original = h.db.setting.findMany;
  h.db.setting.findMany = async () => {
    throw new Error("DB_PASSWORD secret SQL বাংলা");
  };
  try {
    const response = await route.GET(
      new NextRequest("https://example.test/api/online-exams"),
    );
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.ok(!JSON.stringify(data).includes("DB_PASSWORD"));
    assert.ok(!JSON.stringify(data).includes("SQL"));
  } finally {
    h.db.setting.findMany = original;
  }
});
test("multi-subject selection guarantees at least one compatible question from each selected subject", async () => {
  h.setBank([
    ...h.bank,
    ...h.bank.slice(0, 5).map((q, i) => ({
      ...q,
      id: "science-" + i,
      subject: "বিজ্ঞান",
      text: "বিজ্ঞান প্রশ্ন " + i,
    })),
  ]);
  const e = await s.createTeacherExam("teacher-one", {
    ...setup,
    subjects: ["গণিত", "বিজ্ঞান"],
  });
  assert.deepEqual(
    [...new Set(e.questions.map((q) => q.subject))].sort(),
    ["গণিত", "বিজ্ঞান"].sort(),
  );
  await assert.rejects(
    () =>
      s.createTeacherExam("teacher-one", {
        ...setup,
        count: 1,
        subjects: ["গণিত", "বিজ্ঞান"],
      }),
    /অন্তত/,
  );
  await assert.rejects(
    () =>
      s.createTeacherExam("teacher-one", {
        ...setup,
        subjects: ["গণিত", "ইতিহাস"],
      }),
    /ইতিহাস/,
  );
});

const settingsInput = {
  title: "সম্পাদিত পরীক্ষা",
  minutes: 30,
  negative: 0.5,
  startsAt: null,
  endsAt: null,
};
test("owned draft settings edit keeps original question snapshots and scope", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "settings",
    version: e.version,
    settings: settingsInput,
  });
  const next = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  assert.equal(next.title, settingsInput.title);
  assert.equal(next.minutes, 30);
  assert.equal(next.negative, 0.5);
  assert.notEqual(next.version, e.version);
  assert.deepEqual(next.questions, e.questions);
  assert.deepEqual(next.topics, e.topics);
});
test("draft settings cannot change owner, questions, count or violate schedule/bounds", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  for (const extra of [
    { ownerId: "attacker" },
    { questions: [] },
    { count: 1 },
    { minutes: 0 },
    { negative: 1 },
    { startsAt: "2027-02-02T00:00:00Z", endsAt: "2027-02-01T00:00:00Z" },
    { endsAt: "2020-01-01T00:00:00Z" },
  ])
    await assert.rejects(() =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "settings",
        version: e.version,
        settings: { ...settingsInput, ...extra },
      }),
    );
  assert.deepEqual((await s.teacherExamDetail("teacher-one", e.code)).exam, e);
});
test("settings require ownership/current version and stay locked after publish", async () => {
  const e = await s.createTeacherExam("teacher-one", setup);
  for (const [owner, version] of [
    ["other", e.version],
    ["teacher-one", "stale"],
  ])
    await assert.rejects(() =>
      s.changeTeacherExam(owner, e.code, {
        action: "settings",
        version,
        settings: settingsInput,
      }),
    );
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "publish",
    expectedTotal: 100,
    version: e.version,
  });
  const current = (await s.teacherExamDetail("teacher-one", e.code)).exam;
  await assert.rejects(
    () =>
      s.changeTeacherExam("teacher-one", e.code, {
        action: "settings",
        version: current.version,
        settings: settingsInput,
      }),
    /প্রকাশের পরে/,
  );
});
async function submitOwn(e, token, profileId, answers = { 0: 0 }) {
  return s.guestExamWrite(e.code, token, {
    action: "submit",
    profileId,
    revision: 0,
    answers,
    flags: [],
  });
}
test("shared phone switches student without losing original saved result and resumes it later", async () => {
  const e = await open(),
    { token, view } = await start(e, "12");
  await submitOwn(e, token, view.profileId);
  const blank = await s.guestExamWrite(e.code, token, {
    action: "switch",
    profileId: view.profileId,
  });
  assert.equal(blank.attempt, null);
  assert.notEqual(blank.profileId, view.profileId);
  assert.equal(blank.profiles[0].roll, "12");
  let second = await s.guestExamWrite(e.code, token, {
    action: "join",
    profileId: blank.profileId,
    identity: { name: "দ্বিতীয় শিক্ষার্থী", roll: "13" },
  });
  assert.equal(second.attempt.roll, "13");
  await s.guestExamWrite(e.code, token, {
    action: "start",
    profileId: blank.profileId,
  });
  await submitOwn(e, token, blank.profileId, { 1: 1 });
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  const resumed = await s.guestExamWrite(e.code, token, {
    action: "resume",
    profileId: blank.profileId,
    targetProfileId: view.profileId,
  });
  assert.equal(resumed.attempt.roll, "12");
  assert.equal(resumed.result.score, 1);
  const read = await s.guestExamRead(e.code, token);
  assert.equal(read.profileId, view.profileId);
  assert.equal(read.result.participants, 2);
  assert.equal(read.result.rank, 1);
  assert.equal(read.profiles.length, 2);
});
test("active student cannot switch or resume to bypass running timer", async () => {
  const e = await open(),
    { token, view } = await start(e);
  for (const action of ["switch", "resume"])
    await assert.rejects(
      () =>
        s.guestExamWrite(e.code, token, {
          action,
          profileId: view.profileId,
          targetProfileId: view.profileId,
        }),
      /চলমান/,
    );
  assert.equal(
    (await s.guestExamRead(e.code, token)).attempt.startedAt,
    view.attempt.startedAt,
  );
});
test("stale or legacy tab cannot write into a newly selected student even at revision zero", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await submitOwn(e, token, view.profileId);
  const blank = await s.guestExamWrite(e.code, token, {
    action: "switch",
    profileId: view.profileId,
  });
  await s.guestExamWrite(e.code, token, {
    action: "join",
    profileId: blank.profileId,
    identity: { name: "অন্য শিক্ষার্থী", roll: "99" },
  });
  await s.guestExamWrite(e.code, token, {
    action: "start",
    profileId: blank.profileId,
  });
  for (const profileId of [view.profileId, undefined])
    await assert.rejects(
      () =>
        s.guestExamWrite(e.code, token, {
          action: "save",
          profileId,
          revision: 0,
          answers: { 0: 3 },
          flags: [],
        }),
      /অন্য ট্যাবে/,
    );
  assert.deepEqual((await s.guestExamRead(e.code, token)).attempt.answers, {});
});
test("device history is isolated from every other browser and forged target IDs", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await submitOwn(e, token, view.profileId);
  const blank = await s.guestExamWrite(e.code, token, {
    action: "switch",
    profileId: view.profileId,
  });
  const other = s.newGuestToken(),
    outside = await s.guestExamRead(e.code, other);
  assert.deepEqual(outside.profiles, []);
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, other, {
        action: "resume",
        targetProfileId: view.profileId,
      }),
    /অনুমতি নেই/,
  );
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, token, {
        action: "resume",
        profileId: blank.profileId,
        targetProfileId: "a".repeat(64),
      }),
    /অনুমতি নেই/,
  );
  assert.ok(
    blank.profiles.every(
      (p) => !("phone" in p) && !("email" in p) && !("answers" in p),
    ),
  );
});
test("closed exams allow authorized history but never a new participant switch", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await submitOwn(e, token, view.profileId);
  await s.changeTeacherExam("teacher-one", e.code, {
    action: "close",
    version: e.version,
  });
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, token, {
        action: "switch",
        profileId: view.profileId,
      }),
    /বন্ধ/,
  );
  const v = await s.guestExamWrite(e.code, token, {
    action: "resume",
    profileId: view.profileId,
    targetProfileId: view.profileId,
  });
  assert.equal(v.result.score, 1);
});
test("concurrent student switches create exactly one new slot", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await submitOwn(e, token, view.profileId);
  const results = await Promise.allSettled(
    [1, 2].map(() =>
      s.guestExamWrite(e.code, token, {
        action: "switch",
        profileId: view.profileId,
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const key = [...settings.keys()].find((k) => k.startsWith("oe:v1:device:"));
  assert.equal(JSON.parse(settings.get(key)).keys.length, 2);
});
test("device registry contains hashes only and bounds participant slots", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await submitOwn(e, token, view.profileId);
  const blank = await s.guestExamWrite(e.code, token, {
    action: "switch",
    profileId: view.profileId,
  });
  const key = [...settings.keys()].find((k) => k.startsWith("oe:v1:device:"));
  assert.ok(!settings.get(key).includes(token));
  const resumed = await s.guestExamWrite(e.code, token, {
    action: "resume",
    profileId: blank.profileId,
    targetProfileId: view.profileId,
  });
  const registry = JSON.parse(settings.get(key));
  while (registry.keys.length < 20)
    registry.keys.push(
      `oe:v1:attempt:${e.code}:` +
        String(registry.keys.length).padStart(64, "0"),
    );
  settings.set(key, JSON.stringify(registry));
  await assert.rejects(
    () =>
      s.guestExamWrite(e.code, token, {
        action: "switch",
        profileId: resumed.profileId,
      }),
    /২০ জনের/,
  );
});
test("old single-student cookie remains compatible without a device migration", async () => {
  const e = await open(),
    { token, view } = await start(e);
  await s.guestExamWrite(e.code, token, {
    action: "save",
    revision: 0,
    answers: { 0: 0 },
    flags: [],
  });
  const next = await s.guestExamRead(e.code, token);
  assert.equal(next.profileId, view.profileId);
  assert.equal(next.attempt.answers[0], 0);
  assert.equal(
    [...settings.keys()].some((k) => k.startsWith("oe:v1:device:")),
    false,
  );
});
test("login returns existing authorized teacher/admin to exam, preserving every other role default", async () => {
  const fs = require("node:fs"),
    ts = require("typescript"),
    Module = require("node:module");
  let state;
  const m = new Module("exam-login", module);
  m.paths = module.paths;
  m.require = (id) =>
    id === "@/auth"
      ? { auth: async () => ({ user: { id: "verified" } }) }
      : id === "@/lib/account-onboarding"
        ? { accountChoiceState: async () => state }
        : id === "next/navigation"
          ? {
              redirect: (target) => {
                throw new Error(target);
              },
            }
          : require(id);
  m._compile(
    ts.transpileModule(fs.readFileSync("app/auth/landing/page.tsx", "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    "exam-login.js",
  );
  for (const role of ["TEACHER", "ADMIN"]) {
    state = { role, identity: "TEACHER", needsChoice: false };
    await assert.rejects(
      () =>
        m.exports.default({
          searchParams: Promise.resolve({ next: "/online-exams/new" }),
        }),
      { message: "/online-exams/new" },
    );
  }
  state = { role: "STUDENT", identity: "STUDENT", needsChoice: false };
  await assert.rejects(
    () =>
      m.exports.default({
        searchParams: Promise.resolve({ next: "/online-exams/new" }),
      }),
    { message: "/model-test" },
  );
  state = { role: "STUDENT", identity: "PENDING", needsChoice: true };
  await assert.rejects(
    () =>
      m.exports.default({
        searchParams: Promise.resolve({ next: "/online-exams" }),
      }),
    { message: "/auth/onboarding" },
  );
  state = { role: "TEACHER", identity: "TEACHER", needsChoice: false };
  await assert.rejects(
    () =>
      m.exports.default({
        searchParams: Promise.resolve({ next: "https://evil.test" }),
      }),
    { message: "/dashboard" },
  );
});
