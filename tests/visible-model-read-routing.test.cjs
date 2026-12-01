const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const {Prisma}=require('@prisma/client');
const own='AI_PENDING:'+'a'.repeat(64),other='AI_PENDING:'+'b'.repeat(64);
const scope={categories:['Class 6'],subject:'বাংলা',topics:['অধ্যায় ১']};
const payload=id=>({id,text:'প্রশ্ন '+id,topic:scope.topics[0],options:{A:'ক'},correct:'A',explanation:'ব্যাখ্যা'});
function harness({mode='read',approved=[payload('approved')],privateRows=[{...payload('own'),source:own,approved:false},{...payload('other'),source:other,approved:false}],outage=false,privateFailure=false}={}){
 const queries=[];let headerCalls=0,targetCalls=0;
 const rev='c'.repeat(64);
 const source={$queryRaw:async()=>{headerCalls++;return approved.map(row=>({id:row.id,revision:rev}));},question:{findMany:async q=>{
  queries.push(q);
  if(q.where.approved===false){
   if(privateFailure)throw Error('private unavailable');
   assert.equal(q.where.source,own);assert.equal(q.where.subject,scope.subject);assert.deepEqual([...q.where.topic.in],scope.topics);
   return privateRows.filter(r=>!r.approved&&r.source===q.where.source).slice(0,q.take).map(({source,approved,...p})=>p);
  }
  if(q.where.approved===true)return approved;
  assert.equal(q.where.OR[1].source,own);
  return [...approved,...privateRows.filter(r=>r.source===own).map(({source,approved,...p})=>p)].slice(0,q.take);
 }}};
 const target={$transaction:async fn=>{targetCalls++;if(outage)throw Error('target unavailable');return fn({$executeRaw:async()=>{},$queryRaw:async()=>approved.map(row=>({id:row.id,revision:rev,computedRevision:rev,payload:row,sourceCapturedAt:new Date()}))});}};
 const code=ts.transpileModule(fs.readFileSync('lib/question-read-model.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 vm.runInNewContext(code,{exports,Date,globalThis:{},process:{env:{VERCEL_ENV:'production',NEON_READ_MODELS_PRODUCTION_APPROVED:'1',NEON_QUESTION_READ_MODE:mode,NEON_QUESTION_DATABASE_URL:'postgresql://u:p@ep-target.neon.tech/db'}},require:name=>{
  if(name==='server-only')return {};if(name==='@/lib/db')return {db:source};if(name==='@prisma/client')return {Prisma,PrismaClient:function(){return target;}};
  if(name.startsWith('./'))return require('../lib/'+name.slice(2));throw Error('Unexpected import');
 }});
 return {read:()=>exports.loadVisibleModelRows(scope,own),invalid:()=>exports.loadVisibleModelRows(scope,'AI_PENDING:untrusted'),queries,counts:()=>({headerCalls,targetCalls})};
}
test('ordinary visible stock routes approved payloads to target and private drafts only to canonical owner',async()=>{
 const h=harness();const rows=await h.read();assert.deepEqual(Array.from(rows,r=>r.id),['approved','own']);
 assert.equal(h.queries.length,1);assert.equal(h.queries[0].where.approved,false);assert.equal(h.queries[0].take,10000);
 assert.deepEqual(h.counts(),{headerCalls:1,targetCalls:1});
 await h.read();assert.deepEqual(h.counts(),{headerCalls:2,targetCalls:1},'warm payload cache must still validate canonical revision each call');
 assert.equal(h.queries.length,2,'private rows must never be cached');
});
test('off and shadow modes preserve single bounded canonical query without enabling target',async()=>{
 for(const mode of ['off','shadow']){
  const h=harness({mode});assert.equal((await h.read()).length,2);assert.deepEqual(h.counts(),{headerCalls:0,targetCalls:0});
  assert.equal(h.queries.length,1);assert.equal(h.queries[0].take,10001);assert.equal(h.queries[0].where.OR[0].approved,true);
 }
});
test('target outage falls back to approved canonical data without losing owner drafts',async()=>{
 const h=harness({outage:true});assert.deepEqual(Array.from(await h.read(),r=>r.id),['approved','own']);
 assert.equal(h.queries.length,2);assert.equal(h.queries[0].where.approved,true);assert.equal(h.queries[1].where.approved,false);
});
test('combined stock retains sentinel and concurrent approval transitions re-read canonical once',async()=>{
 const many=Array.from({length:10001},(_,i)=>payload('a'+i));const h=harness({mode:'off',approved:many});assert.equal((await h.read()).length,10001);
 const duplicate=harness({privateRows:[{...payload('approved'),source:own,approved:false}]});
 assert.equal((await duplicate.read()).length,2);assert.ok(duplicate.queries.at(-1).where.OR,'duplicate snapshot must trigger fresh canonical visible query');
 const bounded=harness({approved:Array.from({length:10000},(_,i)=>payload('a'+i))});assert.equal((await bounded.read()).length,10001);assert.equal(bounded.queries[0].take,1);
});
test('malformed private authority and private DB failures fail closed',async()=>{
 const h=harness();await assert.rejects(h.invalid(),/INVALID_PRIVATE_SOURCE/);assert.equal(h.queries.length,0);
 await assert.rejects(harness({privateFailure:true}).read(),/private unavailable/);
});
test('authenticated preparation and preflight both use the routed reader after fresh auth',()=>{
 const s=fs.readFileSync('app/actions/auto-model.ts','utf8');
 assert.equal((s.match(/loadVisibleModelRows\(/g)||[]).length,2);
 assert.match(s,/pendingSource\(user.id\)/);assert.match(s,/if \(!user\?\.id \|\| user.role === "STUDENT"\)/);
});
