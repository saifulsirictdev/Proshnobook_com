// In-memory Prisma double for unit/browser integration. Never connects to a database.
const Module = require("node:module");
require("./class8-reference.cjs");
const settings = new Map(),
  users = new Map(),
  packages = [],
  locks = [];
let failKey = "";
let bank = [],
  session = { user: { id: "teacher-one", role: "TEACHER" } },
  tail = Promise.resolve();
const matches = (q, w = {}) =>
  Object.entries(w).every(([k, v]) => {
    if (k === "AND") return v.every((x) => matches(q, x));
    if (k === "OR") return v.some((x) => matches(q, x));
    if (v && typeof v === "object") {
      if (v.in) return v.in.includes(q[k]);
      if (v.startsWith) return q[k].startsWith(v.startsWith);
      return true;
    }
    return q[k] === v;
  });
const db = {
  setting: {
    async findUnique({ where }) {
      return settings.has(where.key)
        ? { key: where.key, value: settings.get(where.key) }
        : null;
    },
    async findMany({ where, take } = {}) {
      return [...settings]
        .map(([key, value]) => ({ key, value }))
        .filter((r) => matches(r, where))
        .sort((a, b) => a.key.localeCompare(b.key))
        .slice(0, take);
    },
    async create({ data }) {
      if (failKey && data.key.startsWith(failKey))
        throw Error("injected persistence failure");
      if (settings.has(data.key)) {
        const e = new Error("Unique constraint");
        e.code = "P2002";
        throw e;
      }
      settings.set(data.key, data.value);
      return data;
    },
    async update({ where, data }) {
      if (failKey && where.key.startsWith(failKey))
        throw Error("injected persistence failure");
      if (!settings.has(where.key)) throw Error("missing");
      settings.set(where.key, data.value);
      return { key: where.key, ...data };
    },
    async upsert({ where, create, update }) {
      return settings.has(where.key)
        ? this.update({ where, data: update })
        : this.create({ data: create });
    },
    async count({ where }) {
      return [...settings].filter(([key]) => matches({ key }, where)).length;
    },
  },
  user: {
    async findUnique({ where }) {
      return users.get(where.id) ?? null;
    },
  },
  packagePurchase: {
    async findFirst({ where }) {
      return (
        packages.find(
          (p) =>
            p.userId === where.userId &&
            p.status === where.status &&
            p.expiresAt > where.expiresAt.gt,
        ) ?? null
      );
    },
  },
  question: {
    async findMany({ where, select, take, distinct } = {}) {
      let rows = bank.filter((r) => matches(r, where));
      if (select)
        rows = rows.map((r) =>
          Object.fromEntries(Object.keys(select).map((k) => [k, r[k]])),
        );
      if (distinct) {
        const keys = new Set();
        rows = rows.filter((r) => {
          const k = JSON.stringify(r);
          if (keys.has(k)) return false;
          keys.add(k);
          return true;
        });
      }
      return rows.slice(0, take);
    },
    async count({ where }) {
      return bank.filter((r) => matches(r, where)).length;
    },
  },
  async $queryRaw(strings, ...values) {
    locks.push({ sql: strings.join("?"), values });
    return [{ locked: 1 }];
  },
  async $transaction(fn) {
    const job = tail.then(async () => {
      const snapshot = new Map(settings);
      try {
        return await fn(db);
      } catch (e) {
        settings.clear();
        for (const [k, v] of snapshot) settings.set(k, v);
        throw e;
      }
    });
    tail = job.catch(() => {});
    return job;
  },
};
const original = Module._load;
Module._load = function (id, parent, ...args) {
  if (id === "server-only") return {};
  if (id === "@/lib/db") return { db };
  if (id === "@/auth") return { auth: async () => session };
  return original.call(this, id, parent, ...args);
};
const service = require("../../lib/online-exam-store.ts"),
  logic = require("../../lib/online-exam.ts");
function reset() {
  settings.clear();
  users.clear();
  packages.length = 0;
  locks.length = 0;
  failKey = "";
  users.set("teacher-one", { id: "teacher-one", role: "TEACHER" });
  users.set("other", { id: "other", role: "TEACHER" });
  session = { user: { id: "teacher-one", role: "TEACHER" } };
  bank = Array.from({ length: 40 }, (_, i) => ({
    id: "mcq-" + i,
    category: "Class 8",
    subject: "গণিত",
    topic: i < 30 ? "সংখ্যা" : "জ্যামিতি",
    approved: true,
    correct: "A",
    text: `অনুশীলনী ${i + 1}: নিচের কোন সংখ্যাটি সঠিক?`,
    options: { A: "এক", B: "দুই", C: "তিন", D: "চার" },
    explanation: "প্রথম বিকল্পটি সঠিক।",
  }));
}
const setup = {
  title: "সাপ্তাহিক গণিত পরীক্ষা",
  category: "Class 8",
  subjects: ["গণিত"],
  topics: ["সংখ্যা"],
  count: 5,
  minutes: 5,
  negative: 0.25,
  startsAt: null,
  endsAt: null,
};
reset();
module.exports = {
  db,
  users,
  packages,
  locks,
  setFailKey(key) {
    failKey = key;
  },
  settings,
  service,
  logic,
  setup,
  reset,
  get bank() {
    return bank;
  },
  setSession(s) {
    session = s;
  },
  setBank(b) {
    bank = b;
  },
};
