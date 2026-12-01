const {test}=require('node:test'),assert=require('node:assert/strict');
const {recordReadRoute,observedCanonical}=require('../lib/read-route-telemetry.cjs');
test('production counters are allowlisted, bounded and contain no user/scopes/payloads',()=>{
 const logs=[];const env={VERCEL_ENV:'production',DATABASE_URL:'private-url',user:'secret-user'};
 for(const model of ['approved_questions','visible_questions','public_posts','public_page']){
  for(const route of ['target','cache','empty','canonical_off','canonical_shadow','canonical_fallback','canonical_private','canonical_conflict']){
   recordReadRoute(model,route,env,s=>logs.push(s));
  }
 }
 assert.equal(logs.length,32);
 for(const raw of logs){const event=JSON.parse(raw);assert.deepEqual(Object.keys(event),['event','version','model','route','count']);assert.equal(event.count,1);assert.ok(raw.length<160);assert.doesNotMatch(raw,/secret|private-url/);}
});
test('preview/development/off/invalid events do not log; logger failure is harmless',()=>{
 const logs=[];const emit=s=>logs.push(s);
 for(const env of [{},{VERCEL_ENV:'preview'},{VERCEL_ENV:'development'},{VERCEL_ENV:'production',NEON_READ_TELEMETRY:'off'}])recordReadRoute('public_posts','target',env,emit);
 recordReadRoute('secret-user','target',{VERCEL_ENV:'production'},emit);
 recordReadRoute('public_posts','secret-error',{VERCEL_ENV:'production'},emit);
 assert.equal(logs.length,0);
 assert.doesNotThrow(()=>recordReadRoute('public_posts','target',{VERCEL_ENV:'production'},()=>{throw Error('logging unavailable');}));
});
test('observed canonical preserves identity and errors; emits only successful outcomes',async()=>{
 const prior=console.info,logs=[];console.info=s=>logs.push(s);
 try{
  const rows=[{secret:'private'}];assert.equal(await observedCanonical(async()=>rows,'public_posts','canonical_fallback',{VERCEL_ENV:'production'}),rows);
  const failure=Error('secret failure');await assert.rejects(observedCanonical(async()=>{throw failure;},'public_posts','canonical_fallback',{VERCEL_ENV:'production'}),error=>error===failure);
  assert.equal(logs.length,1);assert.doesNotMatch(logs[0],/secret|failure|private/);
 }finally{console.info=prior;}
});
