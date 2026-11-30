#!/usr/bin/env node
// One-shot, exact-branch Preview operator. No source database connection/data copy.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {targetURL,manifest,verifiedPayloads,ITEM_HASH_SQL}=require('../lib/question-read-model-core.cjs');
const BRANCH='arena/25610643-proshnobook-com';
async function setup(target,onStage=()=>{}){
 onStage('connect');
 return target.$transaction(async tx=>{
  onStage('empty_target_inventory');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='15s'");
  await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
  const before=await tx.$queryRawUnsafe("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='public'");
  if(before.length)throw Error('EMPTY_TARGET_REQUIRED');
  const ddl=fs.readFileSync(path.join(__dirname,'question-read-model-schema.sql'),'utf8');
  const statements=ddl.split(';').map(s=>s.trim()).filter(Boolean);
  for(let i=0;i<statements.length;i++){onStage(`schema_statement_${i}`);await tx.$executeRawUnsafe(statements[i]);}
  onStage('fixture_savepoint');
  await tx.$executeRawUnsafe('SAVEPOINT synthetic_fixture');
  const id=randomUUID(),payload={id:'fixture-only',text:'বাংলা প্রশ্ন x² + ৪',topic:'অধ্যায় ১',options:{type:'CQ',parts:[{marks:4,text:'ব্যাখ্যা কর'}],diagram:{svg:'<svg></svg>'}},correct:'ক',explanation:'পরীক্ষা মাত্র'};
  onStage('fixture_digest');
  const [digest]=await tx.$queryRawUnsafe("SELECT encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') AS revision",JSON.stringify(payload));
  const rows=[{id:payload.id,revision:digest.revision,payload}];
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadSnapshot" (id,"sourceCapturedAt","rowCount","manifestHash","publishedAt") VALUES ($1,CURRENT_TIMESTAMP,1,$2,CURRENT_TIMESTAMP)',id,manifest(rows));
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadItem" ("snapshotId",id,revision,payload) VALUES ($1,$2,$3,$4::jsonb)',id,payload.id,digest.revision,JSON.stringify(payload));
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadHead" (key,"snapshotId") VALUES (\'approved-v1\',$1)',id);
  const checked=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,i.payload,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,id);
  const verified=verifiedPayloads(rows,checked);
  if(!require('node:util').isDeepStrictEqual(verified[0],payload))throw Error('UNICODE_JSON_MISMATCH');
  onStage('fixture_rollback');
  await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT synthetic_fixture');
  const [counts]=await tx.$queryRawUnsafe('SELECT (SELECT count(*)::int FROM public."QuestionReadSnapshot") AS snapshots,(SELECT count(*)::int FROM public."QuestionReadItem") AS items,(SELECT count(*)::int FROM public."QuestionReadHead") AS heads');
  if(counts.snapshots||counts.items||counts.heads)throw Error('FIXTURE_CLEANUP_FAILED');
  return {ok:true,code:'QUESTION_TARGET_SCHEMA_AND_SYNTHETIC_ROUNDTRIP_OK',preExistingPublicTables:0,snapshots:0,items:0,heads:0,sourceDataCopied:false,productionRoutingChanged:false};
 },{maxWait:10000,timeout:30000});
}
async function inspect(target){
 return target.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='15s'");
  const tables=await tx.$queryRawUnsafe("SELECT tablename,rowsecurity FROM pg_catalog.pg_tables WHERE schemaname='public'");
  const expected=['QuestionReadSnapshot','QuestionReadItem','QuestionReadHead'];
  const [privileges]=await tx.$queryRawUnsafe("SELECT has_schema_privilege(current_user,'public','CREATE') AS \"canCreateInPublic\"");
  return {ok:true,code:'QUESTION_TARGET_READONLY_CATALOG_OK',readOnly:true,publicTableCount:tables.length,
   readModelTableCount:tables.filter(t=>expected.includes(t.tablename)).length,
   unrelatedTableCount:tables.filter(t=>!expected.includes(t.tablename)).length,
   readModelRlsCount:tables.filter(t=>expected.includes(t.tablename)&&t.rowsecurity).length,
   canCreateInPublic:privileges.canCreateInPublic,sourceDataCopied:false,productionRoutingChanged:false};
 },{maxWait:10000,timeout:30000});
}
let lastStage='operator_gate';
function operatorAllowed(env){
 const preview=env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===BRANCH;
 const actionsInspect=env.GITHUB_ACTIONS==='true'&&env.GITHUB_REF===`refs/heads/${BRANCH}`&&env.GITHUB_REPOSITORY==='saifulsirictdev/Proshnobook_com'&&env.QUESTION_TARGET_SETUP==='inspect-read-model-v1';
 return (preview&&['approved-read-model-v1','inspect-read-model-v1'].includes(env.QUESTION_TARGET_SETUP))||actionsInspect;
}
async function main(){
 if(!operatorAllowed(process.env))throw Error('EXACT_PREVIEW_OPERATOR_GATE_REQUIRED');
 const {PrismaClient}=require('@prisma/client');const target=new PrismaClient({datasourceUrl:targetURL(process.env.QUESTION_DATABASE_URL),log:[]});
 try{
  const inspectOnly=process.env.QUESTION_TARGET_SETUP==='inspect-read-model-v1';
  if(inspectOnly)lastStage='readonly_catalog';
  console.log('QUESTION_TARGET_SETUP '+JSON.stringify(inspectOnly?await inspect(target):await setup(target,stage=>{lastStage=stage;})));
 }finally{await target.$disconnect();}
}
function safeFailure(error,stage){
 const known=['EMPTY_TARGET_REQUIRED','EXACT_PREVIEW_OPERATOR_GATE_REQUIRED','PRISMA_POSTGRES_TARGET_REQUIRED','UNICODE_JSON_MISMATCH','FIXTURE_CLEANUP_FAILED'];
 return {ok:false,code:known.includes(error?.message)?error.message:'TARGET_SETUP_FAILED_NO_RAW_ERRORS',stage,
  ...(typeof error?.code==='string'&&/^P\d{4}$/.test(error.code)?{driverCode:error.code}:{}),
  ...(typeof error?.meta?.code==='string'&&/^[0-9A-Z]{5}$/.test(error.meta.code)?{sqlState:error.meta.code}:{})};
}
module.exports={setup,inspect,safeFailure,operatorAllowed};
if(require.main===module)main().catch(error=>{console.log('QUESTION_TARGET_SETUP '+JSON.stringify(safeFailure(error,lastStage)));process.exitCode=1;});
