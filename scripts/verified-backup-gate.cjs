// Verify a real encrypted backup + isolated restore BEFORE exposing any database
// secret to the additive repair step. No connection data or artifact bytes read.
async function verifyBackup({github,repo,runId,now=Date.now()}){
 if(repo.owner!=='saifulsirictdev'||repo.repo!=='Proshnobook_com'||!/^\d+$/.test(String(runId)))throw Error('BACKUP_REFERENCE_REQUIRED');
 const {data:run}=await github.rest.actions.getWorkflowRun({...repo,run_id:runId});
 const age=now-Date.parse(run.updated_at);
 if(run.path!=='.github/workflows/site-data-backup.yml'||run.head_branch!=='arena/25610643-proshnobook-com'||run.event!=='workflow_dispatch'||run.status!=='completed'||run.conclusion!=='success'||!Number.isFinite(age)||age<0||age>86400000)throw Error('FRESH_SUCCESSFUL_BACKUP_REQUIRED');
 const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{...repo,run_id:runId,per_page:100});
 const job=jobs.find(j=>j.name==='backup'&&j.conclusion==='success');if(!job)throw Error('BACKUP_JOB_REQUIRED');
 const notes=await github.paginate(github.rest.checks.listAnnotations,{...repo,check_run_id:job.id,per_page:100});
 let proof;try{proof=JSON.parse(notes.find(n=>n.title==='Site data backup')?.message||'');}catch{}
 if(proof?.code!=='SITE_BACKUP_RESTORE_VERIFIED'||proof.commit!==run.head_sha||!Number.isSafeInteger(proof.encryptedBytes)||proof.encryptedBytes<=0||!/^[a-f0-9]{64}$/.test(proof.encryptedSha256||'')||proof.sourceReadOnly!==true||proof.recovery?.isolatedRestorePassed!==true||proof.recovery?.destination!=='disposable-network-none-docker')throw Error('VERIFIED_ISOLATED_RESTORE_RECEIPT_REQUIRED');
 const artifacts=await github.paginate(github.rest.actions.listWorkflowRunArtifacts,{...repo,run_id:runId,per_page:100});
 const artifact=artifacts.find(a=>a.name===`encrypted-site-data-backup-${runId}`&&!a.expired&&a.size_in_bytes>0);if(!artifact)throw Error('AVAILABLE_ENCRYPTED_BACKUP_REQUIRED');
 return {ok:true,code:'FRESH_BACKUP_GATE_VERIFIED',backupRunId:String(runId),commit:run.head_sha,artifactId:artifact.id,encryptedSha256:proof.encryptedSha256,encryptedBytes:proof.encryptedBytes};
}
module.exports={verifyBackup};
