#!/usr/bin/env node
// Synthetic-only end-to-end test. No application connection or secret is used.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {docker,restoreDump}=require('./site-data-restore-check.cjs');
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'site-restore-smoke-'));
 const name=`proshnobook-fixture-${crypto.randomBytes(12).toString('hex')}`;
 try {
  docker(['run','--detach','--name',name,'--network','none','--memory','512m','--pids-limit','256','-e','POSTGRES_HOST_AUTH_METHOD=trust','-e','POSTGRES_DB=fixture','postgres:18']);
  let ready=false;for(let i=0;i<60;i++){
   if(docker(['exec',name,'pg_isready','-U','postgres','-d','fixture'],{allowFailure:true})!==null){ready=true;break;}
   await delay(1000);
  }
  if(!ready)throw Error('FIXTURE_STARTUP_TIMEOUT');
  docker(['exec',name,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','fixture','-c',
   `CREATE TABLE public.parent (id text PRIMARY KEY, label text NOT NULL); CREATE TABLE public.child (id int PRIMARY KEY, parent_id text REFERENCES public.parent(id), payload jsonb); INSERT INTO public.parent VALUES ('stable-id','বাংলা লেখা'); INSERT INTO public.child VALUES (1,'stable-id','{"options":["ক","খ"],"marks":4}');`]);
  docker(['exec',name,'pg_dump','-U','postgres','-d','fixture','--format=custom','--no-owner','--no-privileges','--file=/tmp/fixture.dump']);
  const dump=path.join(dir,'database.dump');
  fs.writeFileSync(dump,Buffer.from(docker(['exec',name,'base64','-w0','/tmp/fixture.dump']).trim(),'base64'),{mode:0o600});
  const report=await restoreDump(dump);assert.equal(report.restoredPublicTables,2);assert.equal(report.restoredRows,2);
  // Invalid dumps must not be accepted as successful restores.
  const invalid=path.join(dir,'invalid.dump');fs.writeFileSync(invalid,'not a postgres dump',{mode:0o600});
  await assert.rejects(restoreDump(invalid));
  console.log(JSON.stringify({syntheticOnly:true,validDumpRestorePassed:true,invalidDumpRejected:true,restoredPublicTables:2,restoredRows:2,liveNeonBackupTested:false}));
 }finally{
  try{docker(['rm','--force','--volumes',name]);}finally{fs.rmSync(dir,{recursive:true,force:true});}
 }
}
if(require.main===module)main().catch(()=>{console.error('SYNTHETIC_RESTORE_SMOKE_FAILED');process.exitCode=1;});
