const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {keypair,seal,unseal,transfer,prepare}=require('../scripts/drive-backup-transfer.cjs');
const request={runId:'123',nonce:'a'.repeat(32),sha256:'b'.repeat(64)};
const uri='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=fixture-capability';
test('ephemeral hybrid envelope authenticates run, nonce and ciphertext digest; rejects tampering',()=>{
 const keys=keypair(),envelope=seal(keys.publicKey,request,uri);
 assert.equal(unseal(keys.privateKey,request,envelope),uri);assert.doesNotMatch(JSON.stringify(envelope),/fixture-capability|googleapis/);
 for(const patch of [{runId:'124'},{nonce:'c'.repeat(32)},{sha256:'d'.repeat(64)}])assert.throws(()=>unseal(keys.privateKey,{...request,...patch},envelope));
 assert.throws(()=>unseal(keys.privateKey,request,{...envelope,tag:Buffer.alloc(16).toString('base64')}));
 assert.throws(()=>unseal(keypair().privateKey,request,envelope));
});
test('capability can only upload to the Google Drive resumable endpoint, not arbitrary hosts or paths',()=>{
 const keys=keypair();
 for(const bad of ['http://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=x','https://evil.test/upload/drive/v3/files?uploadType=resumable&upload_id=x','https://www.googleapis.com/drive/v3/files?uploadType=resumable&upload_id=x','https://u:p@www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=x'])assert.throws(()=>unseal(keys.privateKey,request,seal(keys.publicKey,request,bad)));
});
test('wrong actor and non-encrypted inputs fail before any upload/network/publication',async()=>{
 const context={repo:{owner:'saifulsirictdev',repo:'Proshnobook_com'},ref:'refs/heads/arena/25610643-proshnobook-com',actor:'foreign',runId:123};
 await assert.rejects(transfer({context}),/EXACT_TRANSFER_OPERATOR_REQUIRED/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'drive-transfer-'));
 try{fs.writeFileSync(path.join(dir,'site-data-123.tar.enc'),'plaintext'.repeat(10));await assert.rejects(transfer({context:{...context,actor:'saifulsirictdev'},directory:dir,proof:{encryptedBytes:90}}),/ENCRYPTED_BACKUP_HEADER_REQUIRED/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('operator is isolated from all database/backup jobs; no URL/token input and no database secrets',()=>{
 const y=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8'),job=y.split('  drive-transfer:\n')[1].split('  inspect-neon-targets:')[0];
 assert.doesNotMatch(job,/secrets\.|DATABASE_URL|BLOB_|--apply|pg_dump|site-data-backup.cjs/);
 assert.match(job,/actions: read/);assert.match(job,/issues: read/);assert.match(job,/pull-requests: write/);assert.match(job,/persist-credentials: false/);assert.match(job,/drive-backup-transfer.cjs/);
 for(const name of ['inspect-neon-targets','question-read-model-sync','restore-smoke','audit','backup','transaction-regression'])assert.match(y.split(`  ${name}:\n`)[1].split('\n')[0],/inputs.drive_backup_run_id == ''/);
});
test('real file checksum gate and encrypted rendezvous lead to exactly one ciphertext upload with safe receipt',async()=>{
 const crypto=require('node:crypto'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'drive-transfer-'));
 const bytes=Buffer.concat([Buffer.from('PBLOB001'),crypto.randomBytes(100)]),file=path.join(dir,'site-data-123.tar.enc');fs.writeFileSync(file,bytes);
 const proof={encryptedBytes:bytes.length,encryptedSha256:crypto.createHash('sha256').update(bytes).digest('hex'),backupRunId:'456'};
 const context={repo:{owner:'saifulsirictdev',repo:'Proshnobook_com'},ref:'refs/heads/arena/25610643-proshnobook-com',actor:'saifulsirictdev',runId:123};
 const notices=[];let comment,uploads=0;
 const core={notice:(raw)=>{notices.push(raw);const ready=JSON.parse(raw);if(ready.code==='DRIVE_UPLOAD_KEY_READY')comment={user:{login:context.actor},body:`<!-- proshnobook-drive-transfer:${ready.runId}:${ready.nonce} -->\n${JSON.stringify(seal(ready.publicKey,ready,uri))}`};}};
 const github={rest:{issues:{listComments:async()=>[comment]}},paginate:async(fn)=>fn()};
 try{
  const keyFile=path.join(dir,'ephemeral-key.json');
  await prepare({context,core,directory:dir,proof,keyFile});
  assert.equal(fs.statSync(keyFile).mode&0o777,0o600);
  const result=await transfer({context,core,github,directory:dir,proof,keyFile,upload:async(url,opts)=>{
   uploads++;assert.equal(url,uri);assert.equal(opts.redirect,'error');assert.equal(opts.headers['Content-Length'],String(bytes.length));
   const chunks=[];for await(const c of opts.body)chunks.push(c);assert.deepEqual(Buffer.concat(chunks),bytes);
   return {ok:true,headers:new Map([['x-goog-upload-status','final']]),text:async()=>JSON.stringify({id:'valid_drive_file_id'})};
  }});
  assert.equal(uploads,1);assert.equal(result.fileId,'valid_drive_file_id');assert.equal(result.md5,crypto.createHash('md5').update(bytes).digest('hex'));assert.doesNotMatch(notices.join(''),/fixture-capability|upload_id/);
  await assert.rejects(transfer({context,core,github,directory:dir,proof:{...proof,encryptedSha256:'0'.repeat(64)}}),/VERIFIED_BACKUP_CHECKSUM_REQUIRED/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
