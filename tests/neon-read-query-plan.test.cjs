const {test}=require('node:test'),assert=require('node:assert/strict');
const {summarize,approvedQueryPlans}=require('../scripts/neon-read-query-plan.cjs');
test('plan summaries strip values, filters, outputs, relation names, SQL and other arbitrary text',()=>{
 const result=summarize({'Planning Time':1,'Execution Time':2,Plan:{'Node Type':'Limit','Actual Rows':1,Output:['private-text'],Filter:'private-user',Plans:[{'Node Type':'Index Scan','Index Cond':'private-scope','Actual Total Time':2,'Relation Name':'private-name'}]}});
 assert.equal(result.nodes.length,2);assert.equal(result.executionMs,2);assert.doesNotMatch(JSON.stringify(result),/private-/);
 assert.equal(summarize({Plan:{'Node Type':'private-text'}}).nodes[0].nodeType,'Other');
});
test('both bounded parameterized EXPLAINs are read-only; no scope text in SQL or report',async()=>{
 const calls=[];const source={$transaction:async(fn,opts)=>{assert.equal(opts.timeout,15000);return fn({$executeRawUnsafe:async sql=>calls.push(sql),$queryRawUnsafe:async(sql,...params)=>{calls.push(sql);assert.match(sql,/EXPLAIN \(ANALYZE, BUFFERS, FORMAT JSON\)/);assert.doesNotMatch(sql,/private-/);assert.equal(params[0],'private-class');return [{'QUERY PLAN':[{'Execution Time':2,Plan:{'Node Type':'Seq Scan','Actual Rows':5,Filter:'private-class'}}]}];}});}};
 const report=await approvedQueryPlans(source,{category:'private-class',subject:'private-subject',topic:'private-topic'});assert.equal(report.diagnosticQueriesExecuted,2);assert.equal(report.subjectScope.executionMs,2);assert.doesNotMatch(JSON.stringify(report),/private-/);assert.equal(calls.filter(s=>s==='SET TRANSACTION READ ONLY').length,2);
 assert.deepEqual(await approvedQueryPlans(source,null),{sampleAvailable:false,scopeValuesLogged:false});
});
