const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {restoreDump,SUMMARY_SQL}=require('../scripts/site-data-restore-check.cjs');
async function fixture(fn) {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'restore-check-test-'));
 const file=path.join(dir,'database.dump');fs.writeFileSync(file,'fixture only, not a real dump');
 try { await fn(file,dir); } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
function runner(calls,fail) { return (args,opts={})=>{
 calls.push(args);
 if(fail) { const result=fail(args,opts);if(result!==undefined)return result; }
 if(args.includes('psql'))return JSON.stringify({restoredPublicTables:5,restoredRows:23});
 return 'ok';
}; }
test('restore has only a fresh offline Docker destination, readonly dump mount, strict transaction and mandatory removal',async()=>fixture(async(file)=>{
 const calls=[]; const result=await restoreDump(file,{run:runner(calls)});
 assert.equal(result.isolatedRestorePassed,true);assert.equal(result.applicationRecoveryTested,false);
 const create=calls[0],name=create[create.indexOf('--name')+1];assert.match(name,/^proshnobook-restore-[a-f0-9]{24}$/);
 assert.equal(create[create.indexOf('--network')+1],'none');assert.ok(!create.includes('-p'));
 assert.match(create[create.indexOf('--mount')+1],/target=\/backup\/database.dump,readonly$/);
 const restore=calls.find(a=>a.includes('pg_restore'));
 for(const arg of ['--exit-on-error','--single-transaction','--no-owner','--no-privileges','--dbname=restore_check'])assert.ok(restore.includes(arg));
 assert.equal(restore[1],name);assert.deepEqual(calls.at(-1),['rm','--force','--volumes',name]);
 assert.doesNotMatch(JSON.stringify(calls),/neon\.tech|DATABASE_URL|PGPASSWORD|BLOB_BACKUP_PASSPHRASE/);
 assert.match(SUMMARY_SQL,/BEGIN READ ONLY/);assert.match(SUMMARY_SQL,/count\(\*\) AS n/);
}));
test('restore failure cannot produce success and still removes the container',async()=>fixture(async(file)=>{
 const calls=[];await assert.rejects(restoreDump(file,{run:runner(calls,a=>{if(a.includes('pg_restore'))throw Error('restore failed');})}),/restore failed/);
 assert.equal(calls.at(-1)[0],'rm');assert.ok(!calls.some(a=>a.includes('psql')));
}));
test('startup is bounded and a timeout removes the container without restoring',async()=>fixture(async(file)=>{
 const calls=[];let waits=0;
 await assert.rejects(restoreDump(file,{run:runner(calls,a=>a.includes('pg_isready')?null:undefined),wait:async()=>{waits++;}}),/STARTUP_TIMEOUT/);
 assert.equal(waits,60);assert.equal(calls.at(-1)[0],'rm');assert.ok(!calls.some(a=>a.includes('pg_restore')));
}));
test('bad summaries and cleanup failures fail closed',async()=>fixture(async(file)=>{
 for(const value of ['not-json','{}','{"restoredPublicTables":0,"restoredRows":0}','{"restoredPublicTables":1,"restoredRows":-1}']){
  const calls=[];await assert.rejects(restoreDump(file,{run:runner(calls,a=>a.includes('psql')?value:undefined)}));assert.equal(calls.at(-1)[0],'rm');
 }
 await assert.rejects(restoreDump(file,{run:runner([],a=>{if(a[0]==='rm')throw Error('cleanup failed');})}),/cleanup failed/);
}));
test('directories, empty files and symlinks are rejected before any Docker operation',async()=>fixture(async(file,dir)=>{
 const empty=path.join(dir,'empty'),link=path.join(dir,'symlink');fs.writeFileSync(empty,'');fs.symlinkSync(file,link);
 for(const invalid of [dir,empty,link])await assert.rejects(restoreDump(invalid,{run:()=>{throw Error('MUST_NOT_RUN');}}),/INVALID_DUMP_FILE/);
}));
test('aggregate verification SQL executes against real PostgreSQL with Unicode/JSON fixture rows',async()=>{
 const {PGlite}=require('@electric-sql/pglite');const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE public.fixture (id int, label text, payload jsonb); INSERT INTO public.fixture VALUES (1,'বাংলা','{"marks":4}'),(2,'English','{}'); CREATE TABLE public.empty_fixture (id int);`);
  const results=await db.exec(SUMMARY_SQL);
  assert.deepEqual(results.find(r=>r.rows?.[0]?.json_build_object).rows[0].json_build_object,{restoredPublicTables:2,restoredRows:2});
 }finally{await db.close();}
});
test('backup receipt requires encrypted verification and isolated restore; workflow artifacts stay encrypted only',()=>{
 const source=fs.readFileSync('scripts/site-data-backup.cjs','utf8'),workflow=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8'),restoreSource=fs.readFileSync('scripts/site-data-restore-check.cjs','utf8');
 assert.ok(source.indexOf('await verify(output,digest,password)')<source.indexOf('await restoreDump('));
 assert.ok(source.indexOf('await restoreDump(')<source.indexOf('version:2,verified:true'));
 assert.match(source,/scope,recovery,driveUploaded:false/);
 assert.match(workflow,/\*\.tar\.enc\n/);assert.doesNotMatch(workflow,/path:.*database\.dump/);
 assert.match(workflow,/restore_smoke_test != true && inputs.read_only_audit != true/);
 assert.match(workflow,/restore_smoke_test != true && inputs.read_only_audit == true/);
 const smokeJob=workflow.split('  restore-smoke:')[1].split('  audit:')[0];
 assert.doesNotMatch(smokeJob,/secrets\./);assert.match(smokeJob,/site-data-restore-smoke\.cjs/);
 assert.match(restoreSource,/\['PATH','HOME','TMPDIR','SystemRoot'\]/);assert.match(restoreSource,/\['--context', 'default'/);
});
