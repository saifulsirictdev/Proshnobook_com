const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {delta,snapshot,measure}=require('../scripts/neon-read-measure.cjs');
const counters={reset:'same',commits:'1',rollbacks:'0',returned:'10',fetched:'20',inserted:'2',updated:'3',deleted:'0',blocksRead:'0',blocksHit:'5'};
test('counter deltas reject reset, negative and unsafe values, do not infer traffic percentage',()=>{
 const d=delta(counters,{...counters,commits:'4',returned:'40'});
 assert.equal(d.valid,true);assert.equal(d.counters.commits,3);assert.equal(d.counters.returned,30);
 assert.equal(delta(counters,{...counters,reset:'new'}).valid,false);
 assert.equal(delta(counters,{...counters,fetched:'1'}).valid,false);
 assert.equal(delta(counters,{...counters,fetched:'9007199254740992'}).valid,false);
 assert.doesNotMatch(JSON.stringify(d),/percentage|share|saving|compute|CU/);
});
test('metadata snapshots use readonly bounded transactions, no application payloads or writes',async()=>{
 const queries=[];const client={$transaction:async(fn,opts)=>{
  assert.equal(opts.timeout,12000);
  return fn({$executeRawUnsafe:async sql=>queries.push(sql),$queryRawUnsafe:async sql=>{
   queries.push(sql);
   return sql.includes('pg_stat_database')?[{readOnly:'on',...counters}]:[{name:'Question',estimatedRows:'100'}];
  }});
 }};
 const result=await snapshot(client);
 assert.equal(queries[0],'SET TRANSACTION READ ONLY');assert.equal(result.tables[0].name,'Question');
 assert.match(queries.join('\n'),/statement_timeout/);
 assert.doesNotMatch(queries.join('\n'),/\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE)\b|pg_stat_reset|SELECT\s+\*/i);
 await assert.rejects(snapshot({$transaction:fn=>fn({$executeRawUnsafe:async()=>{},$queryRawUnsafe:async()=>[{readOnly:'off'}]})}),/READ_ONLY_REQUIRED/);
});
test('measurement is exact branch/repo gated before clients and has a bounded observation window',async()=>{
 await assert.rejects(measure({}),/EXACT_ACTIONS_BRANCH_REQUIRED/);
 const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'saifulsirictdev/Proshnobook_com',GITHUB_REF:'refs/heads/arena/25610643-proshnobook-com',DATABASE_URL:'postgresql://u:p@ep-source.neon.tech/db',NEON_QUESTION_DATABASE_URL:'postgresql://u:p@ep-question.neon.tech/db',NEON_CONTENT_DATABASE_URL:'postgresql://u:p@ep-content.neon.tech/db'};
 for(const seconds of ['0','999','NaN','60.5'])await assert.rejects(measure({...env,NEON_MEASURE_SECONDS:seconds}),/BOUNDED_WINDOW_REQUIRED/);
 await assert.rejects(measure({...env,NEON_QUESTION_DATABASE_URL:env.DATABASE_URL}),/SEPARATE_CONFIGURATION_REQUIRED/);
});
test('measure workflow excludes copy/setup/refresh and only logs aggregate proof',()=>{
 const workflow=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 assert.match(workflow,/options: \[setup, copy, refresh, verify, validate, measure\]/);
 const step=workflow.split('      - name: Measure three database counters')[1].split('      - name: Explicit protected Neon target operation')[0];
 assert.match(step,/neon_rollout_action == 'measure'/);assert.match(step,/node scripts\/neon-read-measure.cjs/);
 assert.doesNotMatch(step,/NEON_ROLLOUT_APPROVED|site-data-backup.cjs|prisma (db|migrate)|--apply/);
 const protectedStep=workflow.split('      - name: Explicit protected Neon target operation')[1].split('      - name: Validate actual')[0];
 assert.match(protectedStep,/neon_rollout_action != 'measure'/);
 const source=fs.readFileSync('scripts/neon-read-measure.cjs','utf8');
 assert.doesNotMatch(source,/roundtrip\(|pg_stat_reset\(|console\.(log|error)\(\s*(env|error|url)\b/i);
 assert.match(source,/probe\(clients.canonical,clients.question,clients.content,env\)/);
 assert.match(source,/not-production-browser/);assert.match(source,/not HTTP requests/);
});
