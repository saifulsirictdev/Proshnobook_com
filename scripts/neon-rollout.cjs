#!/usr/bin/env node
// Explicit manual operator. Canonical connection is read-only. Never imported by app/build.
const fs=require('node:fs'),path=require('node:path');
const {configuration,operatorAllowed}=require('./neon-targets-inspect.cjs');
const {setup:setupQuestions}=require('./question-read-model-target-setup.cjs');
const {captureSource,publishSnapshot,refreshSnapshot}=require('./question-read-model-sync.cjs');
const {manifest,ITEM_HASH_SQL}=require('../lib/question-read-model-core.cjs');
const BACKUP='18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi';
const TABLES=['Category','Post','Page','Notice','Testimonial'];
const QUESTION_TABLES=['QuestionReadSnapshot','QuestionReadItem','QuestionReadHead'];
const CONTENT_TABLES=[...TABLES,'ContentReadState'];
let stage='gate';
async function inventory(client){return client.$transaction(async tx=>{
 await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
 await tx.$executeRawUnsafe("SET LOCAL statement_timeout='10s'");
 return tx.$queryRawUnsafe(`SELECT c.relname AS name,c.relrowsecurity AS rls,
  NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee=0) AS "publicRevoked"
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') ORDER BY c.relname`);
 },{maxWait:10000,timeout:15000});}
function checkInventory(rows,expected){
 if(rows.map(r=>r.name).sort().join(',')!==[...expected].sort().join(',')||rows.some(r=>!r.rls||!r.publicRevoked))throw Error('TARGET_SCHEMA_OR_SECURITY_MISMATCH');
}
async function prepare(question,content){
 stage='question_inventory';let rows=await inventory(question);
 if(!rows.length){stage='question_setup';await setupQuestions(question,s=>{stage='question_'+s;});}
 checkInventory(await inventory(question),QUESTION_TABLES);
 stage='content_inventory';rows=await inventory(content);
 if(!rows.length){
  stage='content_setup';
  await content.$transaction(async tx=>{
   await tx.$executeRawUnsafe("SET LOCAL statement_timeout='15s'");
   await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
   const before=await tx.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname='public'");
   if(before.length)throw Error('EMPTY_CONTENT_TARGET_REQUIRED');
   const statements=fs.readFileSync(path.join(__dirname,'neon-content-schema.sql'),'utf8').split(';').map(s=>s.trim()).filter(Boolean);
   for(let i=0;i<statements.length;i++){stage='content_schema_'+i;await tx.$executeRawUnsafe(statements[i]);}
  },{maxWait:10000,timeout:30000});
 }
 checkInventory(await inventory(content),CONTENT_TABLES);
 return {questionTables:3,contentTables:6,rls:true,publicPrivilegesRevoked:true};
}
function predicate(table){return table==='Post'?' WHERE r.published=true':table==='Notice'?' WHERE r.active=true':'';}
function selectRows(table,filtered=true){
 if(!TABLES.includes(table))throw Error('INVALID_CONTENT_TABLE');
 return `SELECT r.id,to_jsonb(r) AS payload,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') AS revision FROM public."${table}" r${filtered?predicate(table):''} ORDER BY r.id LIMIT 10001`;
}
async function captureContent(source){return source.$transaction(async tx=>{
 await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
 await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'");
 await tx.$executeRawUnsafe("SET LOCAL statement_timeout='30s'");
 const [clock]=await tx.$queryRawUnsafe('SELECT transaction_timestamp() AS "capturedAt"');
 const tables={},checks={};let bytes=0;
 for(const table of TABLES){
  const rows=await tx.$queryRawUnsafe(selectRows(table));
  if(rows.length>10000)throw Error('CONTENT_ROW_BOUND_EXCEEDED');
  bytes+=Buffer.byteLength(JSON.stringify(rows));if(bytes>64*1024*1024)throw Error('CONTENT_BYTE_BOUND_EXCEEDED');
  tables[table]=rows;checks[table]={count:rows.length,hash:manifest(rows)};
 }
 return {capturedAt:clock.capturedAt,tables,checks};
 },{isolationLevel:'RepeatableRead',maxWait:10000,timeout:90000});}
