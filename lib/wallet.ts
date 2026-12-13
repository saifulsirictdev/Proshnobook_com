import {
  normalizeWallet,
  creditFunds,
  debitFunds,
  type FundSource,
  type FundWallet,
} from "@/lib/wallet-funds";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { visibleQuestions } from "@/lib/paper-generation";

// All money is integer paisa. Settings keys provide durable unique receipts without a migration.
export const WALLET_RATES = { MCQ: 20, SHORT: 30, CQ: 50 } as const;
export const BONUS_PAISA = 2000;
export const MIN_RECHARGE_PAISA = 2000;
export class WalletError extends Error {}
/** Stable public account identifier; never an authentication credential. */
export function teacherTid(userId: string) {
  if (!userId) throw new WalletError("অ্যাকাউন্ট পাওয়া যায়নি।");
  return `QB-${createHash("sha256").update(`teacher:${userId}`).digest("hex").slice(0, 20).toUpperCase()}`;
}
export function rechargeApprovalAmount(raw: unknown) {
  if (typeof raw !== "string" || !/^\d{1,5}(\.\d{1,2})?$/.test(raw.trim()))
    throw new WalletError("সঠিক টাকার পরিমাণ লিখুন।");
  const [whole, fraction = ""] = raw.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (
    !Number.isSafeInteger(amount) ||
    amount < MIN_RECHARGE_PAISA ||
    amount > 5000000
  )
    throw new WalletError("রিচার্জের পরিমাণ ৳২০ থেকে ৳৫০,০০০ হতে হবে।");
  return amount;
}
type Tx = Prisma.TransactionClient;
type Wallet = FundWallet;
export function questionPriceType(q: {
  correct: string;
  options: unknown;
  text?: string;
}): keyof typeof WALLET_RATES {
  const o = q.options as Record<string, unknown> | null;
  return q.correct.trim()
    ? "MCQ"
    : (o && (o.stimulus || o.subQuestions || o.k || o.ক)) ||
        q.text?.includes("(ক)")
      ? "CQ"
      : "SHORT";
}
export function formatMoney(paisa: number) {
  return `৳${(paisa / 100).toFixed(2)}`;
}
export async function walletTransaction<T>(fn: (tx: Tx) => Promise<T>) {
  return db.$transaction(
    async (tx) => {
      // One global financial lock serializes bonus, checkout and recharge approvals.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(937201026)`;
      return fn(tx);
    },
    { maxWait: 10000, timeout: 15000 },
  );
}
export async function account(tx: Tx, userId: string) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!user) throw new WalletError("লগইন করুন।");
  const tid = teacherTid(userId);
  const identityKey = `teacher:tid:${tid}`;
  const identity = await tx.setting.findUnique({ where: { key: identityKey } });
  if (identity && identity.value !== userId)
    throw new WalletError("TID যাচাই ব্যর্থ হয়েছে।");
  if (!identity)
    await tx.setting.create({ data: { key: identityKey, value: userId } });
  if (user.role === "ADMIN")
    return { admin: true, ...normalizeWallet({ balance: 0, bonus: 0 }) };
  const key = `wallet:account:${userId}`;
  const row = await tx.setting.findUnique({ where: { key } });
  if (!row) {
    const initial: Wallet = normalizeWallet({
      balance: BONUS_PAISA,
      bonus: BONUS_PAISA,
    });
    await tx.setting.create({ data: { key, value: JSON.stringify(initial) } });
    await tx.setting.create({
      data: {
        key: `wallet:bonus:${userId}`,
        value: JSON.stringify({
          userId,
          amount: BONUS_PAISA,
          at: new Date().toISOString(),
        }),
      },
    });
    return { admin: false, ...initial };
  }
  try {
    return { admin: false, ...normalizeWallet(JSON.parse(row.value)) };
  } catch {
    throw new WalletError("Balance-এর উৎস যাচাই করা যায়নি।");
  }
}
export async function ensureWallet(userId: string) {
  return walletTransaction((tx) => account(tx, userId));
}
type QuoteCounts = { MCQ: number; SHORT: number; CQ: number };
export type UnpaidItem = { id: string; price: number; key: string };

