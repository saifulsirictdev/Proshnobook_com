const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Module = require("node:module"),
  ts = require("typescript");
function load(file, mocks = {}) {
  const m = new Module(file, module);
  m.paths = module.paths;
  m.require = (n) =>
    Object.hasOwn(mocks, n)
      ? mocks[n]
      : n.startsWith("@/") || n === "server-only"
        ? {}
        : require(n);
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return m.exports;
}
test("withdraw requests are retired before any authentication, wallet, hold or setting writes", async () => {
  let calls = 0;
  const forbidden = () => {
    calls++;
    throw Error("Unexpected financial access");
  };
  const a = load("app/actions/wallet-withdrawal.ts", {
    "@/auth": { auth: forbidden },
    "@/lib/wallet": { walletTransaction: forbidden },
  });
  const r = await a.requestWithdrawal({}, new FormData());
  assert.equal(r.ok, false);
  assert.match(r.message, /বন্ধ/);
  assert.equal(calls, 0);
  // Historical admin reconciliation remains available; no funds/data are deleted.
  assert.equal(typeof a.reviewWithdrawal, "function");
  assert.equal(typeof a.claimWithdrawal, "function");
});
test("retired withdrawal and old own-public-profile URLs redirect safely by fresh role", async () => {
  const redirect = (url) => {
    throw Error("redirect:" + url);
  };
  const w = load("app/wallet/withdraw/page.tsx", {
    "next/navigation": { redirect },
  });
  assert.throws(() => w.default(), /redirect:\/wallet$/);
  for (const role of ["TEACHER", "STUDENT", "ADMIN"]) {
    const page = load("app/my-profile/page.tsx", {
      "next/navigation": { redirect },
      "@/auth": { auth: async () => ({ user: { id: "u", role: "ADMIN" } }) },
      "@/lib/db": { db: { user: { findUnique: async () => ({ role }) } } },
    });
    await assert.rejects(
      () => page.default(),
      new RegExp(
        "redirect:" +
          (role === "ADMIN" ? "/teachers/proshnobook" : "/profile") +
          "$",
      ),
    );
  }
});
test("teacher publication submit and PDF-upload preparation fail before quotas/storage/transactions", async () => {
  let writes = 0;
  const write = () => {
    writes++;
    throw Error("Must not write");
  };
  const common = {
    "@/auth": { auth: async () => ({ user: { id: "u", role: "TEACHER" } }) },
    "@/lib/db": {
      db: {
        user: { findUnique: async () => ({ id: "u", role: "TEACHER" }) },
        setting: { findUnique: write },
      },
    },
    "@/lib/wallet": { walletTransaction: write },
    "@vercel/blob": { put: write },
  };
  const publish = load("app/actions/marketplace.ts", common);
  assert.equal((await publish.submitMarketPaper({}, new FormData())).ok, false);
  const pdf = load("app/actions/marketplace-ready.ts", common);
  assert.equal((await pdf.beginReadyMarketExport("a".repeat(64))).ok, false);
  assert.equal(writes, 0);
});
test("new teacher marketplace purchases cannot debit buyer, credit seller or write receipts", async () => {
  let writes = 0;
  class WalletError extends Error {}
  const tx = {
    setting: {
      findUnique: async ({ where }) =>
        where.key === "purchase" ? null : { value: "record" },
    },
  };
  const a = load("app/actions/marketplace-purchase.ts", {
    "@/auth": { auth: async () => ({ user: { id: "buyer" } }) },
    "@/lib/marketplace": { MARKET_PREFIX: "market:" },
    "@/lib/marketplace-purchase": {
      purchaseKey: () => "purchase",
      saleRecord: () => ({ ownerId: "seller" }),
    },
    "@/lib/wallet": {
      WalletError,
      walletTransaction: (fn) => fn(tx),
      account: async () => ({ admin: false, balance: 12345 }),
      changeWalletFunds: () => {
        writes++;
      },
    },
  });
  const f = new FormData();
  f.set("paperId", "a".repeat(64));
  f.set("terms", "b".repeat(64));
  f.set("confirmed", "on");
  const r = await a.buyMarketPaper({}, f);
  assert.equal(r.ok, false);
  assert.match(r.message, /বন্ধ/);
  assert.equal(writes, 0);
});
test("teacher public publication previews/social endpoints fail closed; official admin remains readable", async () => {
  let role = "TEACHER";
  const lib = load("lib/paper-social.ts", {
    "@/lib/db": {
      db: {
        setting: { findUnique: async () => ({ value: "saved" }) },
        user: { findUnique: async () => ({ role }) },
      },
    },
    "@/lib/marketplace": { MARKET_PREFIX: "market:" },
    "@/lib/marketplace-purchase": {
      saleRecord: () => ({ ownerId: "u", metadata: { title: "Saved" } }),
    },
  });
  await assert.rejects(() => lib.requirePublicPaper("a".repeat(64)), /retired/);
  role = "ADMIN";
  assert.equal(
    (await lib.requirePublicPaper("a".repeat(64))).metadata.title,
    "Saved",
  );
});
test("private balance card is server-valued, recharge-first, admin charge-free and failure is never zero", () => {
  const React = require("react"),
    { renderToStaticMarkup } = require("react-dom/server");
  const card = load("components/account-balance-card.tsx", {
    "next/link": ({ href, children, ...p }) =>
      React.createElement("a", { href, ...p }, children),
  }).default;
  const render = (p) => renderToStaticMarkup(React.createElement(card, p));
  const normal = render({ balance: "৳১২৫.৫০", admin: false });
  assert.ok(normal.includes("৳১২৫.৫০"));
  assert.ok(normal.indexOf("৳১২৫.৫০") < normal.indexOf("রিচার্জ করুন"));
  assert.ok(normal.includes('href="/wallet#recharge"'));
  assert.ok(!normal.includes("withdraw"));
  const admin = render({ balance: "চার্জমুক্ত", admin: true });
  assert.ok(admin.includes("চার্জমুক্ত"));
  assert.ok(!admin.includes('href="/wallet#recharge"'));
  const failure = render({ balance: "৳০.০০", admin: false, available: false });
  assert.ok(failure.includes("যাচাই করা যায়নি"));
  assert.ok(!failure.includes("৳০.০০"));
});
test("dashboard and bottom navigation do not promote seller/public-profile/withdraw routes", () => {
  const d = fs.readFileSync("app/dashboard/page.tsx", "utf8");
  for (const route of [
    "/wallet/withdraw",
    "/dashboard/sell",
    "/marketplace",
    "/my-profile",
  ])
    assert.ok(!d.includes(`href="${route}"`));
  assert.ok(d.includes("<AccountBalanceCard"));
  assert.match(d, /user.role === "ADMIN"[\s\S]*PublicPhotoEditor/);
  const nav = fs.readFileSync("components/MobileBottomNav.tsx", "utf8");
  assert.ok(nav.includes('href: "/profile"'));
  assert.ok(!nav.includes('href: "/my-profile"'));
  assert.ok(
    !fs
      .readFileSync("components/ready-papers/studio.tsx", "utf8")
      .includes("Marketplace-এ বিক্রির কপি প্রস্তুত করুন"),
  );
});

test("existing owned receipt can be reopened after retirement without another debit or seller dependency",async()=>{
 let writes=0;class WalletError extends Error{};
 const tx={setting:{findUnique:async()=>({value:'historical receipt'})}};
 const action=load('app/actions/marketplace-purchase.ts',{
  '@/auth':{auth:async()=>({user:{id:'buyer'}})},
  '@/lib/marketplace-purchase':{purchaseKey:()=> 'old receipt',validatePurchase:()=>({amount:2500})},
  '@/lib/wallet':{WalletError,walletTransaction:fn=>fn(tx),account:async()=>({admin:false,balance:9000}),changeWalletFunds:()=>{writes++}},
  'next/cache':{revalidatePath(){}},
 });
 const f=new FormData();f.set('paperId','a'.repeat(64));f.set('terms','b'.repeat(64));f.set('confirmed','on');
 const r=await action.buyMarketPaper({},f);assert.equal(r.ok,true);assert.equal(r.chargedNow,false);assert.equal(r.amount,2500);assert.equal(writes,0);
});
