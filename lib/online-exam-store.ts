import "server-only";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import {
  bankReadCategoryAliases,
  bankReadSubjectAliases,
} from "@/lib/question-bank-read-scope";
import {
  OnlineExamError,
  bankMCQ,
  codeSchema,
  deadline,
  draftExamSettings,
  examClosed,
  examSetup,
  finished,
  identitySchema,
  publicQuestions,
  scoreOnline,
  validateResponses,
  type OnlineAttempt,
  type OnlineExam,
} from "./online-exam";
import type { Prisma } from "@prisma/client";
import {
  quoteInTransaction,
  changeWalletFunds,
  WALLET_RATES,
} from "@/lib/wallet";

const prefix = "oe:v1:";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const examKey = (code: string) => `${prefix}exam:${code}`;
const attemptPrefix = (code: string) => `${prefix}attempt:${code}:`;
const attemptKey = (code: string, token: string) =>
  attemptPrefix(code) + hash(token);
const ownerPrefix = (id: string) => `${prefix}owner:${id}:`;
function parseExam(value: string) {
  return JSON.parse(value) as OnlineExam;
}
function parseAttempt(value: string) {
  return JSON.parse(value) as OnlineAttempt;
}
export function newGuestToken() {
  return randomBytes(32).toString("hex");
}
function guestToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new OnlineExamError(
      "এই ব্রাউজারে প্রবেশের অনুমতি নেই। মূল লিংক থেকে আবার যোগ দিন।",
    );
}
function publicExam(e: OnlineExam) {
  return {
    code: e.code,
    title: e.title,
    category: e.category,
    subjects: e.subjects,
    topics: e.topics,
    minutes: e.minutes,
    negative: e.negative,
    count: e.questions.length,
    status: examClosed(e) ? "CLOSED" : e.status,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
  };
}
function guestView(e: OnlineExam, a: OnlineAttempt | null) {
  const now = Date.now(),
    closed = examClosed(e, now),
    done = a ? finished(e, a, now) : false;
  return {
    exam: publicExam(e),
    serverNow: now,
    attempt: a
      ? {
          name: a.name,
          roll: a.roll,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt,
          deadline: deadline(e, a),
          answers: a.answers,
          flags: a.flags,
          revision: a.revision,
          leaves: a.leaves,
          done,
        }
      : null,
    questions:
      a?.startedAt !== null && a && (!done || closed) ? publicQuestions(e) : [],
    result:
      closed && a?.startedAt !== null && a
        ? {
            ...scoreOnline(e, a),
            rank: null as number | null,
            participants: null as number | null,
          }
        : null,
    review:
      closed && a?.startedAt !== null && a
        ? e.questions.map((q) => ({
            correct: q.correct,
            explanation: q.explanation,
          }))
        : null,
  };
}
async function locked<T>(
  code: string,
  fn: (tx: Prisma.TransactionClient, e: OnlineExam) => Promise<T>,
  financial = false,
) {
  codeSchema.parse(code);
  return db.$transaction(
    async (tx) => {
      // Match walletTransaction's global lock BEFORE the exam lock. Never nest transactions:
      // balance, entitlements, ledger, publication receipt and OPEN must commit together.
      if (financial)
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(937201026)`;
      // Shared lock serializes publish/close/join/start/save across instances and tabs.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${examKey(code)}))`;
      const row = await tx.setting.findUnique({
        where: { key: examKey(code) },
      });
      if (!row)
        throw new OnlineExamError("পরীক্ষাটি পাওয়া যায়নি। কোডটি যাচাই করুন।");
      return fn(tx, parseExam(row.value));
    },
    { maxWait: 10000, timeout: 15000 },
  );
}
async function readAttempts(tx: Prisma.TransactionClient, code: string) {
  const rows = await tx.setting.findMany({
    where: { key: { startsWith: attemptPrefix(code) } },
    orderBy: { key: "asc" },
    take: 501,
  });
  if (rows.length > 500)
    throw new OnlineExamError("অংশগ্রহণকারীর সীমা অতিক্রম করেছে।");
  return rows.map((r) => parseAttempt(r.value));
}
function ownerCheck(e: OnlineExam, ownerId: string) {
  if (e.ownerId !== ownerId)
    throw new OnlineExamError("এই পরীক্ষার অনুমতি নেই।");
}
export async function teacherExamList(ownerId: string) {
  const rows = await db.setting.findMany({
    where: { key: { startsWith: ownerPrefix(ownerId) } },
    orderBy: { key: "desc" },
    take: 201,
  });
  if (rows.length > 200)
    throw new OnlineExamError("সর্বোচ্চ ২০০টি পরীক্ষা দেখানো সম্ভব।");
  const codes = rows.map((r) => r.value);
  const exams = await db.setting.findMany({
    where: { key: { in: codes.map(examKey) } },
  });
  return exams
    .map((r) => parseExam(r.value))
    .filter((e) => e.ownerId === ownerId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((e) => ({
      ...publicExam(e),
      createdAt: e.createdAt,
      version: e.version,
    }));
}
export async function teacherCatalog() {
  // Distinct scope metadata only. Answer-bearing rows never reach this endpoint.
  const rows = await db.question.findMany({
    where: { approved: true, correct: { in: ["A", "B", "C", "D"] } },
    select: { category: true, subject: true, topic: true },
    distinct: ["category", "subject", "topic"],
    orderBy: [{ category: "asc" }, { subject: "asc" }, { topic: "asc" }],
    take: 6001,
  });
  if (rows.length > 6000)
    throw new OnlineExamError(
      "প্রশ্নভান্ডারের তালিকা বড়; প্রশাসকের সহায়তা নিন।",
    );
  return rows;
}
async function approvedStock(setup: {
  category: string;
  subjects: string[];
  topics: string[];
}) {
  const rows = await db.question.findMany({
    where: {
      approved: true,
      category: { in: bankReadCategoryAliases(setup.category) },
      subject: { in: setup.subjects.flatMap(bankReadSubjectAliases) },
      topic: { in: setup.topics },
      correct: { in: ["A", "B", "C", "D"] },
    },
    select: {
      id: true,
      text: true,
      options: true,
      correct: true,
      explanation: true,
      subject: true,
      topic: true,
    },
    orderBy: { id: "asc" },
    take: 10001,
  });
  if (rows.length > 10000)
    throw new OnlineExamError("আরও নির্দিষ্ট অধ্যায় বেছে নিন।");
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    const q = bankMCQ(r);
    if (!q) return [];
    const key = hash(q.text.normalize("NFKC").replace(/\s+/g, " ").trim());
    if (seen.has(key)) return [];
    seen.add(key);
    return [q];
  });
}
export async function createTeacherExam(ownerId: string, raw: unknown) {
  const setup = examSetup.parse(raw);
  if (setup.endsAt && Date.parse(setup.endsAt) <= Date.now())
    throw new OnlineExamError("পরীক্ষা শেষের সময় ভবিষ্যতে দিন।");
  if (setup.count < setup.subjects.length)
    throw new OnlineExamError("প্রতি বিষয়ের জন্য অন্তত একটি প্রশ্ন রাখুন।");
  const stock = await approvedStock(setup);
  if (stock.length < setup.count)
    throw new OnlineExamError(
      `নির্বাচিত অধ্যায়ে ${stock.length}টি উপযুক্ত অনুমোদিত MCQ আছে। প্রশ্নসংখ্যা কমান অথবা অধ্যায় বাড়ান।`,
    );
  for (let i = stock.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [stock[i], stock[j]] = [stock[j], stock[i]];
  }
  const required: typeof stock = [];
  for (const subject of setup.subjects) {
    const aliases = bankReadSubjectAliases(subject).map((s) => s.toLowerCase());
    const q = stock.find(
      (q) =>
        aliases.includes(q.subject.toLowerCase()) &&
        !required.some((r) => r.id === q.id),
    );
    if (!q)
      throw new OnlineExamError(
        `${subject} বিষয়ে নির্বাচিত অধ্যায়ে উপযুক্ত অনুমোদিত MCQ নেই।`,
      );
    required.push(q);
  }
  const picked = [
    ...required,
    ...stock.filter((q) => !required.some((r) => r.id === q.id)),
  ].slice(0, setup.count);
  for (let i = picked.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = Array.from(
    { length: 8 },
    () => alphabet[randomInt(alphabet.length)],
  ).join("");
  const e: OnlineExam = {
    ...setup,
    code,
    ownerId,
    status: "DRAFT",
    createdAt: Date.now(),
    closedAt: null,
    version: randomUUID(),
    questions: picked,
  };
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${ownerPrefix(ownerId)}))`;
    if (
      (await tx.setting.count({
        where: { key: { startsWith: ownerPrefix(ownerId) } },
      })) >= 200
    )
      throw new OnlineExamError(
        "এই অ্যাকাউন্টের ২০০টি পরীক্ষার সীমা পূর্ণ হয়েছে।",
      );
    await tx.setting.create({
      data: { key: examKey(code), value: JSON.stringify(e) },
    });
    await tx.setting.create({
      data: { key: ownerPrefix(ownerId) + code, value: code },
    });
  });
  return e;
}
export async function teacherExamDetail(ownerId: string, code: string) {
  return locked(code, async (tx, e) => {
    ownerCheck(e, ownerId);
    const attempts = (await readAttempts(tx, code)).filter(
      (a) => a.startedAt !== null,
    );
    const rows = attempts
      .map((a) => ({
        ...a,
        ...scoreOnline(e, a),
        done: finished(e, a),
        timeSpent: Math.max(
          0,
          Math.floor(
            (Math.min(
              a.submittedAt ?? Date.now(),
              deadline(e, a) ?? Date.now(),
            ) -
              a.startedAt!) /
              1000,
          ),
        ),
      }))
      .sort(
        (a, b) =>
          Number(b.done) - Number(a.done) ||
          b.score - a.score ||
          a.timeSpent - b.timeSpent ||
          a.joinedAt - b.joinedAt,
      );
    return {
      exam: { ...e, status: examClosed(e) ? ("CLOSED" as const) : e.status },
      rows: rows.map((a, i) => ({ ...a, rank: i + 1 })),
      serverNow: Date.now(),
    };
  });
}
/** Recheck eligibility before quoting/debiting; no client-supplied question IDs or rates. */
async function publicationQuote(tx: Prisma.TransactionClient, e: OnlineExam) {
  if (e.status !== "DRAFT")
    throw new OnlineExamError("প্রকাশিত পরীক্ষার জন্য নতুন মূল্য প্রযোজ্য নয়।");
  if (!e.questions.length)
    throw new OnlineExamError("প্রশ্ন ছাড়া পরীক্ষা প্রকাশ করা যাবে না।");
  if (e.endsAt && Date.parse(e.endsAt) <= Date.now())
    throw new OnlineExamError("শেষের সময় পার হয়েছে। নতুন পরীক্ষা তৈরি করুন।");
  const approved = await tx.question.count({
    where: { id: { in: e.questions.map((q) => q.id) }, approved: true },
  });
  if (approved !== e.questions.length)
    throw new OnlineExamError(
      "কিছু প্রশ্নের অনুমোদন পরিবর্তিত হয়েছে। নতুন পরীক্ষা তৈরি করুন।",
    );
  const quote = await quoteInTransaction(
    tx,
    e.ownerId,
    e.questions.map((q) => q.id),
  );
  if (quote.counts.MCQ !== e.questions.length)
    throw new OnlineExamError(
      "কিছু প্রশ্নের ধরন বদলেছে। প্রশ্নগুলো আবার যাচাই করুন।",
    );
  return quote;
}
export async function teacherExamPublishQuote(
  ownerId: string,
  code: string,
  version: unknown,
) {
  return locked(
    code,
    async (tx, e) => {
      ownerCheck(e, ownerId);
      if (version !== e.version)
        throw new OnlineExamError(
          "অন্য ট্যাবে পরীক্ষা বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
        );
      const { unpaid, ...quote } = await publicationQuote(tx, e);
      return {
        ...quote,
        version: e.version,
        count: e.questions.length,
        alreadyOwned: e.questions.length - unpaid.length,
        unitPrice: WALLET_RATES.MCQ,
      };
    },
    true,
  );
}

export async function changeTeacherExam(
  ownerId: string,
  code: string,
  raw: {
    action: string;
    version?: string;
    questionId?: string;
    settings?: unknown;
    expectedTotal?: unknown;
  },
) {
  return locked(
    code,
    async (tx, e) => {
      ownerCheck(e, ownerId);
      if (raw.version !== e.version)
        throw new OnlineExamError(
          "অন্য ট্যাবে পরীক্ষা বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
        );
      if (raw.action === "close") {
        if (e.status !== "OPEN" || examClosed(e))
          throw new OnlineExamError("পরীক্ষাটি এখন চলমান নয়।");
        e.status = "CLOSED";
        e.closedAt = Date.now();
      } else {
        if (e.status !== "DRAFT")
          throw new OnlineExamError(
            "প্রকাশের পরে প্রশ্ন বা সেটিংস বদলানো যাবে না।",
          );
        if (raw.action === "settings") {
          const settings = draftExamSettings.parse(raw.settings);
          if (settings.endsAt && Date.parse(settings.endsAt) <= Date.now())
            throw new OnlineExamError("পরীক্ষা শেষের সময় ভবিষ্যতে দিন।");
          Object.assign(e, settings);
        } else if (raw.action === "publish") {
          const quote = await publicationQuote(tx, e);
          if (
            !Number.isSafeInteger(raw.expectedTotal) ||
            raw.expectedTotal !== quote.total
          )
            throw new OnlineExamError(
              "মূল্য বদলেছে বা নিশ্চিত করা হয়নি। আবার মূল্য দেখে প্রকাশ করুন।",
            );
          if (!quote.canAfford)
            throw new OnlineExamError(
              "ব্যালেন্স পর্যাপ্ত নয়। ওয়ালেটে রিচার্জ করে আবার প্রকাশ করুন।",
            );
          if (quote.total > 0) {
            await changeWalletFunds(tx, ownerId, {
              operationId: `online-exam:publish:${e.code}`,
              direction: "DEBIT",
              amount: quote.total,
              description: `অনলাইন পরীক্ষা প্রকাশ: ${e.title} (${e.code})`,
            });
            // Same question ownership as database checkout: never bill twice across tools.
            for (const item of quote.unpaid)
              await tx.setting.create({
                data: {
                  key: `wallet:question:${ownerId}:${item.id}`,
                  value: JSON.stringify({
                    userId: ownerId,
                    questionId: item.id,
                    amount: item.price,
                    examCode: e.code,
                    at: new Date().toISOString(),
                  }),
                },
              });
          }
          e.publication = {
            charged: quote.total,
            balanceAfter: quote.balance - quote.total,
            packageCovered: quote.packageCovered,
            admin: quote.admin,
            at: Date.now(),
          };
          e.status = "OPEN";
        } else if (raw.action === "remove") {
          if (e.questions.length <= 1)
            throw new OnlineExamError("অন্তত একটি প্রশ্ন রাখতে হবে।");
          if (!e.questions.some((q) => q.id === raw.questionId))
            throw new OnlineExamError("প্রশ্নটি পাওয়া যায়নি।");
          e.questions = e.questions.filter((q) => q.id !== raw.questionId);
          e.count = e.questions.length;
        } else if (raw.action === "exchange") {
          const index = e.questions.findIndex((q) => q.id === raw.questionId);
          if (index < 0) throw new OnlineExamError("প্রশ্নটি পাওয়া যায়নি।");
          const stock = await approvedStock({
            ...e,
            subjects: [e.questions[index].subject],
            topics: [e.questions[index].topic],
          });
          const used = new Set(e.questions.map((q) => q.id));
          const texts = new Set(
            e.questions.map((q) =>
              q.text.normalize("NFKC").replace(/\s+/g, " ").trim(),
            ),
          );
          const choices = stock.filter(
            (q) =>
              !used.has(q.id) &&
              !texts.has(q.text.normalize("NFKC").replace(/\s+/g, " ").trim()),
          );
          if (!choices.length)
            throw new OnlineExamError(
              "এই অধ্যায়ে অন্য উপযুক্ত অনুমোদিত প্রশ্ন নেই। আগের প্রশ্ন রাখা হয়েছে।",
            );
          e.questions[index] = choices[randomInt(choices.length)];
        } else throw new OnlineExamError("অনুরোধটি সঠিক নয়।");
      }
      e.version = randomUUID();
      await tx.setting.update({
        where: { key: examKey(code) },
        data: { value: JSON.stringify(e) },
      });
      return { ok: true };
    },
    raw.action === "publish",
  );
}
type DeviceProfiles = { active: string; keys: string[]; registered: boolean };
const deviceKey = (code: string, token: string) =>
  `${prefix}device:${code}:${hash(token)}`;
async function deviceProfiles(
  store: Prisma.TransactionClient,
  code: string,
  token: string,
): Promise<DeviceProfiles> {
  const legacy = attemptKey(code, token);
  if (!/^[a-f0-9]{64}$/.test(token))
    return { active: legacy, keys: [], registered: false };
  const row = await store.setting.findUnique({
    where: { key: deviceKey(code, token) },
  });
  if (!row) return { active: legacy, keys: [legacy], registered: false };
  const value = JSON.parse(row.value) as DeviceProfiles;
  if (
    !Array.isArray(value.keys) ||
    value.keys.length > 20 ||
    !value.keys.includes(value.active) ||
    value.keys.some(
      (k) =>
        !k.startsWith(attemptPrefix(code)) ||
        !/^[a-f0-9]{64}$/.test(k.slice(attemptPrefix(code).length)),
    )
  )
    throw new Error("Invalid device registry");
  return { ...value, registered: true };
}
async function deviceView(
  store: Prisma.TransactionClient,
  e: OnlineExam,
  a: OnlineAttempt | null,
  device: DeviceProfiles,
) {
  const profiles = await store.setting.findMany({
    where: { key: { in: device.keys } },
  });
  return {
    ...guestView(e, a),
    profileId: device.active.slice(attemptPrefix(e.code).length),
    profiles: profiles.map((row) => {
      const own = parseAttempt(row.value);
      return {
        id: row.key.slice(attemptPrefix(e.code).length),
        name: own.name,
        roll: own.roll,
        done: finished(e, own),
        started: own.startedAt !== null,
      };
    }),
  };
}
export async function guestExamRead(code: string, token: string) {
  codeSchema.parse(code);
  const r = await db.setting.findUnique({ where: { key: examKey(code) } });
  if (!r) throw new OnlineExamError("পরীক্ষাটি পাওয়া যায়নি।");
  const e = parseExam(r.value);
  if (e.status === "DRAFT")
    throw new OnlineExamError("পরীক্ষাটি এখনো প্রকাশিত হয়নি।");
  const device = await deviceProfiles(db, code, token);
  const a = /^[a-f0-9]{64}$/.test(token)
    ? await db.setting.findUnique({ where: { key: device.active } })
    : null;
  const attempt = a ? parseAttempt(a.value) : null,
    result = await deviceView(db, e, attempt, device);
  if (result.result && attempt) {
    const rows = await db.setting.findMany({
      where: { key: { startsWith: attemptPrefix(code) } },
      orderBy: { key: "asc" },
      take: 501,
    });
    if (rows.length > 500)
      throw new OnlineExamError("অংশগ্রহণকারীর সীমা অতিক্রম করেছে।");
    const ranking = rows
      .map((r) => ({ key: r.key, a: parseAttempt(r.value) }))
      .filter((r) => r.a.startedAt !== null)
      .map((r) => ({
        ...r,
        score: scoreOnline(e, r.a).score,
        time: Math.max(
          0,
          Math.floor(
            (Math.min(
              r.a.submittedAt ?? Date.now(),
              deadline(e, r.a) ?? Date.now(),
            ) -
              r.a.startedAt!) /
              1000,
          ),
        ),
      }))
      .sort(
        (a, b) =>
          b.score - a.score || a.time - b.time || a.a.joinedAt - b.a.joinedAt,
      );
    result.result.rank = ranking.findIndex((r) => r.key === device.active) + 1;
    result.result.participants = ranking.length;
  }
  return result;
}
export async function guestExamWrite(
  code: string,
  token: string,
  raw: Record<string, unknown>,
) {
  guestToken(token);
  return locked(code, async (tx, e) => {
    if (e.status === "DRAFT")
      throw new OnlineExamError("পরীক্ষাটি এখনো প্রকাশিত হয়নি।");
    const device = await deviceProfiles(tx, code, token);
    if (
      (device.registered || raw.profileId !== undefined) &&
      raw.profileId !== device.active.slice(attemptPrefix(code).length)
    )
      throw new OnlineExamError(
        "অন্য ট্যাবে শিক্ষার্থী বদলেছে। রিফ্রেশ করুন; অন্য শিক্ষার্থীর উত্তর সেভ করা হয়নি।",
      );
    const key = device.active,
      existing = await tx.setting.findUnique({ where: { key } });
    let a = existing ? parseAttempt(existing.value) : null;
    const now = Date.now();
    if (raw.action === "switch" || raw.action === "resume") {
      if (a && a.startedAt !== null && !finished(e, a, now))
        throw new OnlineExamError(
          "চলমান পরীক্ষা জমা দেওয়ার আগে শিক্ষার্থী বদলানো যাবে না।",
        );
      if (raw.action === "resume") {
        const target =
          typeof raw.targetProfileId === "string"
            ? attemptPrefix(code) + raw.targetProfileId
            : "";
        if (!device.keys.includes(target))
          throw new OnlineExamError("এই ব্রাউজারে ওই শিক্ষার্থীর অনুমতি নেই।");
        const row = await tx.setting.findUnique({ where: { key: target } });
        if (!row)
          throw new OnlineExamError("আগের অংশগ্রহণের তথ্য পাওয়া যায়নি।");
        device.active = target;
        a = parseAttempt(row.value);
      } else {
        if (!a) return deviceView(tx, e, null, device);
        if (examClosed(e, now))
          throw new OnlineExamError(
            "পরীক্ষাটি বন্ধ। নতুন শিক্ষার্থী যোগ দিতে পারবে না।",
          );
        if (device.keys.length >= 20)
          throw new OnlineExamError(
            "এই ব্রাউজারে ২০ জনের সীমা পূর্ণ হয়েছে। আগের শিক্ষার্থীর ফলাফল দেখতে পারবেন।",
          );
        device.active = attemptKey(code, newGuestToken());
        device.keys.push(device.active);
        a = null;
      }
      const value = JSON.stringify({
        active: device.active,
        keys: device.keys,
      });
      await tx.setting.upsert({
        where: { key: deviceKey(code, token) },
        create: { key: deviceKey(code, token), value },
        update: { value },
      });
      return deviceView(tx, e, a, device);
    }
    if (raw.action === "join") {
      if (a) return deviceView(tx, e, a, device);
      if (examClosed(e, now))
        throw new OnlineExamError(
          "পরীক্ষাটি বন্ধ। নতুন করে যোগ দেওয়া যাবে না।",
        );
      const identity = identitySchema.parse(raw.identity);
      const rollKey = `${prefix}roll:${code}:${hash(identity.roll)}`;
      if (await tx.setting.findUnique({ where: { key: rollKey } }))
        throw new OnlineExamError(
          "এই রোল দিয়ে ইতোমধ্যে যোগ দেওয়া হয়েছে। আগের ব্রাউজার ও মূল লিংক ব্যবহার করুন; নতুন ব্রাউজারে প্রবেশ করতে শিক্ষককে জানান।",
        );
      if (
        (await tx.setting.count({
          where: { key: { startsWith: attemptPrefix(code) } },
        })) >= 500
      )
        throw new OnlineExamError("এই পরীক্ষার ৫০০ জনের সীমা পূর্ণ হয়েছে।");
      a = {
        ...identity,
        joinedAt: now,
        startedAt: null,
        submittedAt: null,
        answers: {},
        flags: [],
        revision: 0,
        leaves: 0,
      };
      await tx.setting.create({ data: { key: rollKey, value: key } });
      await tx.setting.create({ data: { key, value: JSON.stringify(a) } });
      return deviceView(tx, e, a, device);
    }
    if (!a) throw new OnlineExamError("প্রথমে নাম ও রোল দিয়ে যোগ দিন।");
    if (raw.action === "start") {
      if (a.startedAt !== null) return deviceView(tx, e, a, device);
      if (examClosed(e, now)) throw new OnlineExamError("পরীক্ষাটি বন্ধ।");
      if (e.startsAt && now < Date.parse(e.startsAt))
        throw new OnlineExamError("নির্ধারিত সময়ে পরীক্ষা শুরু হবে।");
      a.startedAt = now;
    } else if (raw.action === "save" || raw.action === "submit") {
      if (a.startedAt === null)
        throw new OnlineExamError("প্রথমে পরীক্ষা শুরু করুন।");
      // Late requests may finalize SAVED answers, never add/change expired answers.
      if (finished(e, a, now)) return deviceView(tx, e, a, device);
      const responses = validateResponses(raw, e.questions.length);
      if (responses.revision !== a.revision)
        throw new OnlineExamError(
          "অন্য ট্যাব থেকে উত্তর বদলেছে। পেজ রিফ্রেশ করুন; একই সঙ্গে একাধিক ট্যাবে পরীক্ষা দেবেন না।",
        );
      a.answers = responses.answers;
      a.flags = responses.flags;
      a.leaves = Math.max(a.leaves, responses.leaves);
      a.revision++;
      if (raw.action === "submit") a.submittedAt = now;
    } else throw new OnlineExamError("অনুরোধটি সঠিক নয়।");
    await tx.setting.update({
      where: { key },
      data: { value: JSON.stringify(a) },
    });
    return deviceView(tx, e, a, device);
  });
}
/** Fixed-key persistent per-IP join budget. Not a substitute for platform WAF. */
export async function reserveOnlineJoin(identity: string, now = Date.now()) {
  const key = `${prefix}rate:${hash(identity)}`,
    window = Math.floor(now / 3600000);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`;
    const row = await tx.setting.findUnique({ where: { key } }),
      old = row ? JSON.parse(row.value) : null;
    const count = old && old.window >= window ? old.count : 0;
    if (count >= 1200) return false;
    const value = JSON.stringify({
      window: Math.max(old?.window ?? 0, window),
      count: count + 1,
    });
    await tx.setting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
    return true;
  });
}