async function ownedKeys(tx: Tx, keys: string[]) {
  if (!keys.length) return new Set<string>();
  const purchased = await tx.setting.findMany({
    where: { key: { in: keys } },
    select: { key: true },
  });
  return new Set(purchased.map((p: { key: string }) => p.key));
}

async function activePackage(tx: Tx, userId: string) {
  return tx.packagePurchase.findFirst({
    where: { userId, status: "APPROVED", expiresAt: { gt: new Date() } },
    select: { id: true },
  });
}

function finishQuote(
  wallet: Awaited<ReturnType<typeof account>>,
  pkg: { id: string } | null,
  counts: QuoteCounts,
  subtotal: number,
  unpaid: UnpaidItem[],
) {
  const total = wallet.admin || pkg ? 0 : subtotal;
  return {
    balance: wallet.balance,
    admin: wallet.admin,
    packageCovered: !!pkg,
    total,
    subtotal,
    counts,
    unpaid,
    canAfford: wallet.admin || total <= wallet.balance,
  };
}

async function quoteDbItems(
  tx: Tx,
  userId: string,
  ids: string[],
  counts: QuoteCounts,
  unpaid: UnpaidItem[],
) {
  const unique = [...new Set(ids)];
  if (!unique.length) return 0;
  const questions = await tx.question.findMany({
    where: { id: { in: unique }, ...visibleQuestions(userId) },
    select: { id: true, correct: true, options: true, text: true },
  });
  if (questions.length !== unique.length)
    throw new WalletError(
      "কিছু প্রশ্ন পাওয়া যায়নি বা অনুমতি নেই। আবার নির্বাচন করুন।",
    );
  const owned = await ownedKeys(
    tx,
    unique.map((id) => `wallet:question:${userId}:${id}`),
  );
  let subtotal = 0;
  for (const q of questions) {
    const type = questionPriceType(q);
    counts[type]++;
    const key = `wallet:question:${userId}:${q.id}`;
    if (!owned.has(key)) {
      unpaid.push({ id: q.id, price: WALLET_RATES[type], key });
      subtotal += WALLET_RATES[type];
    }
  }
  return subtotal;
}

export async function quoteInTransaction(
  tx: Tx,
  userId: string,
  ids: string[],
) {
  const wallet = await account(tx, userId);
  const counts: QuoteCounts = { MCQ: 0, SHORT: 0, CQ: 0 };
  const unpaid: UnpaidItem[] = [];
  const subtotal = await quoteDbItems(tx, userId, ids, counts, unpaid);
  const pkg = await activePackage(tx, userId);
  return finishQuote(wallet, pkg, counts, subtotal, unpaid);
}
export async function requirePaidQuestions(userId: string, ids: string[]) {
  return walletTransaction(async (tx) => {
    const quote = await quoteInTransaction(tx, userId, ids);
    if (quote.total > 0)
      throw new WalletError("আগে মূল্য দেখে প্রশ্নগুলোর checkout সম্পন্ন করুন।");
  });
}

/**
 * Premade (admin-imported) model items are not question-bank rows, so they
 * cannot be priced through quoteInTransaction. They are charged at the same
 * per-type wallet rates, verified against the stored pool model — never
 * against item types or prices supplied by the browser. Admin and active
 * package coverage make the total zero, and items already bought from the
 * same model are not charged again.
 */
export function premadePriceType(item: {
  type?: unknown;
  correct?: unknown;
  stimulus?: unknown;
  subQuestions?: unknown;
  options?: unknown;
  text?: unknown;
}): keyof typeof WALLET_RATES {
  const declared =
    typeof item.type === "string" ? item.type.trim().toUpperCase() : "";
  if (declared === "MCQ" || declared === "SHORT" || declared === "CQ")
    return declared;
  if (declared === "SQ") return "SHORT";
  const o = item.options as Record<string, unknown> | null;
  return typeof item.correct === "string" && item.correct.trim()
    ? "MCQ"
    : item.stimulus ||
        item.subQuestions ||
        (o && (o.stimulus || o.subQuestions || o.k || o.ক)) ||
        (typeof item.text === "string" && item.text.includes("(ক)"))
      ? "CQ"
      : "SHORT";
}

