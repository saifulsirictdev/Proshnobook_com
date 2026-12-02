const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {verifyBackup}=require('../scripts/verified-blob-backup-gate.cjs');
function fixture(p={}){
 const run={path:'.github/workflows/blob-backup.yml',head_branch:'arena/25610643-proshnobook-com',actor:{login:'saifulsirictdev'},head_sha:'sha',event:'workflow_dispatch',status:'completed',conclusion:'success',updated_at:new Date(100000).toISOString(),...p.run};
 const proof={code:'BLOB_BACKUP_ENCRYPTION_VERIFIED',files:50,bytes:100,encryptedBytes:1000,encryptedSha256:'a'.repeat(64),databaseIncluded:false,vaultKeysIncluded:false,...p.proof};
 const github={rest:{actions:{getWorkflowRun:async()=>({data:run}),listJobsForWorkflowRun:async()=>p.jobs||[{name:'backup',conclusion:'success',id:1}],listWorkflowRunArtifacts:async()=>p.artifacts||[{id:2,name:'encrypted-blob-backup-123',expired:false,size_in_bytes:10}]},checks:{listAnnotations:async()=>[{title:'Blob data backup',message:JSON.stringify(proof)}]}},paginate:async fn=>fn()};
 return {github,repo:{owner:'saifulsirictdev',repo:'Proshnobook_com'},runId:123,now:100001};
}
test('requires actual successful fresh Blob run, encrypted hash receipt and unexpired matching artifact',async()=>{
 const r=await verifyBackup(fixture());assert.equal(r.kind,'verified-blob');assert.equal(r.files,50);
 for(const patch of [{run:{conclusion:'failure'}},{run:{path:'.github/workflows/site-data-backup.yml'}},{run:{actor:{login:'foreign'}}},{run:{head_branch:'main'}},{run:{updated_at:new Date(-86400001).toISOString()}},{proof:{files:0}},{proof:{encryptedSha256:'invalid'}},{proof:{vaultKeysIncluded:true}},{jobs:[]},{artifacts:[]}])await assert.rejects(verifyBackup(fixture(patch)));
});
test('transfer workflow has no Blob/database/Drive reusable secrets, uses existing encrypted artifact and mandatory cleanup',()=>{
 const all=fs.readFileSync('.github/workflows/blob-backup.yml','utf8');const y=all.split('  drive-transfer:\n')[1].split('  backup:\n')[0];assert.match(all.split('  backup:\n')[1].split('\n')[0],/inputs.drive_backup_run_id == ''/);assert.doesNotMatch(y,/secrets\.|DATABASE_URL|BLOB_READ_WRITE_TOKEN|BLOB_BACKUP_PASSPHRASE|schedule:|push:|pull_request:/);assert.match(y,/persist-credentials: false/);assert.match(y,/verified-blob-backup-gate/);assert.match(y,/merge-base/);assert.match(y,/if: always\(\)/);
});