async function publishContent(target,snapshot,{replace=false}={}){return target.$transaction(async tx=>{
 await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'");
 await tx.$executeRawUnsafe("SET LOCAL statement_timeout='30s'");
 await tx.$queryRawUnsafe('SELECT 1::int AS locked FROM pg_advisory_xact_lock(706214381)');
 const states=await tx.$queryRawUnsafe('SELECT "capturedAt",manifest FROM public."ContentReadState" WHERE key=\'public-v1\'');
 if(replace&&states.length){
  if(new Date(states[0].capturedAt)>new Date(snapshot.capturedAt))throw Error('OLDER_CONTENT_SNAPSHOT_REJECTED');
  // Never overwrite unexplained target edits/corruption. All app/admin writes
  // remain canonical; require operator reconciliation if the copy was modified.
  for(const table of TABLES){
   const rows=await tx.$queryRawUnsafe(selectRows(table,false)),expected=states[0].manifest[table];
   if(rows.length!==expected?.count||manifest(rows)!==expected.hash)throw Error('CONTENT_TARGET_MODIFIED_RECONCILE_REQUIRED');
  }
  for(const table of ['Post','Category','Page','Notice','Testimonial'])await tx.$executeRawUnsafe(`DELETE FROM public."${table}"`);
  await tx.$executeRawUnsafe('DELETE FROM public."ContentReadState"');
 }else{
  for(const table of CONTENT_TABLES){
   const [row]=await tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM public."${table}"`);
   if(row.n!==0)throw Error('EMPTY_CONTENT_COPY_REQUIRED');
  }
 }
 for(const table of TABLES){
  const rows=snapshot.tables[table];
  // One statement for all categories so parent references remain valid.
  if(rows.length)await tx.$executeRawUnsafe(`INSERT INTO public."${table}" SELECT * FROM jsonb_populate_recordset(NULL::public."${table}",$1::jsonb)`,JSON.stringify(rows.map(r=>r.payload)));
  const checked=await tx.$queryRawUnsafe(selectRows(table,false));
  if(checked.length!==snapshot.checks[table].count||manifest(checked)!==snapshot.checks[table].hash)throw Error('CONTENT_CHECKSUM_MISMATCH');
 }
 await tx.$executeRawUnsafe('INSERT INTO public."ContentReadState" (key,"capturedAt",manifest) VALUES (\'public-v1\',$1,$2::jsonb)',new Date(snapshot.capturedAt),JSON.stringify(snapshot.checks));
 return snapshot.checks;
 },{maxWait:15000,timeout:120000});}
async function verifyQuestions(source,target){
 const current=await captureSource(source);
 return target.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  const [head]=await tx.$queryRawUnsafe(`SELECT s.* FROM public."QuestionReadHead" h JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId" WHERE h.key='approved-v1'`);
  if(!head||!head.publishedAt)throw Error('QUESTION_SNAPSHOT_REQUIRED');
  const rows=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,head.id);
  if(rows.length!==head.rowCount||rows.some(r=>r.revision!==r.computedRevision)||manifest(rows)!==head.manifestHash)throw Error('QUESTION_TARGET_CHECKSUM_MISMATCH');
  const matches=current.rows.length===rows.length&&current.manifestHash===head.manifestHash;
  return {count:rows.length,hash:head.manifestHash,matchesCurrentSource:matches};
 },{maxWait:10000,timeout:30000});
}
async function verifyContent(source,target){
 const current=await captureContent(source);
 return target.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'");
  const [state]=await tx.$queryRawUnsafe('SELECT manifest FROM public."ContentReadState" WHERE key=\'public-v1\'');
  if(!state)throw Error('CONTENT_SNAPSHOT_REQUIRED');
  const checks={};
  for(const table of TABLES){
   const rows=await tx.$queryRawUnsafe(selectRows(table,false));
   const hash=manifest(rows),expected=state.manifest[table];
   if(rows.length!==expected?.count||hash!==expected.hash)throw Error('CONTENT_TARGET_CHECKSUM_MISMATCH');
   checks[table]={count:rows.length,hash,matchesCurrentSource:hash===current.checks[table].hash&&rows.length===current.checks[table].count};
  }
  return checks;
 },{maxWait:10000,timeout:60000});
}
async function retainQuestionSnapshots(target){return target.$transaction(async tx=>{
 await tx.$queryRawUnsafe('SELECT 1::int AS locked FROM pg_advisory_xact_lock(706214380)');
 const old=await tx.$queryRawUnsafe('SELECT id FROM public."QuestionReadSnapshot" WHERE id NOT IN (SELECT "snapshotId" FROM public."QuestionReadHead") ORDER BY "sourceCapturedAt" DESC,id DESC OFFSET 1');
 // Keep the current head plus one most recent non-head rollback snapshot.
 if(old.length){
  const ids=JSON.stringify(old.map(r=>r.id));
  await tx.$executeRawUnsafe('DELETE FROM public."QuestionReadItem" WHERE "snapshotId" IN (SELECT jsonb_array_elements_text($1::jsonb))',ids);
  await tx.$executeRawUnsafe('DELETE FROM public."QuestionReadSnapshot" WHERE id IN (SELECT jsonb_array_elements_text($1::jsonb))',ids);
 }
 return {deletedOldTargetSnapshots:old.length,headPreserved:true,nonHeadSnapshotsRetainedAtMost:1};
 },{maxWait:15000,timeout:60000});}
