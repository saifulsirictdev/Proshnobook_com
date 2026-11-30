const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {configuration,operatorAllowed,inspect,run}=require('../scripts/neon-targets-inspect.cjs');
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'saifulsirictdev/Proshnobook_com',GITHUB_REF:'refs/heads/arena/25610643-proshnobook-com',DATABASE_URL:'postgresql://u:secret@ep-original.us-east-2.aws.neon.tech/app',NEON_QUESTION_DATABASE_URL:'postgresql://u:secret@ep-questions-pooler.us-east-2.aws.neon.tech/app',NEON_CONTENT_DATABASE_URL:'postgresql://u:secret@ep-content.us-east-2.aws.neon.tech/app'};
test('requires two separate Neon targets, canonical separation, credentials and host boundary',()=>{
 assert.deepEqual(configuration(env).issues,[]);
 assert.ok(configuration({...env,NEON_QUESTION_DATABASE_URL:env.DATABASE_URL.replace('ep-original.','ep-original-pooler.')}).issues.includes('NEON_QUESTION_DATABASE_URL_MUST_DIFFER_FROM_CANONICAL'));
 assert.ok(configuration({...env,NEON_CONTENT_DATABASE_URL:env.NEON_QUESTION_DATABASE_URL.replace('-pooler.','.')}).issues.includes('TARGET_DATABASES_MUST_DIFFER'));
 for(const url of ['postgres://u:p@neon.tech.evil.test/db','https://u:p@ep-a.neon.tech/db','postgres://u@ep-a.neon.tech/db'])assert.ok(configuration({...env,NEON_CONTENT_DATABASE_URL:url}).issues.includes('NEON_CONTENT_DATABASE_URL_INVALID'));
 assert.ok(configuration({...env,NEON_CONTENT_DATABASE_URL:''}).issues.includes('NEON_CONTENT_DATABASE_URL_MISSING'));
});
test('only exact Actions repository/branch is permitted and failed configuration never connects',async()=>{
 for(const patch of [{GITHUB_REF:'refs/heads/main'},{GITHUB_ACTIONS:'false'},{GITHUB_REPOSITORY:'someone/repo'}])assert.equal(operatorAllowed({...env,...patch}),false);
 let calls=0;const report=await run({...env,NEON_CONTENT_DATABASE_URL:''},()=>{calls++;});
 assert.equal(calls,0);assert.equal(report.ok,false);assert.doesNotMatch(JSON.stringify(report),/secret|ep-original/);
});
test('real SQL inspection is readonly aggregate catalog only, no application reads or writes',async()=>{
 const db=new PGlite(),queries=[];
 const client={$transaction:async fn=>{
  await db.exec('BEGIN');
  const tx={$executeRawUnsafe:async sql=>{queries.push(sql);await db.exec(sql);},$queryRawUnsafe:async sql=>{queries.push(sql);return (await db.query(sql)).rows;}};
  try{const r=await fn(tx);await db.exec('COMMIT');return r;}catch(e){await db.exec('ROLLBACK');throw e;}
 }};
 try{
  const report=await inspect(client);assert.equal(report.readOnly,true);assert.equal(report.publicTableCount,0);
  assert.equal(queries[0],'SET TRANSACTION READ ONLY');
  assert.doesNotMatch(queries.join('\n'),/\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\s+(TABLE|INTO|FROM)/i);
  assert.match(queries.join('\n'),/pg_catalog.pg_tables/);
 }finally{await db.close();}
});
test('both targets tested independently, source never instantiated, raw errors never returned',async()=>{
 const urls=[];let disconnected=0;
 const report=await run(env,options=>{urls.push(options.datasourceUrl);return {$transaction:async()=>{throw Error('secret connection password');},$disconnect:async()=>{disconnected++;}};});
 assert.equal(urls.length,2);assert.ok(urls.every(u=>!u.includes('ep-original')));assert.equal(disconnected,2);
 assert.equal(report.ok,false);assert.equal(report.sourceConnected,false);assert.doesNotMatch(JSON.stringify(report),/secret|password|postgresql/);
});
test('manual inspection workflow has no migrations, sync, deploy, source backup or automatic trigger',()=>{
 const all=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 const workflow=all.split('  inspect-neon-targets:')[1].split('      - name: Explicit protected Neon target operation')[0];
 assert.match(all,/neon_targets_inspect:/);
 assert.equal((all.match(/inputs.neon_targets_inspect != true/g)||[]).length,5);
 assert.match(all,/workflow_dispatch:/);assert.doesNotMatch(workflow,/schedule:|push:|pull_request:|--apply|prisma (db|migrate)|neon deploy|site-data-backup.cjs|question-read-model-sync.cjs/);
 assert.match(workflow,/persist-credentials: false/);assert.match(workflow,/NEON_CONTENT_DATABASE_URL/);
});
