#!/usr/bin/env node
// Manual gated live diagnostic. Only target synthetic rows are written, then rolled back.
const fs=require('node:fs'),vm=require('node:vm'),{randomUUID}=require('node:crypto'),{isDeepStrictEqual}=require('node:util');
const {configuration,operatorAllowed}=require('./neon-targets-inspect.cjs');
const {neonTargetURL,neonReadMode}=require('../lib/neon-database-url.cjs');
function load(file,source,target,env){
 const ts=require('typescript');const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const {Prisma}=require('@prisma/client'),exports={};
 vm.runInNewContext(code,{exports,Date,Map,Number,globalThis:{},process:{env},require:name=>{
  if(name==='server-only')return {};
  if(name==='./read-route-telemetry.cjs')return require('../lib/read-route-telemetry.cjs');if(name==='@/lib/db')return {db:source};
  if(name==='@prisma/client')return {Prisma,PrismaClient:function(){return target;}};
  if(name==='./verified-question-cache.cjs')return require('../lib/verified-question-cache.cjs');
  if(name==='./question-read-model-core.cjs')return require('../lib/question-read-model-core.cjs');
  if(name==='./neon-database-url.cjs')return {neonTargetURL,neonReadMode};throw Error('UNEXPECTED_RUNTIME_IMPORT');
 }});return exports;
}
async function roundtrip(content){return content.$transaction(async tx=>{
 await tx.$executeRawUnsafe("SET LOCAL statement_timeout='10s'");
 await tx.$executeRawUnsafe('SAVEPOINT fixture');
 const id='neon-fixture-'+randomUUID();
 await tx.$executeRawUnsafe('INSERT INTO public."Category" (id,name,slug) VALUES ($1,$2,$1)',id,'বাংলা বিভাগ');
 await tx.$executeRawUnsafe('INSERT INTO public."Post" (id,title,body,tags,published,"categoryId") VALUES ($1,$2,$3,$4::text[],false,$1)',id,'পরীক্ষা','বাংলা x² + ৪',['বাংলা','পরীক্ষা']);
 await tx.$executeRawUnsafe('INSERT INTO public."Page" (id,slug,title,body,"updatedAt") VALUES ($1,$1,$2,$3,CURRENT_TIMESTAMP)',id,'পৃষ্ঠা','ইউনিকোড');
 await tx.$executeRawUnsafe('INSERT INTO public."Notice" (id,text,active) VALUES ($1,$2,false)',id,'পরীক্ষামূলক ঘোষণা');
 await tx.$executeRawUnsafe('INSERT INTO public."Testimonial" (id,name,quote) VALUES ($1,$2,$3)',id,'শিক্ষক','ভালো');
 const [row]=await tx.$queryRawUnsafe('SELECT body,tags FROM public."Post" WHERE id=$1',id);
 if(row.body!=='বাংলা x² + ৪'||!isDeepStrictEqual(row.tags,['বাংলা','পরীক্ষা']))throw Error('ROUNDTRIP_FAILED');
 await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT fixture');
 for(const table of ['Category','Post','Page','Notice','Testimonial']){
  const [check]=await tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM public."${table}" WHERE id=$1`,id);
  if(check.n!==0)throw Error('FIXTURE_ROLLBACK_FAILED');
 }
 return {unicode:true,arrays:true,foreignKeys:true,fixtureRowsRetained:0};
 },{maxWait:10000,timeout:30000});}
async function stats(client){return client.$transaction(async tx=>{
 await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
 const [row]=await tx.$queryRawUnsafe('SELECT pg_database_size(current_database())::text AS bytes');
 const bytes=Number(row.bytes);if(!Number.isSafeInteger(bytes)||bytes>=400*1024*1024)throw Error('TARGET_CAPACITY_GATE_FAILED');
 return {databaseBytes:bytes,belowConservative400MiBGate:true};
 });}
async function main(){
 const env=process.env;
 if(!operatorAllowed(env)||env.NEON_ROLLOUT_APPROVED!=='1'||env.VERIFIED_BACKUP_DRIVE_FILE_ID!=='18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi')throw Error('EXPLICIT_RUNTIME_BACKUP_GATE_REQUIRED');
 const config=configuration(env);if(config.issues.length)throw Error('CONFIGURATION_REQUIRED');
 const {PrismaClient}=require('@prisma/client');
 const u=new URL(env.DATABASE_URL);u.hostname=require('./site-data-backup.cjs').databaseEnv(env.DATABASE_URL).PGHOST;
 u.searchParams.set('connect_timeout','30');u.searchParams.set('connection_limit','2');
 const source=new PrismaClient({datasourceUrl:u.toString(),log:[]}),question=new PrismaClient({datasourceUrl:config.urls.question,log:[]}),content=new PrismaClient({datasourceUrl:config.urls.content,log:[]});
 try{
  const scopes=await source.$transaction(async tx=>{
   await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
   return tx.$queryRawUnsafe('SELECT category,subject,topic,count(*)::int AS n FROM public."Question" WHERE approved=true GROUP BY category,subject,topic HAVING count(*) BETWEEN 1 AND 3000 ORDER BY count(*) DESC LIMIT 3');
  });
  if(!scopes.length)throw Error('LIVE_APPROVED_SCOPE_REQUIRED');
  const preview={...env,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/25610643-proshnobook-com',NEON_QUESTION_READ_MODE:'read',NEON_CONTENT_READ_MODE:'read'};
  let fallbacks=0,sourceHeaderReads=0,targetReads=0;const observed={...source,$queryRaw:(...args)=>{sourceHeaderReads++;return source.$queryRaw(...args);},$transaction:source.$transaction.bind(source),question:{findMany:async args=>{fallbacks++;return source.question.findMany(args);}}};
  const observedTarget={...question,$transaction:(...args)=>{targetReads++;return question.$transaction(...args);}};
  const reader=load('lib/question-read-model.ts',observed,observedTarget,preview).loadApprovedModelRows;
  const samples=[];
  for(const scope of scopes){
   const started=Date.now();const rows=await reader({categories:[scope.category],subject:scope.subject,topics:[scope.topic]});const adapterMs=Date.now()-started;
   const directStarted=Date.now();const canonical=await source.question.findMany({where:{category:scope.category,subject:scope.subject,topic:scope.topic,approved:true},select:{id:true,text:true,topic:true,options:true,correct:true,explanation:true},orderBy:{id:'asc'},take:10001});
   const canonicalMs=Date.now()-directStarted;
   const warmMs=[];
   for(let repeat=0;repeat<3;repeat++){
    const start=Date.now();const warm=await reader({categories:[scope.category],subject:scope.subject,topics:[scope.topic]});
    warmMs.push(Date.now()-start);
    if(!isDeepStrictEqual(JSON.parse(JSON.stringify(warm)),JSON.parse(JSON.stringify(canonical))))throw Error('LIVE_RUNTIME_MISMATCH');
   }
   if(!isDeepStrictEqual(JSON.parse(JSON.stringify(rows)),JSON.parse(JSON.stringify(canonical))))throw Error('LIVE_RUNTIME_MISMATCH');
   samples.push({count:rows.length,coldAdapterMs:adapterMs,canonicalMs,warmMs,warmMedianMs:[...warmMs].sort((a,b)=>a-b)[1],canonicalPayloadBytes:Buffer.byteLength(JSON.stringify(canonical))});
  }
  if(fallbacks)throw Error('LIVE_READER_FELL_BACK');
  if(targetReads!==scopes.length||sourceHeaderReads!==scopes.length*4)throw Error('CACHE_REVALIDATION_COUNTS_FAILED');
  // Exercise the exact visible-stock helper now used by ordinary preparation and
  // preflight. A random nonexistent draft owner performs SELECT only; no user or
  // draft fixture is inserted. Approved payloads must come from the target.
  let privateCanonicalReads=0,visiblePayloadFallbacks=0,visibleTargetReads=0;
  const visibleSource={...source,$queryRaw:source.$queryRaw.bind(source),question:{findMany:args=>{
   if(args.where.approved===false)privateCanonicalReads++;else visiblePayloadFallbacks++;
   return source.question.findMany(args);
  }}};
  const visibleTarget={$transaction:(...args)=>{visibleTargetReads++;return question.$transaction(...args);}};
  const visibleReader=load('lib/question-read-model.ts',visibleSource,visibleTarget,preview).loadVisibleModelRows;
  const selected=scopes[0];
  const visibleRows=await visibleReader({categories:[selected.category],subject:selected.subject,topics:[selected.topic]},'AI_PENDING:'+require('node:crypto').randomBytes(32).toString('hex'));
  if(visibleRows.length!==selected.n||privateCanonicalReads!==1||visiblePayloadFallbacks!==0||visibleTargetReads!==1)throw Error('VISIBLE_STOCK_ROUTING_FAILED');
  const visibleStockRouting={rows:visibleRows.length,privateCanonicalReads,approvedPayloadFallbacks:visiblePayloadFallbacks,targetReads:visibleTargetReads,syntheticRowsWritten:0,productionBrowserRequest:false};
  const publicReader=load('lib/public-content-read-model.ts',source,content,preview);
  const publicPosts=await publicReader.loadPublicPosts({take:30});
  const publicPage=await publicReader.loadPublicPage('neon-readonly-missing-page');
  if(publicPosts.some(p=>p.published!==true)||publicPage!==null)throw Error('PUBLIC_CONTENT_RUNTIME_FAILED');
  return {ok:true,code:'NEON_LIVE_RUNTIME_VALIDATED',questionSamples:samples,canonicalFallbacks:0,sourceHeaderReads,targetReads,visibleStockRouting,latencyGatePassed:samples.every(s=>s.warmMedianMs<=s.canonicalMs*1.25),productionReleaseApproved:false,publicPostCount:publicPosts.length,missingPageReturnsNull:true,contentRoundtrip:await roundtrip(content),questionCapacity:await stats(question),contentCapacity:await stats(content),sourceReadOnly:true,productionRoutingChanged:false};
 }finally{await Promise.all([source.$disconnect(),question.$disconnect(),content.$disconnect()]);}
}
module.exports={load,roundtrip,stats};
if(require.main===module)main().then(report=>console.log('::notice title=Neon live runtime::'+JSON.stringify(report))).catch(error=>{
 const known=['LIVE_READER_FELL_BACK','LIVE_RUNTIME_MISMATCH','TARGET_CAPACITY_GATE_FAILED','FIXTURE_ROLLBACK_FAILED','EXPLICIT_RUNTIME_BACKUP_GATE_REQUIRED'];
 console.log('::error title=Neon live runtime::'+JSON.stringify({ok:false,code:known.includes(error?.message)?error.message:'NEON_LIVE_RUNTIME_FAILED_NO_RAW_ERRORS',...(/^P\d{4}$/.test(error?.code||error?.errorCode)?{driverCode:error.code||error.errorCode}:{})}));process.exitCode=1;
});
