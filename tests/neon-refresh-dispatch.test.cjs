const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {dispatch,incident}=require('../scripts/neon-refresh-dispatch.cjs');
function harness({conclusion='success',receipt=true,fresh=true,found=true,sha='sha',request='77-2',dispatchError=false,openIncident=false}={}){
 const calls=[],logs=[];let clock=0;
 const existing={number:9,title:'[monitor] Neon read-copy refresh incident',user:{login:'github-actions[bot]'},body:'<!-- proshnobook-neon-refresh:v1 -->'};
 const methods={issues:{listForRepo:async()=>openIncident?[existing]:[],create:async args=>calls.push(['create',args]),createComment:async args=>calls.push(['comment',args]),update:async args=>calls.push(['update',args])},
 repos:{getBranch:async()=>({data:{commit:{sha:'sha'}}})},actions:{
  createWorkflowDispatch:async args=>{calls.push(['dispatch',args]);if(dispatchError)throw Error('private api error');},
  listWorkflowRuns:async()=>({data:{workflow_runs:found?[{id:31,display_title:`Neon refresh ${request}`,head_sha:sha,status:'completed',conclusion}]:[]}}),
  getWorkflowRun:async()=>{throw Error('unexpected poll');},listJobsForWorkflowRun:async()=>[{id:32,name:'inspect-neon-targets',conclusion:'success'}]},
 checks:{listAnnotations:async()=>receipt?[{title:'Neon rollout',message:JSON.stringify({ok:true,code:'NEON_ROLLOUT_REFRESH_OK',sourceReadOnly:true,result:{freshness:{within24Hours:fresh}}})}]:[]}};
 const github={rest:methods,paginate:async(fn,args)=>fn(args)};
 const core={info:m=>logs.push(JSON.parse(m)),setFailed:m=>calls.push(['failed',m]),summary:{addHeading(){return this;},addCodeBlock(){return this;},write:async()=>{}}};
 return {github,core,calls,logs,context:{repo:{owner:'saifulsirictdev',repo:'Proshnobook_com'},runId:77,runAttempt:2},wait:async()=>{clock+=15000;},now:()=>clock,timeoutMs:30000};
}
test('dispatch verifies exact correlation, branch SHA, child success AND freshness receipt',async()=>{
 const h=harness();const r=await dispatch(h);assert.equal(r.ok,true);assert.equal(r.childRunId,31);
 const sent=h.calls.find(c=>c[0]==='dispatch')[1];assert.equal(sent.ref,'arena/25610643-proshnobook-com');assert.equal(sent.inputs.refresh_request_id,'77-2');assert.equal(sent.inputs.neon_rollout_action,'refresh');
 assert.equal(h.calls.filter(c=>['failed','create'].includes(c[0])).length,0);
});
test('failed/cancelled/missing receipt/stale/error/foreign SHA or correlation/timeout alert and fail',async()=>{
 for(const patch of [{conclusion:'failure'},{conclusion:'cancelled'},{receipt:false},{fresh:false},{dispatchError:true},{sha:'foreign'},{request:'other'},{found:false}]){
  const h=harness(patch),r=await dispatch(h);assert.equal(r.ok,false,JSON.stringify(patch));assert.ok(h.calls.some(c=>c[0]==='create'));assert.ok(h.calls.some(c=>c[0]==='failed'));assert.doesNotMatch(JSON.stringify(h.logs),/private api error/);
 }
});
test('incident deduplicates failure and closes only its bot-marked incident on recovery',async()=>{
 const h=harness({openIncident:true,fresh:false});await dispatch(h);assert.ok(!h.calls.some(c=>c[0]==='create'));
 const recovered=harness({openIncident:true});await dispatch(recovered);assert.ok(recovered.calls.some(c=>c[0]==='comment'));assert.ok(recovered.calls.some(c=>c[0]==='update'&&c[1].state==='closed'));
 let updates=0;const fake={rest:{issues:{listForRepo:async()=>[{number:1,title:'[monitor] Neon read-copy refresh incident',body:'<!-- proshnobook-neon-refresh:v1 -->',user:{login:'human'}}],update:async()=>{updates++;}}},paginate:async fn=>fn()};
 await incident(fake,{},true,'https://github.com/example','ok');assert.equal(updates,0);
});
test('repository guard fails before dispatch; workflow has explicit least-scope permissions and timeout',async()=>{
 const h=harness();h.context.repo.owner='foreign';await assert.rejects(dispatch(h),/REPOSITORY_REQUIRED/);assert.equal(h.calls.length,0);
 const workflow=fs.readFileSync('.github/workflows/neon-read-refresh.yml','utf8'),child=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
 for(const text of ['actions: write','checks: read','issues: write','timeout-minutes: 30','cancel-in-progress: false','persist-credentials: false'])assert.ok(workflow.includes(text));
 assert.match(child,/run-name:.*refresh_request_id/);assert.match(workflow,/17 2,14 \* \* \*/);assert.doesNotMatch(workflow,/DATABASE_URL|secrets\./);
});
