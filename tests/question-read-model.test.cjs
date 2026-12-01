const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {PGlite}=require('@electric-sql/pglite');
const {Prisma}=require('@prisma/client');
const core=require('../lib/question-read-model-core.cjs');
const {captureSource,publishSnapshot,refreshSnapshot}=require('../scripts/question-read-model-sync.cjs');
const {setup}=require('../scripts/question-read-model-target-setup.cjs');
const preview={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/25610643-proshnobook-com',QUESTION_DATABASE_URL:'postgresql://u:p@db.prisma.io/test',QUESTION_READ_MODEL_MODE:'read'};
function adapter(db){
 const queries=[];
 const query=async(text,values=[])=>{queries.push(text);if(text.includes('pg_advisory_xact_lock'))return {rows:[],affectedRows:0};return db.query(text,values);};
 const tagged=(args)=>Array.isArray(args[0])?Prisma.sql(...args):args[0];
 const tx={
  $queryRawUnsafe:async(sql,...params)=>(await query(sql,params)).rows,
  $executeRawUnsafe:async(sql,...params)=>(await query(sql,params)).affectedRows??0,
  $queryRaw:async(...args)=>{const s=tagged(args);return (await query(s.text,s.values)).rows;},
  $executeRaw:async(...args)=>{const s=tagged(args);return (await query(s.text,s.values)).affectedRows??0;},
 };
 const client={...tx,queries,canonicalCalls:0,$transaction:async(fn,opts={})=>{
  await db.exec(opts.isolationLevel==='RepeatableRead'?'BEGIN ISOLATION LEVEL REPEATABLE READ':'BEGIN');
  try{const result=await fn(tx);await db.exec('COMMIT');return result;}catch(e){await db.exec('ROLLBACK');throw e;}
 }};
 client.question={findMany:async({where})=>{
  client.canonicalCalls++;
  const conditions=['q."approved"=true','q.category IN (SELECT jsonb_array_elements_text($1::jsonb))','q.subject=$2'];
  const params=[JSON.stringify(where.category.in),where.subject];
  if(where.topic){conditions.push('q.topic IN (SELECT jsonb_array_elements_text($3::jsonb))');params.push(JSON.stringify(where.topic.in));}
  return (await query(`SELECT ${core.PAYLOAD_SQL} AS payload FROM public."Question" q WHERE ${conditions.join(' AND ')} ORDER BY q.id LIMIT 10001`,params)).rows.map(r=>r.payload);
 }};
 return client;
}
async function databases(fn){
 const sourceDB=new PGlite(),targetDB=new PGlite();
 try{
  await sourceDB.exec('CREATE TABLE public."Question" (id text PRIMARY KEY,category text,subject text,topic text,text text,options jsonb,correct text,explanation text,approved boolean)');
  const q={id:'stable-original-id',category:'Class 6',subject:'বাংলা',topic:'অধ্যায় ১',text:'মূল প্রশ্ন x² + ৪',options:{type:'CQ',parts:[{text:'ব্যাখ্যা',marks:4}],diagram:{svg:'<svg></svg>'}},correct:'ক',explanation:'ব্যাখ্যা'};
  for(const [id,approved] of [[q.id,true],['private-draft',false]])await sourceDB.query('INSERT INTO public."Question" VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)',[id,q.category,q.subject,q.topic,q.text,JSON.stringify(q.options),q.correct,q.explanation,approved]);
  await fn({sourceDB,targetDB,source:adapter(sourceDB),target:adapter(targetDB),q});
 }finally{await sourceDB.close();await targetDB.close();}
}
function reader(source,target,env=preview){
 const js=require('typescript').transpileModule(fs.readFileSync('lib/question-read-model.ts','utf8'),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS,target:require('typescript').ScriptTarget.ES2022}}).outputText;
 const exports={};const context={exports,globalThis:{},process:{env},require:(name)=>{
  if(name==='server-only')return {};
  if(name==='./read-route-telemetry.cjs')return require('../lib/read-route-telemetry.cjs');
  if(name==='@/lib/db')return {db:source};
  if(name==='@prisma/client')return {Prisma,PrismaClient:function(){return target;}};
  if(name==='./verified-question-cache.cjs')return require('../lib/verified-question-cache.cjs');
  if(name==='./neon-database-url.cjs')return require('../lib/neon-database-url.cjs');
  if(name==='./question-read-model-core.cjs')return core;
  throw Error('Unexpected import '+name);
 }};
 vm.runInNewContext(js,context);return exports.loadApprovedModelRows;
}
const scope={categories:['Class 6'],subject:'বাংলা'};
test('target setup executes real DDL, Unicode/JSON synthetic rollback, RLS and refuses nonempty reapply',()=>databases(async({target,targetDB})=>{
 const result=await setup(target);assert.equal(result.items,0);assert.equal(result.sourceDataCopied,false);
 const {rows}=await targetDB.query("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public'");assert.equal(rows.length,3);assert.ok(rows.every(r=>r.rowsecurity));
 await assert.rejects(setup(target),/EMPTY_TARGET_REQUIRED/);
 assert.equal((await targetDB.query('SELECT count(*)::int n FROM public."QuestionReadItem"')).rows[0].n,0);
}));
test('source capture is repeatable/read-only, copies approved only, preserves stable IDs/Unicode/nested JSON and checksums',()=>databases(async({source,target,q})=>{
 await setup(target);const snapshot=await captureSource(source);assert.equal(snapshot.rows.length,1);assert.equal(snapshot.rows[0].id,q.id);assert.deepEqual(snapshot.rows[0].payload.options,q.options);
 assert.match(source.queries.join('\n'),/SET TRANSACTION READ ONLY/);assert.doesNotMatch(source.queries.join('\n'),/\b(INSERT|UPDATE|DELETE|ALTER|CREATE)\b/);
 const report=await publishSnapshot(target,snapshot);assert.equal(report.rowCount,1);assert.equal(report.manifestHash,core.manifest(snapshot.rows));
 const load=reader(source,target);const rows=await load(scope);assert.equal(rows.length,1);assert.equal(rows[0].id,q.id);assert.equal(rows[0].text,q.text);assert.equal(source.canonicalCalls,0);
}));
test('canonical edits invalidate the payload immediately without waiting for target sync; resync replaces head only',()=>databases(async({sourceDB,targetDB,source,target})=>{
 await setup(target);await publishSnapshot(target,await captureSource(source),'first');
 await sourceDB.query('UPDATE public."Question" SET text=$1 WHERE id=$2',['সংশোধিত প্রশ্ন','stable-original-id']);
 const rows=await reader(source,target)(scope);assert.equal(rows[0].text,'সংশোধিত প্রশ্ন');assert.equal(source.canonicalCalls,1);
 await publishSnapshot(target,await captureSource(source),'second');
 assert.equal((await reader(source,target)(scope))[0].text,'সংশোধিত প্রশ্ন');assert.equal(source.canonicalCalls,1);
 assert.equal((await targetDB.query('SELECT count(*)::int n FROM public."QuestionReadSnapshot"')).rows[0].n,2);
}));
test('revocation, deletion, category change, private drafts and wrong scope never serve old target content',()=>databases(async({sourceDB,source,target})=>{
 await setup(target);await publishSnapshot(target,await captureSource(source));const load=reader(source,target);
 await sourceDB.exec('UPDATE public."Question" SET approved=false');assert.equal((await load(scope)).length,0);
 await sourceDB.exec('UPDATE public."Question" SET approved=true WHERE id=\'stable-original-id\'; UPDATE public."Question" SET category=\'Class 7\' WHERE id=\'stable-original-id\'');assert.equal((await load(scope)).length,0);
 assert.equal((await load({...scope,subject:'অনুমোদিত নয়'})).length,0);
 await sourceDB.exec('DELETE FROM public."Question"');assert.equal((await load(scope)).length,0);
}));
test('target outage, corruption, expired snapshots and shadow/off mode return canonical content, never stale data',()=>databases(async({source,target,targetDB})=>{
 await setup(target);await publishSnapshot(target,await captureSource(source));
 const broken={...target,$transaction:async()=>{throw Error('private-secret-error');}};
 assert.equal((await reader(source,broken)(scope)).length,1);
 await targetDB.exec(`UPDATE public."QuestionReadItem" SET payload=jsonb_set(payload,'{text}','"corrupt"')`);
 assert.notEqual((await reader(source,target)(scope))[0].text,'corrupt');
 await targetDB.exec(`UPDATE public."QuestionReadSnapshot" SET "sourceCapturedAt"=CURRENT_TIMESTAMP-INTERVAL '25 hours'`);
 assert.equal((await reader(source,target)(scope)).length,1);
 assert.equal((await reader(source,target,{...preview,QUESTION_READ_MODEL_MODE:'shadow'})(scope)).length,1);
 assert.equal((await reader(source,broken,{...preview,QUESTION_READ_MODEL_MODE:'off'})(scope)).length,1);
}));
test('unchanged verified snapshot refresh reuses head without retaining duplicate payloads',()=>databases(async({source,target,targetDB})=>{
 await setup(target);const snapshot=await captureSource(source);await publishSnapshot(target,snapshot,'original');
 const refreshed=await publishSnapshot(target,await captureSource(source),'unused');
 assert.equal(refreshed.reusedVerifiedSnapshot,true);assert.equal(refreshed.snapshotId,'original');
 assert.equal((await targetDB.query('SELECT count(*)::int n FROM public."QuestionReadSnapshot"')).rows[0].n,1);
}));
test('failed checksum and older publication roll back atomically without replacing previous snapshot',()=>databases(async({source,target,targetDB})=>{
 await setup(target);const good=await captureSource(source);await publishSnapshot(target,good,'original');
 const bad={...good,rows:good.rows.map(r=>({...r,payload:{...r.payload,text:'tampered'}}))};
 await assert.rejects(publishSnapshot(target,bad,'bad'),/CHECKSUM_MISMATCH/);
 await assert.rejects(publishSnapshot(target,{...good,capturedAt:new Date(0)},'old'),/OLDER_SNAPSHOT_REJECTED/);
 assert.equal((await targetDB.query('SELECT "snapshotId" FROM public."QuestionReadHead"')).rows[0].snapshotId,'original');
 assert.equal((await targetDB.query('SELECT count(*)::int n FROM public."QuestionReadSnapshot"')).rows[0].n,1);
}));
test('feature flag fails closed outside exact Preview or explicit Production release approval; target must be separate Prisma Postgres',()=>{
 assert.equal(core.readMode({}), 'off');assert.equal(core.readMode({...preview,VERCEL_ENV:'production'}),'off');assert.equal(core.readMode({...preview,VERCEL_GIT_COMMIT_REF:'main'}),'off');
 assert.equal(core.readMode({...preview,VERCEL_ENV:'production',QUESTION_READ_MODEL_PRODUCTION_APPROVED:'1'}),'read');
 for(const url of ['postgres://u:p@ep-x.neon.tech/app','postgres://u:p@x.supabase.co/db','https://db.prisma.io/db','postgres://u@db.prisma.io/db'])assert.throws(()=>core.targetURL(url));
 assert.throws(()=>core.targetURL(preview.QUESTION_DATABASE_URL,preview.QUESTION_DATABASE_URL));
 assert.throws(()=>core.manifest([{id:'x',revision:'0'.repeat(64)},{id:'x',revision:'0'.repeat(64)}]));
});
test('integration is only internal approved assembly; auth, private drafts and financial transactions stay canonical',()=>{
 const action=fs.readFileSync('app/actions/auto-model.ts','utf8'),wallet=fs.readFileSync('lib/wallet.ts','utf8'),lib=fs.readFileSync('lib/question-read-model.ts','utf8');
 assert.ok(action.indexOf('if(!user?.id||user.role===')<action.indexOf('return prepareRegisteredBank(p)'));
 assert.equal((action.match(/await loadApprovedModelRows/g)||[]).length,2);
 assert.equal((action.match(/loadVisibleModelRows\(/g)||[]).length,2);
 assert.match(action,/pendingSource\(user.id\)/);
 assert.match(lib,/where: \{ \.\.\.filter, approved: false, source: privateSource \}/);
 assert.match(lib,/db.question.findMany/);
 assert.match(wallet,/tx.question.findMany/);assert.doesNotMatch(wallet,/question-read-model|QUESTION_DATABASE/);
 assert.match(lib,/import "server-only"/);assert.match(lib,/q\."approved"=true/);assert.match(lib,/observedCanonical\(canonical, "approved_questions", "canonical_fallback", process.env\)/);
 assert.doesNotMatch(fs.readFileSync('package.json','utf8'),/question-read-model-(sync|target-setup)/);
});
test('manual sync requires verified backup reference and server-only source/target secrets; diagnostics cannot run backup jobs',()=>{
 const {preflight,VERIFIED_BACKUP}=require('../scripts/question-read-model-sync-preflight.cjs');
 assert.deepEqual(preflight({}),{ok:false,issues:['VERIFIED_BACKUP_REFERENCE_REQUIRED','DATABASE_URL_MISSING','QUESTION_DATABASE_URL_MISSING']});
 const valid={VERIFIED_BACKUP_DRIVE_FILE_ID:VERIFIED_BACKUP,DATABASE_URL:'postgresql://u:p@ep-fixture.neon.tech/app',QUESTION_DATABASE_URL:preview.QUESTION_DATABASE_URL};
 assert.equal(preflight(valid).ok,true);assert.equal(preflight({...valid,QUESTION_DATABASE_URL:'postgres://private:private@bad.invalid/app'}).ok,false);
 assert.doesNotMatch(JSON.stringify(preflight({...valid,QUESTION_DATABASE_URL:'postgres://private:private@bad.invalid/app'})),/private|bad\.invalid/);
 const workflow=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 for(const job of ['restore-smoke','audit','backup']){
  const guard=workflow.split(`  ${job}:\n`)[1].split('\n')[0];
  assert.ok(guard.includes('inputs.question_read_model_sync != true &&'));
  assert.ok(guard.includes("inputs.drive_backup_run_id == ''"));
 }
 assert.match(workflow,/question-read-model-sync-preflight\.cjs/);assert.doesNotMatch(workflow,/schedule:|push:|pull_request:/);
 const sync=fs.readFileSync('scripts/question-read-model-sync.cjs','utf8');assert.match(sync,/QUESTION_READ_MODEL_SYNC_APPROVED/);assert.doesNotMatch(sync,/DROP TABLE|TRUNCATE|DELETE FROM/);
});
test('operator setup failures return only constant stage and allowlisted driver codes, never credentials/errors',()=>{
 const {safeFailure}=require('../scripts/question-read-model-target-setup.cjs');
 const result=safeFailure({message:'postgres://private:password@secret-host/db',code:'P2010',meta:{code:'42501',message:'private SQL payload'}},'schema_statement_0');
 assert.deepEqual(result,{ok:false,code:'TARGET_SETUP_FAILED_NO_RAW_ERRORS',stage:'schema_statement_0',driverCode:'P2010',sqlState:'42501'});
 assert.doesNotMatch(JSON.stringify(result),/private|password|secret-host/);
});
test('permission denied at PUBLIC revoke rolls back all DDL; readonly catalog confirms empty target',()=>databases(async({target,targetDB})=>{
 const denied={...target,$transaction:fn=>target.$transaction(tx=>fn({...tx,$executeRawUnsafe:async(sql,...args)=>{
  if(sql.startsWith('REVOKE ALL'))throw Object.assign(Error('redacted'),{code:'P2010',meta:{code:'42501'}});
  return tx.$executeRawUnsafe(sql,...args);
 }}))};
 let stage;await assert.rejects(setup(denied,s=>{stage=s;}),/redacted/);assert.equal(stage,'schema_statement_6');
 const {inspect}=require('../scripts/question-read-model-target-setup.cjs');
 const report=await inspect(target);assert.equal(report.publicTableCount,0);assert.equal(report.readOnly,true);
 assert.match(target.queries.join('\n'),/SET TRANSACTION READ ONLY/);
 assert.equal((await targetDB.query("SELECT count(*)::int n FROM pg_tables WHERE schemaname='public'")).rows[0].n,0);
}));
test('Actions inspect is exact-repository/branch and readonly-only; inspect always suppresses sync and backup jobs',()=>{
 const {operatorAllowed}=require('../scripts/question-read-model-target-setup.cjs');
 const env={GITHUB_ACTIONS:'true',GITHUB_REF:'refs/heads/arena/25610643-proshnobook-com',GITHUB_REPOSITORY:'saifulsirictdev/Proshnobook_com',QUESTION_TARGET_SETUP:'inspect-read-model-v1'};
 assert.equal(operatorAllowed(env),true);
 for(const patch of [{QUESTION_TARGET_SETUP:'approved-read-model-v1'},{GITHUB_REF:'refs/heads/main'},{GITHUB_REPOSITORY:'other/repo'},{GITHUB_ACTIONS:'false'}])assert.equal(operatorAllowed({...env,...patch}),false);
 const workflow=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 assert.equal((workflow.match(/inputs.question_read_model_sync != true && inputs.question_read_model_inspect != true &&/g)||[]).length,3);
 assert.match(workflow,/if: \$\{\{ inputs.question_read_model_sync == true && inputs.question_read_model_inspect != true \}\}/);
 assert.match(workflow,/QUESTION_TARGET_SETUP: inspect-read-model-v1/);
});
test('Neon cache revalidates canonical on every hit, isolates mutable objects, and never caches source approval',()=>databases(async({sourceDB,source,target})=>{
 await setup(target);await publishSnapshot(target,await captureSource(source));
 const env={...preview,NEON_QUESTION_DATABASE_URL:'postgres://u:p@ep-target.neon.tech/db',NEON_QUESTION_READ_MODE:'read'};
 const load=reader(source,target,env);
 const first=await load(scope);const targetReads=target.queries.length;
 first[0].text='caller mutation';first[0].options.parts[0].text='caller nested mutation';
 const second=await load(scope);assert.equal(target.queries.length,targetReads);assert.notEqual(second[0].text,'caller mutation');assert.notEqual(second[0].options.parts[0].text,'caller nested mutation');
 assert.equal(source.canonicalCalls,0);
 await sourceDB.query('UPDATE public."Question" SET text=$1 WHERE id=$2',['নতুন লেখা','stable-original-id']);
 assert.equal((await load(scope))[0].text,'নতুন লেখা');assert.equal(source.canonicalCalls,1);
 await sourceDB.exec('UPDATE public."Question" SET approved=false');assert.equal((await load(scope)).length,0);
 const broken={...source,$queryRaw:async()=>{throw Error('source unavailable');},question:{findMany:async()=>{throw Error('canonical unavailable');}}};
 await assert.rejects(reader(broken,target,env)(scope),/canonical unavailable/);
}));

test('hash-only refresh verifies target and source changes force full publication',()=>databases(async({source,target,sourceDB,targetDB})=>{
 await setup(target);await publishSnapshot(target,await captureSource(source),'original');
 const unchanged=await refreshSnapshot(source,target);assert.equal(unchanged.sourcePayloadTransferred,false);assert.equal(unchanged.snapshotId,'original');
 await sourceDB.exec(`UPDATE public."Question" SET text='updated' WHERE id='stable-original-id'`);
 const changed=await refreshSnapshot(source,target);assert.notEqual(changed.snapshotId,'original');
 assert.equal((await reader(source,target)(scope))[0].text,'updated');
 await targetDB.exec(`UPDATE public."QuestionReadItem" SET payload=jsonb_set(payload,'{text}','"tampered"')`);
 await assert.rejects(refreshSnapshot(source,target),/CHECKSUM_MISMATCH/);
}));
