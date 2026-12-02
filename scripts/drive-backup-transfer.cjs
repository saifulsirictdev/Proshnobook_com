// Operator-only encrypted archive transfer. No DB, Blob or reusable Drive token.
// A one-file resumable upload capability is delivered using an ephemeral RSA/AES
// envelope; only its ciphertext travels through the public rendezvous comment.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const ISSUE=42,BRANCH='arena/25610643-proshnobook-com';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function keypair(){return crypto.generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});}
function binding(request){
 if(!/^\d+$/.test(String(request.runId))||!/^[a-f0-9]{32}$/.test(request.nonce)||!/^[a-f0-9]{64}$/.test(request.sha256))throw Error('TRANSFER_BINDING_REQUIRED');
 return Buffer.from(JSON.stringify([String(request.runId),request.nonce,request.sha256]));
}
function seal(publicKey,request,sessionURI){
 const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(binding(request));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify({sessionURI}),'utf8'),cipher.final()]);
 return {version:1,wrappedKey:crypto.publicEncrypt({key:publicKey,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),encrypted:encrypted.toString('base64')};
}
function unseal(privateKey,request,envelope){
 if(envelope?.version!==1||JSON.stringify(envelope).length>16000)throw Error('INVALID_ENVELOPE');
 const key=crypto.privateDecrypt({key:privateKey,oaepHash:'sha256'},Buffer.from(envelope.wrappedKey,'base64'));
 const decipher=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.iv,'base64'));decipher.setAAD(binding(request));decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
 const value=JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.encrypted,'base64')),decipher.final()]).toString('utf8'));
 const url=new URL(value.sessionURI);
 if(url.protocol!=='https:'||url.hostname!=='www.googleapis.com'||url.port||url.username||url.password||url.hash||url.pathname!=='/upload/drive/v3/files'||url.searchParams.get('uploadType')!=='resumable'||!url.searchParams.get('upload_id'))throw Error('DRIVE_UPLOAD_CAPABILITY_REQUIRED');
 return url.href;
}
async function hashes(file){const sha=crypto.createHash('sha256'),md5=crypto.createHash('md5');for await(const c of fs.createReadStream(file)){sha.update(c);md5.update(c);}return {sha256:sha.digest('hex'),md5:md5.digest('hex')};}
function operator(context){
 if(context.repo.owner!=='saifulsirictdev'||context.repo.repo!=='Proshnobook_com'||context.ref!==`refs/heads/${BRANCH}`||context.actor!=='saifulsirictdev')throw Error('EXACT_TRANSFER_OPERATOR_REQUIRED');
}
async function archive(directory,proof){
 const pattern=proof.kind==='verified-blob'?/^blob-\d+\.tar\.enc$/:/^site-data-\d+\.tar\.enc$/;
 const files=fs.readdirSync(directory).filter(n=>pattern.test(n));if(files.length!==1)throw Error('ONE_ENCRYPTED_ARCHIVE_REQUIRED');
 const file=path.join(directory,files[0]),stat=fs.lstatSync(file);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size<52||stat.size>5*1024**3||stat.size!==proof.encryptedBytes)throw Error('BACKUP_SIZE_REQUIRED');
 const header=Buffer.alloc(8),fd=fs.openSync(file,'r');try{fs.readSync(fd,header,0,8,0);}finally{fs.closeSync(fd);}
 if(header.toString()!=='PBLOB001')throw Error('ENCRYPTED_BACKUP_HEADER_REQUIRED');
 const digest=await hashes(file);if(digest.sha256!==proof.encryptedSha256)throw Error('VERIFIED_BACKUP_CHECKSUM_REQUIRED');
 return {file,stat,digest};
}
async function prepare({github,context,core,directory,proof,keyFile}){
 operator(context);const {stat,digest}=await archive(directory,proof),keys=keypair();
 const request={runId:String(context.runId),nonce:crypto.randomBytes(16).toString('hex'),sha256:digest.sha256};
 fs.writeFileSync(keyFile,JSON.stringify({request,keys}),{mode:0o600,flag:'wx'});
 const ready={code:'DRIVE_UPLOAD_KEY_READY',...request,publicKey:keys.publicKey,issue:ISSUE,bytes:stat.size,md5:digest.md5};
 core.notice(JSON.stringify(ready),{title:'Encrypted Drive transfer key'});
 // Running-job Checks annotations may be buffered until the job exits. Publish
 // ONLY the ephemeral PUBLIC key to a live rendezvous, never the private key.
 if(github){
  try{await github.rest.issues.createComment({...context.repo,issue_number:ISSUE,body:`<!-- proshnobook-drive-key:${request.runId} -->\n${JSON.stringify(ready)}`});}
  catch(error){core.notice(JSON.stringify({code:'PUBLIC_KEY_RENDEZVOUS_FAILED',status:[401,403,404,422,429].includes(error?.status)?error.status:null}),{title:'Drive transfer rendezvous'});throw Error('PUBLIC_KEY_RENDEZVOUS_FAILED');}
 }
}
async function transfer({github,context,core,directory,proof,keyFile,wait=delay,now=Date.now,timeoutMs=12*60*1000,upload=fetch}){
 operator(context);const {file,stat,digest}=await archive(directory,proof);
 const prepared=keyFile?JSON.parse(fs.readFileSync(keyFile,'utf8')):null;
 const keys=prepared?.keys||keypair(),request=prepared?.request||{runId:String(context.runId),nonce:crypto.randomBytes(16).toString('hex'),sha256:digest.sha256};
 binding(request);
 if(request.runId!==String(context.runId)||request.sha256!==digest.sha256)throw Error('PREPARED_TRANSFER_BINDING_REQUIRED');
 const marker=`<!-- proshnobook-drive-transfer:${request.runId}:${request.nonce} -->`;
 const started=new Date(now()).toISOString(),end=now()+timeoutMs;
 if(!prepared)core.notice(JSON.stringify({code:'DRIVE_UPLOAD_KEY_READY',...request,publicKey:keys.publicKey,issue:ISSUE,bytes:stat.size,md5:digest.md5}),{title:'Encrypted Drive transfer key'});
 let session;
 while(now()<end&&!session){
  const comments=await github.paginate(github.rest.issues.listComments,{...context.repo,issue_number:ISSUE,since:started,per_page:100});
  for(const comment of comments){
   if(comment.user?.login!==context.actor||typeof comment.body!=='string'||comment.body.length>18000||!comment.body.startsWith(marker+'\n'))continue;
   try{session=unseal(keys.privateKey,request,JSON.parse(comment.body.slice(marker.length+1)));break;}catch{}
  }
  if(!session)await wait(10000);
 }
 if(!session)throw Error('TRANSFER_CAPABILITY_NOT_RECEIVED');
 // Exactly one upload attempt. Do not blindly retry a possibly-completed upload.
 // Full archive is the final chunk; no plaintext dump is extracted or uploaded.
 const response=await upload(session,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(180000),duplex:'half',headers:{
  'Content-Type':'application/octet-stream','Content-Length':String(stat.size),'Content-Range':`bytes 0-${stat.size-1}/${stat.size}`,
  'X-Goog-Upload-Offset':'0','X-Goog-Upload-Command':'upload, finalize','X-Goog-Upload-Total-Size':String(stat.size)
 },body:fs.createReadStream(file)});
 const status=response.headers.get('x-goog-upload-status');
 const raw=await response.text();if(raw.length>16384)throw Error('UPLOAD_RECEIPT_BOUND_EXCEEDED');
 let data;try{data=JSON.parse(raw);}catch{}
 if(!response.ok||(status&&status!=='final')||!/^[\w-]{10,200}$/.test(data?.id||''))throw Error('UPLOAD_FINAL_RECEIPT_REQUIRED');
 const result={ok:true,code:'DRIVE_ENCRYPTED_BACKUP_UPLOADED',fileId:data.id,bytes:stat.size,sha256:digest.sha256,md5:digest.md5,backupRunId:proof.backupRunId,independentDriveMetadataAndPermissionsVerificationRequired:true};
 core.notice(JSON.stringify(result),{title:'Encrypted Drive transfer result'});return result;
}
module.exports={keypair,seal,unseal,hashes,transfer,prepare,binding};
