const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Module = require("node:module"),
  ts = require("typescript");
function load(file, mocks) {
  const m = new Module(file, module);
  m.paths = module.paths;
  m.require = (n) => mocks[n] || (n === "server-only" ? {} : require(n));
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
  return m.exports;
}
function setup() {
  const store = new Map(),
    users = {
      u: {
        id: "u",
        name: "Teacher",
        role: "TEACHER",
        image: "https://lh3.googleusercontent.com/pic",
        email: "private@example.com",
      },
      v: { id: "v", name: "Follower", role: "STUDENT" },
      a: { id: "a", name: "Admin", role: "ADMIN" },
    },
    tid = "QB-" + "A".repeat(20);
  store.set("teacher:tid:" + tid, "u");
  let session = "v",
    queue = Promise.resolve();
  const uploads = [];
  const db = {
    user: {
      findUnique: async ({ where }) => users[where.id],
      update: async ({ where, data }) => Object.assign(users[where.id], data),
    },
    setting: {
      findUnique: async ({ where }) =>
        store.has(where.key)
          ? { key: where.key, value: store.get(where.key) }
          : null,
      count: async ({ where }) =>
        [...store.keys()].filter((k) => k.startsWith(where.key.startsWith))
          .length,
      upsert: async ({ where, create, update }) => {
        if (!store.has(where.key)) store.set(where.key, create.value);
        else if (update.value !== undefined) store.set(where.key, update.value);
      },
      deleteMany: async ({ where }) => store.delete(where.key),
      create: async ({ data }) => {
        if (store.has(data.key)) throw Error("Duplicate");
        store.set(data.key, data.value);
      },
    },
  };
  const wallet = {
    teacherTid: (id) => (id === "u" ? tid : "QB-" + "B".repeat(20)),
    walletTransaction: (fn) => {
      const run = queue.then(() => fn(db));
      queue = run.catch(() => {});
      return run;
    },
  };
  const profiles = load("lib/social-profiles.ts", {
    "@/lib/db": { db },
    "@/lib/wallet": wallet,
  });
  const actions = load("app/actions/social-profiles.ts", {
    "@/auth": {
      auth: async () => (session ? { user: { id: session } } : null),
    },
    "@/lib/db": { db },
    "@/lib/wallet": wallet,
    "@/lib/social-profiles": profiles,
    "next/cache": { revalidatePath() {} },
    "@vercel/blob": {
      put: async (path, bytes) => {
        uploads.push(bytes);
        return { url: `https://test.public.blob.vercel-storage.com/${path}` };
      },
    },
  });
  return {
    store,
    uploads,
    users,
    tid,
    profiles,
    actions,
    setSession: (id) => (session = id),
  };
}
function form(tid, follow = "yes") {
  const f = new FormData();
  f.set("tid", tid);
  f.set("follow", follow);
  return f;
}
test("teacher/student public profiles are denied; official allowlist never exposes private account data", async () => {
  const x = setup();
  await assert.rejects(
    () => x.profiles.publicProfile(x.tid, "v"),
    /official-only/,
  );
  x.users.u.role = "STUDENT";
  await assert.rejects(() => x.profiles.profileOwner(x.tid), /official-only/);
  const p = await x.profiles.publicProfile("proshnobook", "v");
  assert.equal(p.official, true);
  assert.equal(p.verified, true);
  assert.equal(p.isSelf, false);
  for (const key of ["email", "id", "wallet"]) assert.equal(key in p, false);
  assert.equal(x.profiles.publicAvatar("javascript:alert(1)"), null);
  assert.equal(x.profiles.publicAvatar("https://evil.example/track.png"), null);
});
test("only official following remains idempotent; teacher target and admin self-follow rejected", async () => {
  const x = setup();
  assert.equal((await x.actions.followProfile({}, form(x.tid))).ok, false);
  assert.ok(
    (
      await Promise.all(
        Array.from({ length: 8 }, () =>
          x.actions.followProfile({}, form("proshnobook")),
        ),
      )
    ).every((r) => r.ok),
  );
  assert.equal(
    (await x.profiles.publicProfile("proshnobook", "v")).followers,
    1,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await x.actions.followProfile({}, form("proshnobook", "no"))).followers,
      0,
    );
  x.setSession("a");
  assert.equal(
    (await x.actions.followProfile({}, form("proshnobook"))).ok,
    false,
  );
  x.setSession(null);
  assert.equal(
    (await x.actions.followProfile({}, form("proshnobook"))).ok,
    false,
  );
});
test("retired teacher verification cannot recreate a public profile or write an audit", async () => {
  const x = setup(),
    f = new FormData();
  f.set("tid", x.tid);
  f.set("verified", "yes");
  f.set("note", "Identity documents checked");
  f.set("reviewed", "on");
  x.setSession("a");
  assert.equal((await x.actions.verifyTeacher({}, f)).ok, false);
  assert.equal(
    [...x.store.keys()].some((k) => k.startsWith("social:verifyaudit:")),
    false,
  );
});
test("teacher public photo/details denied before storage/quota writes; private name stays unchanged", async () => {
  const x = setup();
  x.setSession("u");
  const f = new FormData();
  f.set("name", "Edited teacher");
  f.set("designation", "Math teacher");
  f.set("tid", "proshnobook");
  const image = await require("sharp")({
    create: { width: 100, height: 100, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  f.set("photo", new File([image], "photo.png", { type: "image/png" }));
  assert.equal((await x.actions.savePublicDetails({}, f)).ok, false);
  assert.equal((await x.actions.savePublicPhoto({}, f)).ok, false);
  assert.equal(x.uploads.length, 0);
  assert.equal(x.users.u.name, "Teacher");
  assert.equal(
    [...x.store.keys()].some((k) => k.startsWith("social:")),
    false,
  );
});
test("ADMIN personal identity resolves to one official profile with official branding and owner controls", async () => {
  const x = setup();
  x.users.u.role = "ADMIN";
  const p = await x.profiles.publicProfile(x.tid, "u");
  assert.equal(p.tid, "proshnobook");
  assert.equal(p.name, "প্রশ্নবুক.কম");
  assert.equal(p.image, "/proshnobook-p-logo.png");
  assert.equal(p.isSelf, true);
  assert.equal(p.verified, true);
  assert.equal(
    (await x.profiles.publicProfile("proshnobook", "v")).isSelf,
    false,
  );
});
test("ADMIN edits official name/cover without changing private financial identity", async () => {
  const x = setup();
  x.setSession("a");
  const f = new FormData();
  f.set("name", "Official name");
  f.set("designation", "Official papers");
  assert.equal((await x.actions.savePublicDetails({}, f)).ok, true);
  assert.equal(
    (await x.profiles.publicProfile("proshnobook")).name,
    "Official name",
  );
  assert.equal(x.users.a.name, "Admin");
  const image = await require("sharp")({
    create: { width: 100, height: 100, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  f.set("kind", "cover");
  f.set("photo", new File([image], "cover.png", { type: "image/png" }));
  assert.equal((await x.actions.savePublicPhoto({}, f)).ok, true);
  assert.ok(x.store.get("social:cover:v1:proshnobook"));
  const meta = await require("sharp")(x.uploads[0]).metadata();
  assert.equal(meta.width, 1600);
  assert.equal(meta.height, 600);
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined);
  x.users.a.role = "TEACHER";
  assert.equal((await x.actions.savePublicDetails({}, f)).ok, false);
  assert.equal((await x.actions.savePublicPhoto({}, f)).ok, false);
  assert.equal(x.uploads.length, 1);
});

test("official feed includes legacy ADMIN publications without changing their financial owner", async () => {
  const id = "a".repeat(64);
  let queried = false;
  const record = { id, ownerId: "admin-owner", snapshot: {} };
  const feed = load("lib/question-feed.ts", {
    "@/lib/db": {
      db: {
        user: {
          findMany: async ({ where }) => {
            assert.equal(where.role, "ADMIN");
            return [{ id: "admin-owner" }];
          },
        },
        setting: {
          findMany: async ({ where }) => {
            queried = true;
            assert.ok(JSON.stringify(where).includes("admin-owner"));
            assert.ok(JSON.stringify(where).includes("APPROVED"));
            return [
              { key: "market:" + id, value: JSON.stringify(record) },
              {
                key: "market:" + "b".repeat(64),
                value: JSON.stringify({
                  ...record,
                  ownerId: "teacher",
                  official: true,
                }),
              },
            ];
          },
        },
      },
    },
    "@/lib/marketplace": { MARKET_PREFIX: "market:" },
    "@/lib/marketplace-catalog": {
      publicMarketPaper: () => ({ id, sellerTid: "legacy-tid" }),
    },
    "@/lib/marketplace-purchase": { saleRecord: (raw) => JSON.parse(raw) },
    "@/lib/marketplace-full-preview": { publicFullPreview: () => ({}) },
    "@/lib/marketplace-raster": { rasterSnapshot: () => null },
    "@/lib/paper-social": { paperSocialSummary: async () => ({}) },
    "@/lib/social-profiles": {
      OFFICIAL_PROFILE: "proshnobook",
      publicProfile: async () => ({ tid: "proshnobook" }),
    },
  });
  const result = await feed.questionFeed({ official: true });
  assert.equal(queried, true);
  assert.equal(result.posts.length, 1);
  assert.equal(result.posts[0].profile.tid, "proshnobook");
  assert.equal(record.ownerId, "admin-owner");
});
