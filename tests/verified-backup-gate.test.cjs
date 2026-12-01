const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifyBackup}=require('../scripts/verified-backup-gate.cjs');
function fixture(patch={}){
 const run={path:'.github/workflows/site-data-backup.yml',head_branch:'arena/25610643-proshnobook-com',event:'workflow_dispatch',status:'completed',conclusion:'success',head_sha:'sha',updated_at:new Date(100000).toISOString(),...patch.run};
 const proof={code:'SITE_BACKUP_RESTORE_VERIFIED',commit:'sha',encryptedBytes:500,encryptedSha256:'a'.repeat(64),sourceReadOnly:true,recovery:{isolatedRestorePassed:true,destination:'disposable-network-none-docker'},...patch.proof};
 const github={rest:{actions:{getWorkflowRun:async()=>({data:run}),listJobsForWorkflowRun:async()=>patch.jobs||[{name:'backup',id:1,conclusion:'success'}],listWorkflowRunArtifacts:async()=>patch.artifacts||[{id:2,name:'encrypted-site-data-backup-123',expired:false,size_in_bytes:500}]},checks:{listAnnotations:async()=>[{title:'Site data backup',message:JSON.stringify(proof)}]}},paginate:async fn=>fn()};
 return {github,repo:{owner:'saifulsirictdev',repo:'Proshnobook_com'},runId:'123',now:200000};
}
test('accept only fresh successful real backup with isolated restore receipt and available encrypted artifact',async()=>{
 const result=await verifyBackup(fixture());assert.equal(result.ok,true);assert.equal(result.artifactId,2);
 for(const patch of [{run:{conclusion:'failure'}},{run:{path:'.github/workflows/other.yml'}},{run:{head_branch:'main'}},{run:{updated_at:new Date(-86400001).toISOString()}},{jobs:[{name:'audit',id:1,conclusion:'success'}]},{proof:{commit:'foreign'}},{proof:{recovery:{isolatedRestorePassed:false}}},{proof:{encryptedSha256:''}},{artifacts:[{name:'encrypted-site-data-backup-123',expired:true,size_in_bytes:500}]}])await assert.rejects(verifyBackup(fixture(patch)));
});
test('reject unknown repository and malformed backup references before any API use',async()=>{
 await assert.rejects(verifyBackup({...fixture(),runId:'123;echo'}),/BACKUP_REFERENCE_REQUIRED/);
 await assert.rejects(verifyBackup({...fixture(),repo:{owner:'foreign',repo:'Proshnobook_com'}}),/BACKUP_REFERENCE_REQUIRED/);
});
