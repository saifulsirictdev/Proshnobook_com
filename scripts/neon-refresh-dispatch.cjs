// Runs only in the scheduled GitHub dispatcher. No DB connections or secrets.
// Follow the correlated child to completion; dispatch success is NOT refresh success.
const BRANCH='arena/25610643-proshnobook-com';
const TITLE='[monitor] Neon read-copy refresh incident';
const MARKER='<!-- proshnobook-neon-refresh:v1 -->';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function incident(github,repo,healthy,runURL,reason) {
  const issues=await github.paginate(github.rest.issues.listForRepo,{...repo,state:'open',per_page:100});
  const current=issues.find(i=>!i.pull_request&&i.title===TITLE&&i.user?.login==='github-actions[bot]'&&i.body?.includes(MARKER));
  if(!healthy&&!current) await github.rest.issues.create({...repo,title:TITLE,body:`${MARKER}\nProtected refresh failed, timed out, or its freshness receipt could not be verified.\nReason: ${reason}.\nRun: ${runURL}\nReaders expire copies after 24h and fall back to canonical; do not bypass authority checks. Check dispatcher AND child. GitHub notification delivery depends on repository subscriptions.`});
  if(healthy&&current){
    await github.rest.issues.createComment({...repo,issue_number:current.number,body:`Verified read-copy refresh recovered. Run: ${runURL}. This is not proof of billing savings or financial/login readiness.`});
    await github.rest.issues.update({...repo,issue_number:current.number,state:'closed',state_reason:'completed'});
  }
}
async function dispatch({github,context,core,wait=sleep,now=Date.now,timeoutMs=24*60*1000}) {
  const repo=context.repo;
  if(repo.owner!=='saifulsirictdev'||repo.repo!=='Proshnobook_com') throw Error('REPOSITORY_REQUIRED');
  const request=`${context.runId}-${context.runAttempt||1}`;
  if(!/^\d+-\d+$/.test(request))throw Error('REQUEST_ID_REQUIRED');
  const runURL=`https://github.com/${repo.owner}/${repo.repo}/actions/runs/${context.runId}`;
  let child,reason='dispatch_failed',healthy=false;
  try {
    const {data:branch}=await github.rest.repos.getBranch({...repo,branch:BRANCH});
    await github.rest.actions.createWorkflowDispatch({...repo,workflow_id:'site-data-backup.yml',ref:BRANCH,inputs:{neon_targets_rollout:'true',neon_rollout_action:'refresh',verified_backup_drive_file_id:'18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi',refresh_request_id:request}});
    const end=now()+timeoutMs;reason='child_not_observed';
    while(now()<end){
      if(!child){
        const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:'site-data-backup.yml',branch:BRANCH,event:'workflow_dispatch',per_page:100});
        const matches=data.workflow_runs.filter(r=>r.display_title===`Neon refresh ${request}`&&r.head_sha===branch.commit.sha);
        if(matches.length>1)throw Error('AMBIGUOUS_CHILD');
        child=matches[0];
      } else {
        const {data}=await github.rest.actions.getWorkflowRun({...repo,run_id:child.id});child=data;
      }
      if(child?.status==='completed'){
        reason='child_failed';
        if(child.conclusion!=='success')break;
        reason='freshness_receipt_missing';
        const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{...repo,run_id:child.id,per_page:100});
        const job=jobs.find(j=>j.name==='inspect-neon-targets'&&j.conclusion==='success');
        if(!job)break;
        const notes=await github.paginate(github.rest.checks.listAnnotations,{...repo,check_run_id:job.id,per_page:100});
        const note=notes.find(n=>n.title==='Neon rollout');
        let result;try{result=JSON.parse(note?.message||'');}catch{}
        healthy=result?.ok===true&&result.code==='NEON_ROLLOUT_REFRESH_OK'&&result.sourceReadOnly===true&&result.result?.freshness?.within24Hours===true;
        reason=healthy?'verified_fresh':'freshness_receipt_invalid';break;
      }
      if(child)reason='child_timeout';
      await wait(15000);
    }
  }catch{reason='dispatch_or_verification_failed';}
  // Never echo API errors, payloads or arbitrary workflow inputs.
  const report={ok:healthy,code:healthy?'NEON_REFRESH_CHILD_VERIFIED':'NEON_REFRESH_ALERT',reason,childRunId:child?.id||null};
  core.info(JSON.stringify(report));
  await incident(github,repo,healthy,runURL,reason);
  await core.summary.addHeading('Protected refresh child and freshness').addCodeBlock(JSON.stringify(report,null,2),'json').write();
  if(!healthy)core.setFailed('Protected read-copy refresh not verified. Review the incident and child workflow.');
  return report;
}
module.exports={dispatch,incident};
