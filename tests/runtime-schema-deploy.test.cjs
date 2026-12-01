const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {SQL,deploy}=require('../scripts/runtime-schema-deploy.cjs');
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'saifulsirictdev/Proshnobook_com',GITHUB_REF:'refs/heads/arena/25610643-proshnobook-com',RUNTIME_SCHEMA_APPROVED:'1',VERIFIED_BACKUP_RUN_ID:'123',DATABASE_URL:'postgres://user:private-password@ep-fixture.neon.tech/db'};
test('exact operator gate; credentials only in subprocess environment; raw errors suppressed',()=>{
 let calls=0;const run=(cmd,args,opts)=>{calls++;assert.equal(cmd,'docker');assert.ok(args.includes('ON_ERROR_STOP=1'));assert.doesNotMatch(args.join(' '),/private-password/);assert.equal(opts.input,SQL);assert.equal(opts.env.PGPASSWORD,'private-password');return {status:0};};
 for(const patch of [{GITHUB_ACTIONS:'false'},{GITHUB_REPOSITORY:'other/repo'},{GITHUB_REF:'refs/heads/main'},{RUNTIME_SCHEMA_APPROVED:'0'},{VERIFIED_BACKUP_RUN_ID:''}])assert.equal(deploy({...env,...patch},run).ok,false);
 assert.equal(calls,0);assert.equal(deploy(env,run).ok,true);assert.equal(calls,1);
 const failed=deploy(env,()=>({status:1,stderr:'private-password'}));assert.equal(failed.ok,false);assert.doesNotMatch(JSON.stringify(failed),/private-password/);
});
test('real SQL creates only two owner-accessible tables, is idempotent and preserves all rows',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE "Setting"(key text PRIMARY KEY,value text);INSERT INTO "Setting" VALUES ('wallet:fixture','do-not-touch');`);
  await db.exec(SQL);
  await db.exec(`INSERT INTO "ModelTestStart"("testId","userId") VALUES ('test','user');INSERT INTO "ApiUsage"("key") VALUES ('quota');`);
  await db.exec(SQL);
  const {rows}=await db.query(`SELECT c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname`);
  assert.deepEqual(rows.map(r=>r.relname),['ApiUsage','ModelTestStart','Setting']);assert.ok(rows.filter(r=>r.relname!=='Setting').every(r=>r.relrowsecurity));
  assert.equal((await db.query('SELECT count FROM "ApiUsage"')).rows[0].count,1);assert.equal((await db.query('SELECT "startedAt" FROM "ModelTestStart"')).rows.length,1);
  assert.equal((await db.query('SELECT value FROM "Setting"')).rows[0].value,'do-not-touch');
  await assert.rejects(db.exec(`INSERT INTO "ModelTestStart"("testId","userId") VALUES ('test','user')`),/duplicate key/);
 }finally{await db.close();}
});
test('incompatible existing schema rolls back even earlier missing-table creation',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE "ApiUsage" ("key" text PRIMARY KEY,"count" text)');
  await assert.rejects(db.exec(SQL),/RUNTIME_SCHEMA_COLUMNS_MISMATCH/);await db.exec('ROLLBACK');
  assert.equal((await db.query(`SELECT to_regclass('public."ModelTestStart"') AS name`)).rows[0].name,null);
 }finally{await db.close();}
});
test('wrong primary key or default fails without repairing an existing table',async()=>{
 for(const ddl of [`CREATE TABLE "ApiUsage"("key" text NOT NULL,"count" integer NOT NULL DEFAULT 1,"createdAt" timestamp(3) NOT NULL DEFAULT now())`, `CREATE TABLE "ApiUsage"("key" text PRIMARY KEY,"count" integer NOT NULL DEFAULT 99,"createdAt" timestamp(3) NOT NULL DEFAULT now())`]){
  const db=new PGlite();try{await db.exec(ddl);await assert.rejects(db.exec(SQL),/RUNTIME_SCHEMA_(PRIMARY_KEY|DEFAULT)_MISMATCH/);await db.exec('ROLLBACK');}finally{await db.close();}
 }
});
test('workflow is manual branch-guarded and checks fresh backup before exposing DB credentials',()=>{
 const w=fs.readFileSync('.github/workflows/runtime-schema-repair.yml','utf8');assert.match(w,/workflow_dispatch:/);assert.doesNotMatch(w,/schedule:|push:|pull_request:/);
 assert.ok(w.indexOf('verifyBackup(')<w.indexOf('DATABASE_URL:'));assert.match(w,/merge-base','--is-ancestor'/);assert.match(w,/inputs.apply_missing_runtime_tables == true/);
 assert.doesNotMatch(SQL,/\b(DROP|DELETE|UPDATE|TRUNCATE)\b/i);assert.match(SQL,/BEGIN;/);assert.match(SQL,/COMMIT;/);
});