async function freshness(question,content){
 const query=async(client,sql)=>client.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='10s'");
  const [row]=await tx.$queryRawUnsafe(sql);
  const ageSeconds=Number(row?.ageSeconds);
  return {ageSeconds:row?.ageSeconds==null||!Number.isFinite(ageSeconds)?null:ageSeconds,
    within24Hours:row?.ageSeconds!=null&&Number.isFinite(ageSeconds)&&ageSeconds>=0&&ageSeconds<=86400};
 },{maxWait:10000,timeout:15000});
 const questions=await query(question,`SELECT EXTRACT(EPOCH FROM CURRENT_TIMESTAMP-s."sourceCapturedAt")::float8 AS "ageSeconds" FROM public."QuestionReadHead" h JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId" WHERE h.key='approved-v1'`);
 const editorial=await query(content,`SELECT EXTRACT(EPOCH FROM CURRENT_TIMESTAMP-"capturedAt")::float8 AS "ageSeconds" FROM public."ContentReadState" WHERE key='public-v1'`);
 return {questions,content:editorial,within24Hours:questions.within24Hours&&editorial.within24Hours};
}
async function main(){
 const env=process.env,action=env.NEON_ROLLOUT_ACTION;
 if(!operatorAllowed(env)||!['setup','copy','refresh','verify'].includes(action)||env.VERIFIED_BACKUP_DRIVE_FILE_ID!==BACKUP||env.NEON_ROLLOUT_APPROVED!=='1')throw Error('EXPLICIT_ROLLOUT_AND_BACKUP_GATE_REQUIRED');
 const config=configuration(env);if(config.issues.length)throw Error('NEON_CONFIGURATION_REQUIRED');
 const {PrismaClient}=require('@prisma/client');
 const question=new PrismaClient({datasourceUrl:config.urls.question,log:[]}),content=new PrismaClient({datasourceUrl:config.urls.content,log:[]});
 let source;
 try{
  let result;
  if(action==='setup')result=await prepare(question,content);
  else{
   checkInventory(await inventory(question),QUESTION_TABLES);checkInventory(await inventory(content),CONTENT_TABLES);
   const sourceURL=new URL(env.DATABASE_URL);
   sourceURL.hostname=require('./site-data-backup.cjs').databaseEnv(env.DATABASE_URL).PGHOST;
   sourceURL.searchParams.set('connection_limit','2');sourceURL.searchParams.set('connect_timeout','30');sourceURL.searchParams.set('pool_timeout','30');
   source=new PrismaClient({datasourceUrl:sourceURL.toString(),log:[]});
   if(action==='copy'||action==='refresh'){
    // Content capture precedes publication. Each target is atomic; no cross-DB atomicity.
    stage='source_question_capture';const questions=action==='copy'?await captureSource(source,s=>{stage='source_question_'+s;}):null;
    stage='source_content_capture';const editorial=await captureContent(source);
    stage='publish_questions';const questionReport=action==='refresh'?await refreshSnapshot(source,question,s=>{stage='refresh_question_'+s;}):await publishSnapshot(question,questions,undefined,s=>{stage='publish_question_'+s;});
    stage='publish_content';const contentReport=await publishContent(content,editorial,{replace:action==='refresh'});
    result={questions:questionReport,content:contentReport,...(action==='refresh'?{retention:await retainQuestionSnapshots(question)}:{})};
   }else{
    stage='verify_questions';const questions=await verifyQuestions(source,question);
    stage='verify_content';const editorial=await verifyContent(source,content);
    result={questions,content:editorial};
    if(!questions.matchesCurrentSource||Object.values(editorial).some(t=>!t.matchesCurrentSource))throw Error('SOURCE_CHANGED_RESYNC_REQUIRED');
   }
  }
  if(action!=='setup'){
   stage='verify_freshness';result.freshness=await freshness(question,content);
   if(!result.freshness.within24Hours)throw Error('TARGET_FRESHNESS_REQUIRED');
  }
  return {ok:true,code:'NEON_ROLLOUT_'+action.toUpperCase()+'_OK',result,sourceReadOnly:true,productionRoutingChanged:false};
 }finally{await Promise.all([question.$disconnect(),content.$disconnect(),source?.$disconnect()]);}
}
module.exports={freshness,prepare,inventory,checkInventory,captureContent,publishContent,verifyQuestions,verifyContent,selectRows,TABLES,retainQuestionSnapshots};
if(require.main===module)main().then(report=>{
 console.log(JSON.stringify(report));console.log('::notice title=Neon rollout::'+JSON.stringify(report));
}).catch(error=>{
 const allowed=['TARGET_FRESHNESS_REQUIRED','SOURCE_BYTE_BOUND_EXCEEDED','CONTENT_TARGET_MODIFIED_RECONCILE_REQUIRED','OLDER_CONTENT_SNAPSHOT_REJECTED','SOURCE_SNAPSHOT_BOUND_EXCEEDED','INVALID_SNAPSHOT_MANIFEST','EMPTY_CONTENT_TARGET_REQUIRED','TARGET_SCHEMA_OR_SECURITY_MISMATCH','EMPTY_CONTENT_COPY_REQUIRED','CONTENT_CHECKSUM_MISMATCH','CONTENT_TARGET_CHECKSUM_MISMATCH','QUESTION_TARGET_CHECKSUM_MISMATCH','SOURCE_CHANGED_RESYNC_REQUIRED','EXPLICIT_ROLLOUT_AND_BACKUP_GATE_REQUIRED','NEON_CONFIGURATION_REQUIRED'];
 const report={ok:false,code:allowed.includes(error?.message)?error.message:'NEON_ROLLOUT_FAILED_NO_RAW_ERRORS',stage,...(/^P\d{4}$/.test(error?.code||error?.errorCode)?{driverCode:error.code||error.errorCode}:{}),...(['PrismaClientInitializationError','PrismaClientKnownRequestError','PrismaClientUnknownRequestError','PrismaClientRustPanicError'].includes(error?.name)?{errorType:error.name}:{}),...(/^[0-9A-Z]{5}$/.test(error?.meta?.code)?{sqlState:error.meta.code}:{})};
 console.log('::error title=Neon rollout::'+JSON.stringify(report));process.exitCode=1;
});
