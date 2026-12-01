const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {prepare,captureContent,publishContent,verifyContent}=require('../scripts/neon-rollout.cjs');
function adapter(db){
 const queries=[];
 const q=async(sql,params=[])=>{queries.push(sql);if(sql.includes('pg_advisory_xact_lock'))return {rows:[],affectedRows:0};return db.query(sql,params);};
 return {queries,$transaction:async(fn)=>{
  await db.exec('BEGIN');const tx={$executeRawUnsafe:async(s,...p)=>(await q(s,p)).affectedRows??0,$queryRawUnsafe:async(s,...p)=>(await q(s,p)).rows};
  try{const r=await fn(tx);await db.exec('COMMIT');return r;}catch(e){await db.exec('ROLLBACK');throw e;}
 }};
}
test('protected Neon setup is resumable, public-only content copy preserves IDs/Unicode/dates/arrays and exact checksums',async()=>{
 const q=new PGlite(),c=new PGlite(),s=new PGlite();
 try{
  const question=adapter(q),content=adapter(c),source=adapter(s);
  assert.equal((await prepare(question,content)).publicPrivilegesRevoked,true);
  await prepare(question,content);
  await s.exec(fs.readFileSync('scripts/neon-content-schema.sql','utf8'));
  await s.exec(`INSERT INTO public."Category" (id,name,slug) VALUES ('cat','বাংলা','bangla');
   INSERT INTO public."Post" (id,title,body,"categoryId",tags,published) VALUES ('public','মূল লেখা','বাংলা x²','cat',ARRAY['বাংলা'],true),('draft','private','secret','cat',ARRAY[]::text[],false);
   INSERT INTO public."Notice" (id,text,active) VALUES ('active','ঘোষণা',true),('inactive','private',false);
   INSERT INTO public."Page" (id,slug,title,body,"updatedAt") VALUES ('page','about','পরিচিতি','পরীক্ষা',CURRENT_TIMESTAMP);
   INSERT INTO public."Testimonial" (id,name,quote) VALUES ('testimonial','শিক্ষক','ভালো');`);
  const snap=await captureContent(source);
  assert.equal(snap.tables.Post.length,1);assert.equal(snap.tables.Notice.length,1);
  await publishContent(content,snap);
  const verified=await verifyContent(source,content);
  assert.ok(Object.values(verified).every(t=>t.matchesCurrentSource));
  assert.deepEqual((await c.query('SELECT tags FROM public."Post"')).rows[0].tags,['বাংলা']);
  assert.equal((await c.query('SELECT count(*)::int n FROM public."Post" WHERE published=false')).rows[0].n,0);
  await assert.rejects(publishContent(content,snap),/EMPTY_CONTENT_COPY_REQUIRED/);
  await s.exec('UPDATE public."Post" SET published=false');
  assert.equal((await verifyContent(source,content)).Post.matchesCurrentSource,false);
  await c.exec(`UPDATE public."Page" SET body='tampered'`);
  await assert.rejects(verifyContent(source,content),/CONTENT_TARGET_CHECKSUM_MISMATCH/);
  assert.match(source.queries.join('\n'),/SET TRANSACTION READ ONLY/);
  assert.doesNotMatch(source.queries.join('\n'),/\b(INSERT INTO|UPDATE |DELETE FROM|CREATE TABLE)/);
 }finally{await Promise.all([q.close(),c.close(),s.close()]);}
});
test('rollout writes are explicit manual operator only, financial/auth paths never moved',()=>{
 const script=fs.readFileSync('scripts/neon-rollout.cjs','utf8');
 assert.match(script,/VERIFIED_BACKUP_DRIVE_FILE_ID!==BACKUP/);assert.match(script,/operatorAllowed/);
 assert.doesNotMatch(script,/DROP TABLE|TRUNCATE|UPDATE public\."Question"/);
 const wf=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 assert.equal((wf.match(/inputs.neon_targets_rollout != true/g)||[]).length,4);
 assert.match(wf,/inputs.neon_targets_rollout == true && inputs.neon_targets_inspect != true/);
 assert.doesNotMatch(fs.readFileSync('package.json','utf8'),/neon-rollout/);
});
test('content refresh is atomic, removes unpublished copies, refuses target edits and preserves prior data on failed publication',async()=>{
 const s=new PGlite(),t=new PGlite();
 try{
  for(const db of [s,t])await db.exec(fs.readFileSync('scripts/neon-content-schema.sql','utf8'));
  const source=adapter(s),target=adapter(t);
  await s.exec(`INSERT INTO public."Post" (id,title,body) VALUES ('post','প্রথম','মূল লেখা');`);
  await publishContent(target,await captureContent(source));
  const snap=await captureContent(source);snap.tables.Post[0].payload.body='corrupt input';
  await assert.rejects(publishContent(target,snap,{replace:true}),/CONTENT_CHECKSUM_MISMATCH/);
  assert.equal((await t.query('SELECT body FROM public."Post"')).rows[0].body,'মূল লেখা');
  await s.exec('UPDATE public."Post" SET published=false');
  await publishContent(target,await captureContent(source),{replace:true});
  assert.equal((await t.query('SELECT count(*)::int n FROM public."Post"')).rows[0].n,0);
  await t.exec(`INSERT INTO public."Post" (id,title,body) VALUES ('unexpected','manual','edit')`);
  await assert.rejects(publishContent(target,await captureContent(source),{replace:true}),/CONTENT_TARGET_MODIFIED_RECONCILE_REQUIRED/);
  assert.equal((await t.query('SELECT count(*)::int n FROM public."Post"')).rows[0].n,1);
 }finally{await Promise.all([s.close(),t.close()]);}
});
test('target-only retention preserves active head plus latest rollback snapshot',async()=>{
 const db=new PGlite();
 try{
  await db.exec(fs.readFileSync('scripts/question-read-model-schema.sql','utf8'));
  await db.exec(`INSERT INTO public."QuestionReadSnapshot" (id,"sourceCapturedAt","rowCount","manifestHash") VALUES ('old',NOW()-INTERVAL '3 hours',0,repeat('0',64)),('rollback',NOW()-INTERVAL '2 hours',0,repeat('0',64)),('head',NOW(),0,repeat('0',64));INSERT INTO public."QuestionReadHead" (key,"snapshotId") VALUES ('approved-v1','head');`);
  const {retainQuestionSnapshots}=require('../scripts/neon-rollout.cjs');
  const report=await retainQuestionSnapshots(adapter(db));assert.equal(report.deletedOldTargetSnapshots,1);
  assert.deepEqual((await db.query('SELECT id FROM public."QuestionReadSnapshot" ORDER BY id')).rows.map(r=>r.id),['head','rollback']);
 }finally{await db.close();}
});
test('freshness receipt requires both heads and rejects missing/future/expired timestamps',async()=>{
 const {freshness}=require('../scripts/neon-rollout.cjs');
 const client=age=>({$transaction:async fn=>fn({$executeRawUnsafe:async sql=>{assert.match(sql,/READ ONLY|statement_timeout/);},$queryRawUnsafe:async()=>age===undefined?[]:[{ageSeconds:age}]})});
 const healthy=await freshness(client(60),client(120));assert.equal(healthy.within24Hours,true);
 for(const age of [undefined,null,NaN,-1,86401]){
  assert.equal((await freshness(client(age),client(60))).within24Hours,false);
  assert.equal((await freshness(client(60),client(age))).within24Hours,false);
 }
});
