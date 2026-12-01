// Bounded diagnostic only; EXPLAIN ANALYZE really executes read-only SELECTs.
// Do not export raw plans: filter/order expressions contain scope values.
const {REVISION_SQL}=require('../lib/question-read-model-core.cjs');
const NODES=new Set(['Limit','Sort','Incremental Sort','Seq Scan','Index Scan','Index Only Scan','Bitmap Heap Scan','Bitmap Index Scan','BitmapAnd','BitmapOr','Gather','Gather Merge','Result']);
const METRICS=['Plan Rows','Actual Rows','Actual Loops','Actual Total Time','Rows Removed by Filter','Shared Hit Blocks','Shared Read Blocks','Sort Space Used'];
function summarize(plan){
 const nodes=[];
 function walk(node){if(!node||nodes.length>=6)return;const out={nodeType:NODES.has(node['Node Type'])?node['Node Type']:'Other'};
  for(const key of METRICS)if(Number.isFinite(node[key])&&node[key]>=0)out[key]=node[key];
  nodes.push(out);for(const child of node.Plans||[])walk(child);
 }
 walk(plan?.Plan);
 return {planningMs:Number.isFinite(plan?.['Planning Time'])?plan['Planning Time']:null,nodeLimit:6,executionMs:Number.isFinite(plan?.['Execution Time'])?plan['Execution Time']:null,nodes};
}
async function approvedQueryPlans(source,scope){
 if(!scope)return {sampleAvailable:false,scopeValuesLogged:false};
 const reports={};
 for(const withTopic of [true,false]){
  reports[withTopic?'singleTopic':'subjectScope']=await source.$transaction(async tx=>{
   await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
   await tx.$executeRawUnsafe("SET LOCAL statement_timeout='10s'");
   const sql=`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT q.id,${REVISION_SQL} AS revision FROM public."Question" q WHERE q.approved=true AND q.category=$1 AND q.subject=$2 ${withTopic?'AND q.topic=$3':''} ORDER BY q.id ASC LIMIT 10001`;
   const params=withTopic?[scope.category,scope.subject,scope.topic]:[scope.category,scope.subject];
   const rows=await tx.$queryRawUnsafe(sql,...params);
   const raw=rows[0]?.['QUERY PLAN'];const plans=typeof raw==='string'?JSON.parse(raw):raw;
   if(!plans?.[0]?.Plan)throw Error('QUERY_PLAN_REQUIRED');return summarize(plans[0]);
  },{maxWait:10000,timeout:15000});
 }
 return {sampleAvailable:true,scopeValuesLogged:false,readOnly:true,applicationRowsReturned:false,diagnosticQueriesExecuted:2,representativeProductionWorkload:false,...reports};
}
module.exports={summarize,approvedQueryPlans};
