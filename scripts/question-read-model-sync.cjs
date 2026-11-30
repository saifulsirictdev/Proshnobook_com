#!/usr/bin/env node
// Explicit operator run only. Neon is read-only; versioned target snapshots only.
const {randomUUID}=require('node:crypto');
const {PAYLOAD_SQL,REVISION_SQL,ITEM_HASH_SQL,manifest,targetURL}=require('../lib/question-read-model-core.cjs');
async function captureSource(source,onStage=()=>{}){
 onStage("transaction_start");
 return source.$transaction(async tx=>{
  onStage('readonly_settings');
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '60s'");
  await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '2s'");
  onStage('source_clock');
  const [clock]=await tx.$queryRawUnsafe('SELECT transaction_timestamp() AS "capturedAt"');
  onStage('approved_question_select');
  const rows=await tx.$queryRawUnsafe(`SELECT q."id",${REVISION_SQL} AS revision,${PAYLOAD_SQL} AS payload FROM public."Question" q WHERE q."approved" = true ORDER BY q."id" LIMIT 100001`);
  onStage('source_manifest');
  if(rows.length>100000)throw Error('SOURCE_SNAPSHOT_BOUND_EXCEEDED');
  if(Buffer.byteLength(JSON.stringify(rows))>96*1024*1024)throw Error('SOURCE_BYTE_BOUND_EXCEEDED');
  return {capturedAt:clock.capturedAt,rows,manifestHash:manifest(rows)};
 },{isolationLevel:'RepeatableRead',maxWait:10000,timeout:90000});
}
async function publishSnapshot(target,snapshot,id=randomUUID(),onStage=()=>{}){
 if(!Number.isFinite(new Date(snapshot.capturedAt).getTime())||manifest(snapshot.rows)!==snapshot.manifestHash)throw Error('INVALID_SOURCE_SNAPSHOT');
 return target.$transaction(async tx=>{
  // Serialize publishers only on the target, never lock the source database.
  onStage("advisory_lock");
  await tx.$queryRawUnsafe("SELECT 1::int AS locked FROM pg_advisory_xact_lock(706214380)");
  onStage("existing_head");
  const heads=await tx.$queryRawUnsafe('SELECT s.id,s."sourceCapturedAt",s."manifestHash",s."rowCount" FROM public."QuestionReadHead" h JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId" WHERE h.key=\'approved-v1\'');
  if(heads[0]&&new Date(heads[0].sourceCapturedAt)>new Date(snapshot.capturedAt))throw Error('OLDER_SNAPSHOT_REJECTED');
  const previous=heads[0];
  if(previous&&previous.manifestHash===snapshot.manifestHash&&previous.rowCount===snapshot.rows.length){
   onStage('verify_unchanged_snapshot');
   const supplied=await tx.$queryRawUnsafe("SELECT r.id,r.revision,encode(sha256(convert_to(r.payload::text,'UTF8')),'hex') AS \"computedRevision\" FROM jsonb_to_recordset($1::jsonb) AS r(id text,revision text,payload jsonb)",JSON.stringify(snapshot.rows));
   if(supplied.some(r=>r.revision!==r.computedRevision))throw Error('TARGET_CHECKSUM_MISMATCH');
   const existing=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,previous.id);
   if(existing.length===snapshot.rows.length&&existing.every(r=>r.revision===r.computedRevision)&&manifest(existing)===snapshot.manifestHash){
    await tx.$executeRawUnsafe('UPDATE public."QuestionReadSnapshot" SET "sourceCapturedAt"=$1,"publishedAt"=CURRENT_TIMESTAMP WHERE id=$2',new Date(snapshot.capturedAt),previous.id);
    return {snapshotId:previous.id,rowCount:existing.length,manifestHash:snapshot.manifestHash,reusedVerifiedSnapshot:true};
   }
  }
  onStage('insert_snapshot');
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadSnapshot" (id,"sourceCapturedAt","rowCount","manifestHash") VALUES ($1,$2,$3,$4)',id,new Date(snapshot.capturedAt),snapshot.rows.length,snapshot.manifestHash);
  onStage("insert_items");
  for(let offset=0;offset<snapshot.rows.length;offset+=200){
   const chunk=snapshot.rows.slice(offset,offset+200);
   await tx.$executeRawUnsafe(`INSERT INTO public."QuestionReadItem" ("snapshotId",id,revision,payload) SELECT $1,r.id,r.revision,r.payload FROM jsonb_to_recordset($2::jsonb) AS r(id text,revision text,payload jsonb)`,id,JSON.stringify(chunk));
  }
  onStage("target_checksum");
  const checked=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,id);
  if(checked.length!==snapshot.rows.length||checked.some(r=>r.revision!==r.computedRevision)||manifest(checked)!==snapshot.manifestHash)throw Error('TARGET_CHECKSUM_MISMATCH');
  onStage('publish_head');
  await tx.$executeRawUnsafe('UPDATE public."QuestionReadSnapshot" SET "publishedAt"=CURRENT_TIMESTAMP WHERE id=$1',id);
  await tx.$executeRawUnsafe(`INSERT INTO public."QuestionReadHead" (key,"snapshotId") VALUES ('approved-v1',$1) ON CONFLICT (key) DO UPDATE SET "snapshotId"=EXCLUDED."snapshotId"`,id);
  return {snapshotId:id,rowCount:checked.length,manifestHash:snapshot.manifestHash};
 },{maxWait:15000,timeout:120000});
}
// Unchanged daily refresh transfers source IDs/hashes, not all question payloads.
// Every revision covers all replicated fields and approval is read afresh.
async function refreshSnapshot(source,target,onStage=()=>{}){
 const snapshot=await source.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='30s'");
  const [clock]=await tx.$queryRawUnsafe('SELECT transaction_timestamp() AS "capturedAt"');
  const rows=await tx.$queryRawUnsafe(`SELECT q."id",${REVISION_SQL} AS revision FROM public."Question" q WHERE q."approved"=true ORDER BY q."id" LIMIT 100001`);
  if(rows.length>100000)throw Error('SOURCE_SNAPSHOT_BOUND_EXCEEDED');
  return {capturedAt:clock.capturedAt,rows,manifestHash:manifest(rows)};
 },{isolationLevel:'RepeatableRead',maxWait:10000,timeout:60000});
 const reused=await target.$transaction(async tx=>{
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='30s'");
  await tx.$queryRawUnsafe('SELECT 1::int AS locked FROM pg_advisory_xact_lock(706214380)');
  const [head]=await tx.$queryRawUnsafe(`SELECT s.id,s."sourceCapturedAt",s."manifestHash",s."rowCount" FROM public."QuestionReadHead" h JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId" WHERE h.key='approved-v1'`);
  if(head&&new Date(head.sourceCapturedAt)>new Date(snapshot.capturedAt))throw Error('OLDER_SNAPSHOT_REJECTED');
  if(!head||head.rowCount!==snapshot.rows.length||head.manifestHash!==snapshot.manifestHash)return null;
  const rows=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,head.id);
  if(rows.length!==snapshot.rows.length||rows.some(r=>r.revision!==r.computedRevision)||manifest(rows)!==snapshot.manifestHash)throw Error('TARGET_CHECKSUM_MISMATCH');
  await tx.$executeRawUnsafe('UPDATE public."QuestionReadSnapshot" SET "sourceCapturedAt"=$1,"publishedAt"=CURRENT_TIMESTAMP WHERE id=$2',new Date(snapshot.capturedAt),head.id);
  return {snapshotId:head.id,rowCount:rows.length,manifestHash:snapshot.manifestHash,reusedVerifiedSnapshot:true,sourcePayloadTransferred:false};
 },{maxWait:15000,timeout:60000});
 return reused||publishSnapshot(target,await captureSource(source,onStage),undefined,onStage);
}
async function main(){
 if(process.argv.slice(2).join(' ')!=='--apply'||process.env.QUESTION_READ_MODEL_SYNC_APPROVED!=='1')throw Error('EXPLICIT_OPERATOR_SYNC_APPROVAL_REQUIRED');
 const {databaseEnv}=require('./site-data-backup.cjs');databaseEnv(process.env.DATABASE_URL);
 const url=targetURL(process.env.QUESTION_DATABASE_URL,process.env.DATABASE_URL);
 const {PrismaClient}=require('@prisma/client');
 const source=new PrismaClient({log:[]}),target=new PrismaClient({datasourceUrl:url,log:[]});
 try{
  const snapshot=await captureSource(source);const report=await publishSnapshot(target,snapshot);
  console.log(JSON.stringify({ok:true,code:'QUESTION_READ_MODEL_SYNC_VERIFIED',...report,sourceReadOnly:true,productionRoutingChanged:false}));
 }finally{await Promise.all([source.$disconnect(),target.$disconnect()]);}
}
module.exports={captureSource,publishSnapshot,refreshSnapshot};
if(require.main===module)main().catch(()=>{console.error('QUESTION_READ_MODEL_SYNC_FAILED: check secure configuration, target schema and backup gate; sensitive errors suppressed.');process.exitCode=1;});
