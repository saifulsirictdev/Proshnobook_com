#!/usr/bin/env node
// Manual operator measurement only. SELECTs and READ ONLY transactions; no fixtures,
// resets, DDL, refresh, auth/session creation, application writes or provider changes.
const fs = require('node:fs');
const { configuration, operatorAllowed } = require('./neon-targets-inspect.cjs');
const { load } = require('./neon-runtime-validate.cjs');
const COUNTERS = ['commits','rollbacks','returned','fetched','inserted','updated','deleted','blocksRead','blocksHit'];
function delta(before, after) {
  if (before.reset !== after.reset) return { valid:false, reason:'STATS_RESET_CHANGED' };
  const result = {};
  for (const key of COUNTERS) {
    const value = Number(after[key]) - Number(before[key]);
    if (!Number.isSafeInteger(Number(before[key])) || !Number.isSafeInteger(Number(after[key])) || value < 0)
      return { valid:false, reason:'COUNTER_RESET_OR_UNSAFE_VALUE' };
    result[key] = value;
  }
  return { valid:true, counters:result };
}
async function readonly(client, callback) {
  return client.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout='8s'");
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
    return callback(tx);
  }, {maxWait:10000, timeout:12000});
}
async function snapshot(client) {
  return readonly(client, async tx => {
    const [database] = await tx.$queryRawUnsafe(`SELECT
      current_setting('transaction_read_only') AS "readOnly",
      pg_database_size(current_database())::text AS bytes,
      stats_reset::text AS reset,
      xact_commit::text AS commits,xact_rollback::text AS rollbacks,
      tup_returned::text AS returned,tup_fetched::text AS fetched,
      tup_inserted::text AS inserted,tup_updated::text AS updated,tup_deleted::text AS deleted,
      blks_read::text AS "blocksRead",blks_hit::text AS "blocksHit"
      FROM pg_stat_database WHERE datname=current_database()`);
    if(database?.readOnly!=='on') throw Error('READ_ONLY_REQUIRED');
    const tables = await tx.$queryRawUnsafe(`SELECT relname AS name,
      n_live_tup::text AS "estimatedRows",seq_scan::text AS "sequentialScans",
      idx_scan::text AS "indexScans",seq_tup_read::text AS "sequentialTuplesRead",
      idx_tup_fetch::text AS "indexTuplesFetched"
      FROM pg_stat_user_tables WHERE schemaname='public' ORDER BY relname`);
    return {at:new Date().toISOString(),database,tables};
  });
}
async function probe(source, question, content, env) {
  // This is an isolated real-adapter probe, not a production browser or traffic share.
  const scopes=await readonly(source,tx=>tx.$queryRawUnsafe(`SELECT category,subject,topic,count(*)::int AS n
    FROM public."Question" WHERE approved=true GROUP BY category,subject,topic
    HAVING count(*) BETWEEN 1 AND 1000 ORDER BY count(*) DESC LIMIT 1`));
  let canonicalHeaderReads=0,questionTargetReads=0,canonicalPayloadFallbacks=0,contentTargetReads=0,contentFallbacks=0;
  const observedSource={
    $queryRaw:(...args)=>{canonicalHeaderReads++;return source.$queryRaw(...args);},
    $transaction:source.$transaction.bind(source),
    question:{findMany:args=>{canonicalPayloadFallbacks++;return source.question.findMany(args);}},
    post:{findMany:args=>{contentFallbacks++;return source.post.findMany(args);}},
    page:{findUnique:args=>{contentFallbacks++;return source.page.findUnique(args);}},
  };
  const observedQuestion={$transaction:(...args)=>{questionTargetReads++;return question.$transaction(...args);}};
  const observedContent={$transaction:(...args)=>{contentTargetReads++;return content.$transaction(...args);}};
  const diagnosticEnv={...env,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/25610643-proshnobook-com',NEON_QUESTION_READ_MODE:'read',NEON_CONTENT_READ_MODE:'read'};
  const reader=load('lib/question-read-model.ts',observedSource,observedQuestion,diagnosticEnv).loadApprovedModelRows;
  let rows=0,coldMs=null,warmMs=null;
  if(scopes.length){
    const scope=scopes[0],input={categories:[scope.category],subject:scope.subject,topics:[scope.topic]};
    let at=Date.now();const cold=await reader(input);coldMs=Date.now()-at;
    at=Date.now();const warm=await reader(input);warmMs=Date.now()-at;rows=cold.length;
    if(JSON.stringify(cold)!==JSON.stringify(warm))throw Error('REPEATED_READ_MISMATCH');
  }
  const publicReader=load('lib/public-content-read-model.ts',observedSource,observedContent,diagnosticEnv);
  const posts=await publicReader.loadPublicPosts({take:30});
  if(posts.some(p=>p.published!==true))throw Error('PUBLIC_ONLY_REQUIRED');
  const freshness=await readonly(question,async tx=>{
    const [row]=await tx.$queryRawUnsafe(`SELECT s."rowCount",EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP-s."sourceCapturedAt"))::float8 AS "ageSeconds",
      s."sourceCapturedAt">CURRENT_TIMESTAMP-INTERVAL '24 hours' AS "within24Hours"
      FROM public."QuestionReadHead" h JOIN public."QuestionReadSnapshot" s ON s.id=h."snapshotId" WHERE h.key='approved-v1'`);
    return row||null;
  });
  const contentFreshness=await readonly(content,async tx=>{
    const [row]=await tx.$queryRawUnsafe(`SELECT EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP-"capturedAt"))::float8 AS "ageSeconds",
      "capturedAt">CURRENT_TIMESTAMP-INTERVAL '24 hours' AS "within24Hours"
      FROM public."ContentReadState" WHERE key='public-v1'`);
    return row||null;
  });
  const queryPlans=await require('./neon-read-query-plan.cjs').approvedQueryPlans(source,scopes[0]);
  return {scope:'isolated-real-adapter-live-database-not-production-browser',question:{sampleAvailable:scopes.length>0,rows,coldMs,warmMs,canonicalHeaderReads,questionTargetReads,canonicalPayloadFallbacks,freshness,queryPlans},content:{publishedRowsReturned:posts.length,contentTargetReads,contentFallbacks,freshness:contentFreshness},applicationPayloadsLogged:false};
}
async function measure(env=process.env) {
  if(!operatorAllowed(env))throw Error('EXACT_ACTIONS_BRANCH_REQUIRED');
  const config=configuration(env);if(config.issues.length)throw Error('SEPARATE_CONFIGURATION_REQUIRED');
  const duration=Number(env.NEON_MEASURE_SECONDS||120);
  if(!Number.isInteger(duration)||duration<60||duration>180)throw Error('BOUNDED_WINDOW_REQUIRED');
  const {PrismaClient}=require('@prisma/client');
  function client(raw){const u=new URL(raw);u.hostname=u.hostname.replace(/-pooler(?=\.)/,'');u.searchParams.set('connection_limit','1');u.searchParams.set('connect_timeout','15');u.searchParams.set('sslmode','require');return new PrismaClient({datasourceUrl:u.toString(),log:[]});}
  const clients={canonical:client(env.DATABASE_URL),question:client(config.urls.question),content:client(config.urls.content)};
  try{
    const before={},after={},activity={};
    for(const [name,c]of Object.entries(clients))before[name]=await snapshot(c);
    // No synthetic web/app/adapter traffic is generated during the observation window.
    await new Promise(resolve=>setTimeout(resolve,duration*1000));
    for(const [name,c]of Object.entries(clients)){
      after[name]=await snapshot(c);
      activity[name]={elapsedSeconds:(Date.parse(after[name].at)-Date.parse(before[name].at))/1000,databaseBytes:Number(after[name].database.bytes),...delta(before[name].database,after[name].database),tables:after[name].tables.map(t=>{
        const b=before[name].tables.find(v=>v.name===t.name);
        const counters={};for(const k of ['sequentialScans','indexScans','sequentialTuplesRead','indexTuplesFetched'])counters[k]=b&&Number(t[k])>=Number(b[k])?Number(t[k])-Number(b[k]):null;
        return {name:t.name,estimatedRows:Number(t.estimatedRows),delta:counters};
      })};
    }
    const adapter=await probe(clients.canonical,clients.question,clients.content,env);
    return {ok:true,code:'NEON_READ_MEASUREMENT',windowStarted:before.canonical.at,windowEnded:after.content.at,activity,adapter,
      limitations:['Database counters are not HTTP requests, SQL-query counts, traffic attribution or CU-hours.','Observer metadata queries/connections add overhead; no percentage share is inferred.','Adapter probe ran AFTER the passive window and forced diagnostic read mode; it does not certify production flags, browser authorization or all scopes.','Zero observed activity does not prove routing is disabled; caches, empty content and no traffic can produce zero.','Neon billing API/dashboard access is required for monthly CU-hours and measured billing savings.'],
      applicationWrites:false,statsReset:false,productionRoutingChanged:false};
  }finally{await Promise.all(Object.values(clients).map(c=>c.$disconnect().catch(()=>{})));}
}
module.exports={delta,readonly,snapshot,probe,measure};
if(require.main===module)measure().then(report=>{
  // GitHub truncates each notice message at 4096 bytes. Keep independent receipts
  // small; complete table metadata stays in the step summary (never payloads).
  const {activity,adapter,...overview}=report;
  console.log('::notice title=Neon read measurement::'+JSON.stringify(overview));
  for(const [name,value]of Object.entries(activity)){
    const {tables,...database}=value;
    console.log(`::notice title=Neon activity ${name}::`+JSON.stringify(database));
    console.log(`::notice title=Neon tables ${name}::`+JSON.stringify(tables));
  }
  const {queryPlans,...question}=adapter.question;
  console.log('::notice title=Neon adapter measurement::'+JSON.stringify({...adapter,question}));
  console.log('::notice title=Neon approved query plans::'+JSON.stringify(queryPlans));
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Read-only measurement\n```json\n'+JSON.stringify(report,null,2)+'\n```\n');
}).catch(()=>{console.log('::error title=Neon read measurement::NEON_MEASUREMENT_FAILED_NO_RAW_ERRORS');process.exitCode=1;});