type PremadeStoredItem = {
  id: string;
  type?: unknown;
  correct?: unknown;
  stimulus?: unknown;
  subQuestions?: unknown;
  options?: unknown;
  text?: unknown;
};

function premadeStoredItems(raw: unknown): PremadeStoredItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PremadeStoredItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || !item.id) continue;
    items.push(item as PremadeStoredItem);
  }
  return items;
}

/**
 * Resolve the pool model for a premade selection. The model id is stored by
 * the Auto Model flow; older browsers may only hold the items, in which case
 * the model is accepted only when exactly one pool model contains every
 * selected item id.
 */
export async function resolvePremadeModel(
  tx: Tx,
  modelId: string,
  itemIds: string[],
) {
  const unique = [...new Set(itemIds)];
  if (modelId) {
    const model = await tx.premadeModel.findUnique({
      where: { id: modelId },
      select: { id: true, items: true },
    });
    if (!model)
      throw new WalletError(
        "প্রস্তুত মডেল পাওয়া যায়নি। আবার Auto Model চালান।",
      );
    const items = premadeStoredItems(model.items);
    const known = new Set(items.map((q) => q.id));
    if (!unique.every((id) => known.has(id)))
      throw new WalletError(
        "প্রস্তুত মডেলের প্রশ্ন মিলছে না। আবার Auto Model চালান।",
      );
    return { id: model.id, items };
  }
  const rows = await tx.premadeModel.findMany({
    select: { id: true, items: true },
  });
  const matches = (rows as { id: string; items: unknown }[])
    .map((row) => ({ id: row.id, items: premadeStoredItems(row.items) }))
    .filter((row) => {
      const known = new Set(row.items.map((q: PremadeStoredItem) => q.id));
      return unique.length > 0 && unique.every((id) => known.has(id));
    });
  if (matches.length !== 1)
    throw new WalletError(
      "প্রস্তুত মডেল যাচাই করা যায়নি। আবার Auto Model চালান।",
    );
  return matches[0];
}

async function quotePremadeItems(
  tx: Tx,
  userId: string,
  modelId: string,
  itemIds: string[],
  counts: QuoteCounts,
  unpaid: UnpaidItem[],
) {
  const unique = [...new Set(itemIds)];
  if (!unique.length) return { subtotal: 0, resolvedModelId: modelId };
  const model = await resolvePremadeModel(tx, modelId, unique);
  const byId = new Map(
    model.items.map((q: PremadeStoredItem) => [q.id, q]),
  );
  const owned = await ownedKeys(
    tx,
    unique.map(
      (id) => `wallet:question:${userId}:premade:${model.id}:${id}`,
    ),
  );
  let subtotal = 0;
  for (const id of unique) {
    const item = byId.get(id)!;
    const type = premadePriceType(item);
    counts[type]++;
    const key = `wallet:question:${userId}:premade:${model.id}:${id}`;
    if (!owned.has(key)) {
      unpaid.push({ id, price: WALLET_RATES[type], key });
      subtotal += WALLET_RATES[type];
    }
  }
  return { subtotal, resolvedModelId: model.id };
}

export type SelectionQuoteInput = {
  dbIds: string[];
  premadeModelId: string;
  premadeIds: string[];
};

/** One quote for a paper that may mix database and premade questions. */
export async function quoteSelectionInTransaction(
  tx: Tx,
  userId: string,
  input: SelectionQuoteInput,
) {
  const wallet = await account(tx, userId);
  const counts: QuoteCounts = { MCQ: 0, SHORT: 0, CQ: 0 };
  const unpaid: UnpaidItem[] = [];
  const dbSubtotal = await quoteDbItems(
    tx,
    userId,
    input.dbIds,
    counts,
    unpaid,
  );
  const premade = await quotePremadeItems(
    tx,
    userId,
    input.premadeModelId,
    input.premadeIds,
    counts,
    unpaid,
  );
  const pkg = await activePackage(tx, userId);
  return {
    ...finishQuote(
      wallet,
      pkg,
      counts,
      dbSubtotal + premade.subtotal,
      unpaid,
    ),
    premadeModelId: premade.resolvedModelId,
  };
}

