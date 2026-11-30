#!/usr/bin/env node
// Manual diagnostic only. No source connection, application records, DDL or writes.
const BRANCH='arena/25610643-proshnobook-com';
const TARGETS=[['question','NEON_QUESTION_DATABASE_URL'],['content','NEON_CONTENT_DATABASE_URL']];
function parse(raw){
 const u=new URL(raw||'invalid:');
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.hostname.endsWith('.neon.tech')||!u.username||!u.password||u.pathname.length<2||u.hash)throw Error('INVALID_NEON_URL');
 return u;
}
function identity(u){return u.hostname.replace(/-pooler(?=\.)/,'')+u.pathname;}
function configuration(env){
 const issues=[],urls={};
 let source;
 try{source=parse(env.DATABASE_URL);}catch{issues.push('CANONICAL_NEON_URL_REQUIRED_FOR_SEPARATION_CHECK');}
 for(const [label,key] of TARGETS){
  if(!env[key]){issues.push(key+'_MISSING');continue;}
  try{
   const u=parse(env[key]);
   if(source&&identity(u)===identity(source))issues.push(key+'_MUST_DIFFER_FROM_CANONICAL');
   u.searchParams.set('connection_limit','1');u.searchParams.set('connect_timeout','10');u.searchParams.set('pool_timeout','10');
   urls[label]=u.toString();
  }catch{issues.push(key+'_INVALID');}
 }
 if(urls.question&&urls.content&&identity(parse(urls.question))===identity(parse(urls.content)))issues.push('TARGET_DATABASES_MUST_DIFFER');
 return {issues,urls};
}
function operatorAllowed(env){return env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='saifulsirictdev/Proshnobook_com'&&env.GITHUB_REF===`refs/heads/${BRANCH}`;}
async function inspect(client){
 return client.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout='8s'");
  await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
  const [row]=await tx.$queryRawUnsafe(`SELECT current_setting('transaction_read_only') AS "readOnly",
   (SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS "publicTableCount",
   has_schema_privilege(current_user,'public','CREATE') AS "canCreateInPublic"`);
  if(row?.readOnly!=='on'||!Number.isInteger(row.publicTableCount))throw Error('READONLY_VALIDATION_FAILED');
  return {ok:true,code:'NEON_TARGET_READONLY_OK',readOnly:true,publicTableCount:row.publicTableCount,canCreateInPublic:row.canCreateInPublic===true};
 },{maxWait:10000,timeout:12000});
}
async function run(env,makeClient){
 if(!operatorAllowed(env))return {ok:false,code:'EXACT_ACTIONS_BRANCH_REQUIRED'};
 const config=configuration(env);
 if(config.issues.length)return {ok:false,code:'NEON_TARGET_CONFIGURATION_BLOCKED',issues:config.issues};
 const targets={};
 for(const [label] of TARGETS){
  let client;
  try{client=makeClient({datasourceUrl:config.urls[label],log:[]});targets[label]=await inspect(client);}
  catch{targets[label]={ok:false,code:'NEON_TARGET_READONLY_FAILED'};}
  finally{if(client)await client.$disconnect().catch(()=>{});}
 }
 return {ok:Object.values(targets).every(t=>t.ok),code:'NEON_TARGETS_INSPECTION_COMPLETE',targets,sourceConnected:false,dataCopied:false,productionRoutingChanged:false};
}
module.exports={configuration,operatorAllowed,inspect,run};
if(require.main===module)run(process.env,options=>new(require('@prisma/client').PrismaClient)(options)).then(report=>{
 console.log(JSON.stringify(report));
 const fs=require('node:fs');
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Neon targets: read-only inspection\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
 if(!report.ok)process.exitCode=1;
}).catch(()=>{console.error('NEON_TARGET_INSPECTION_FAILED_NO_RAW_ERRORS');process.exitCode=1;});
