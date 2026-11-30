#!/usr/bin/env node
// One-shot, exact-branch Preview operator. No source database connection/data copy.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {targetURL,manifest,verifiedPayloads,ITEM_HASH_SQL}=require('../lib/question-read-model-core.cjs');
const BRANCH='arena/25610643-proshnobook-com';
async function setup(target){
 return target.$transaction(async tx=>{
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='15s'");
  await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
  const before=await tx.$queryRawUnsafe("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='public'");
  if(before.length)throw Error('EMPTY_TARGET_REQUIRED');
  const ddl=fs.readFileSync(path.join(__dirname,'question-read-model-schema.sql'),'utf8');
  for(const statement of ddl.split(';').map(s=>s.trim()).filter(Boolean))await tx.$executeRawUnsafe(statement);
  await tx.$executeRawUnsafe('SAVEPOINT synthetic_fixture');
  const id=randomUUID(),payload={id:'fixture-only',text:'বাংলা প্রশ্ন x² + ৪',topic:'অধ্যায় ১',options:{type:'CQ',parts:[{marks:4,text:'ব্যাখ্যা কর'}],diagram:{svg:'<svg></svg>'}},correct:'ক',explanation:'পরীক্ষা মাত্র'};
  const [digest]=await tx.$queryRawUnsafe("SELECT encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') AS revision",JSON.stringify(payload));
  const rows=[{id:payload.id,revision:digest.revision,payload}];
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadSnapshot" (id,"sourceCapturedAt","rowCount","manifestHash","publishedAt") VALUES ($1,CURRENT_TIMESTAMP,1,$2,CURRENT_TIMESTAMP)',id,manifest(rows));
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadItem" ("snapshotId",id,revision,payload) VALUES ($1,$2,$3,$4::jsonb)',id,payload.id,digest.revision,JSON.stringify(payload));
  await tx.$executeRawUnsafe('INSERT INTO public."QuestionReadHead" (key,"snapshotId") VALUES (\'approved-v1\',$1)',id);
  const checked=await tx.$queryRawUnsafe(`SELECT i.id,i.revision,i.payload,${ITEM_HASH_SQL} AS "computedRevision" FROM public."QuestionReadItem" i WHERE i."snapshotId"=$1`,id);
  const verified=verifiedPayloads(rows,checked);
  if(!require('node:util').isDeepStrictEqual(verified[0],payload))throw Error('UNICODE_JSON_MISMATCH');
  await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT synthetic_fixture');
  const [counts]=await tx.$queryRawUnsafe('SELECT (SELECT count(*)::int FROM public."QuestionReadSnapshot") AS snapshots,(SELECT count(*)::int FROM public."QuestionReadItem") AS items,(SELECT count(*)::int FROM public."QuestionReadHead") AS heads');
  if(counts.snapshots||counts.items||counts.heads)throw Error('FIXTURE_CLEANUP_FAILED');
  return {ok:true,code:'QUESTION_TARGET_SCHEMA_AND_SYNTHETIC_ROUNDTRIP_OK',preExistingPublicTables:0,snapshots:0,items:0,heads:0,sourceDataCopied:false,productionRoutingChanged:false};
 },{maxWait:10000,timeout:30000});
}
async function main(){
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!==BRANCH||process.env.QUESTION_TARGET_SETUP!=='approved-read-model-v1')throw Error('EXACT_PREVIEW_OPERATOR_GATE_REQUIRED');
 const {PrismaClient}=require('@prisma/client');const target=new PrismaClient({datasourceUrl:targetURL(process.env.QUESTION_DATABASE_URL),log:[]});
 try{console.log('QUESTION_TARGET_SETUP '+JSON.stringify(await setup(target)));}finally{await target.$disconnect();}
}
module.exports={setup};
if(require.main===module)main().catch(()=>{console.log('QUESTION_TARGET_SETUP {"ok":false,"code":"TARGET_SETUP_FAILED_NO_RAW_ERRORS"}');process.exitCode=1;});