export async function requirePaidSelection(
  userId: string,
  input: SelectionQuoteInput,
) {
  return walletTransaction(async (tx) => {
    const quote = await quoteSelectionInTransaction(tx, userId, input);
    if (quote.total > 0)
      throw new WalletError("আগে মূল্য দেখে প্রশ্নগুলোর checkout সম্পন্ন করুন।");
    return quote;
  });
}

/** Call only inside walletTransaction so balance, ledger and business receipts commit together. */
export async function changeWalletFunds(
  tx: Tx,
  userId: string,
  input: {
    operationId: string;
    amount: number;
    direction: "DEBIT" | "CREDIT";
    source?: FundSource;
    transfer?: boolean;
    earningsOnly?: boolean;
    description: string;
  },
) {
  if (
    !input.operationId ||
    input.operationId.length > 300 ||
    !input.description ||
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0
  )
    throw new WalletError("অবৈধ লেনদেন।");
  const current = await account(tx, userId);
  if (current.admin) throw new WalletError("ADMIN-এর ওয়ালেট লেনদেন প্রযোজ্য নয়।");
  const key = `wallet:ledger:v1:${userId}:${createHash("sha256").update(input.operationId).digest("hex")}`;
  const existing = await tx.setting.findUnique({ where: { key } });
  if (existing) {
    const receipt = JSON.parse(existing.value);
    if (
      receipt.amount !== input.amount ||
      receipt.direction !== input.direction ||
      receipt.source !== (input.source ?? null) ||
      receipt.transfer !== !!input.transfer ||
      !!receipt.earningsOnly !== !!input.earningsOnly
    )
      throw new WalletError("লেনদেনের তথ্য মেলেনি।");
    return { balance: current.balance, replay: true, receipt };
  }
  const openingKey = `wallet:opening:v1:${userId}`;
  if (!(await tx.setting.findUnique({ where: { key: openingKey } }))) {
    await tx.setting.create({
      data: {
        key: openingKey,
        value: JSON.stringify({
          userId,
          balance: current.balance,
          funds: current.funds,
          at: new Date().toISOString(),
          note: "Source ledger opening; legacy bonus allocation is conservative, not reconstructed history.",
        }),
      },
    });
  }
  let next: FundWallet;
  let used = null;
  try {
    if (input.direction === "CREDIT") {
      if (!input.source || input.transfer || input.earningsOnly)
        throw new Error("Credit source required");
      next = creditFunds(current, input.source, input.amount);
    } else if (input.direction === "DEBIT") {
      const result = debitFunds(
        current,
        input.amount,
        input.transfer,
        input.earningsOnly,
      );
      next = result.wallet;
      used = result.used;
    } else throw new Error("Invalid direction");
  } catch {
    throw new WalletError(
      "যোগ্য ব্যালেন্স পর্যাপ্ত নয় অথবা লেনদেনের পরিমাণ সঠিক নয়।",
    );
  }
  const receipt = {
    userId,
    operationId: input.operationId,
    direction: input.direction,
    amount: input.amount,
    source: input.source ?? null,
    transfer: !!input.transfer,
    earningsOnly: !!input.earningsOnly,
    used,
    balanceBefore: current.balance,
    balanceAfter: next.balance,
    fundsAfter: next.funds,
    description: input.description,
    at: new Date().toISOString(),
  };
  await tx.setting.update({
    where: { key: `wallet:account:${userId}` },
    data: { value: JSON.stringify(next) },
  });
  await tx.setting.create({ data: { key, value: JSON.stringify(receipt) } });
  await tx.setting.create({
    data: {
      key: `wallet:history:v1:${userId}:${receipt.at}:${key.split(":").pop()}`,
      value: JSON.stringify(receipt),
    },
  });
  return { balance: next.balance, replay: false, receipt };
}
