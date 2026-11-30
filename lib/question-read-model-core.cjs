// Shared server/operator SQL. Constant fragments only; all user data is bound.
const {createHash}=require('node:crypto');
const PAYLOAD_SQL=`jsonb_build_object('id',q."id",'text',q."text",'topic',q."topic",'options',q."options",'correct',q."correct",'explanation',q."explanation")`;
const REVISION_SQL=`encode(sha256(convert_to((${PAYLOAD_SQL})::text,'UTF8')),'hex')`;
const ITEM_HASH_SQL=`encode(sha256(convert_to(i."payload"::text,'UTF8')),'hex')`;
function manifest(rows){
 const sorted=[...rows].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const seen=new Set();
 for(const row of sorted){
  if(typeof row.id!=='string'||!row.id||seen.has(row.id)||!/^([0-9a-f]{64})$/.test(row.revision))throw Error('INVALID_SNAPSHOT_MANIFEST');
  seen.add(row.id);
 }
 return createHash('sha256').update(JSON.stringify(sorted.map(r=>[r.id,r.revision]))).digest('hex');
}
function verifiedPayloads(headers,items){
 if(!Array.isArray(items)||items.length!==headers.length)throw Error('INCOMPLETE_READ_MODEL');
 const byId=new Map();
 for(const item of items){
  if(byId.has(item.id))throw Error('DUPLICATE_READ_MODEL_ID');
  byId.set(item.id,item);
 }
 return headers.map(header=>{
  const item=byId.get(header.id),p=item?.payload;
  if(!item||item.revision!==header.revision||item.computedRevision!==header.revision||!p||p.id!==header.id||
    !['text','topic','correct','explanation'].every(k=>typeof p[k]==='string')||!Object.hasOwn(p,'options')||
    Object.keys(p).sort().join(',')!=='correct,explanation,id,options,text,topic')throw Error('STALE_OR_INVALID_READ_MODEL');
  return p;
 });
}
function targetURL(raw,source){
 const u=new URL(raw||'invalid:');
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.username||!u.password||u.pathname.length<2||!u.hostname.endsWith('.prisma.io')||u.hash)throw Error('PRISMA_POSTGRES_TARGET_REQUIRED');
 if(source){const s=new URL(source);if(u.hostname===s.hostname&&u.pathname===s.pathname)throw Error('SEPARATE_TARGET_REQUIRED');}
 u.searchParams.set('connection_limit','2');u.searchParams.set('connect_timeout','10');u.searchParams.set('pool_timeout','10');
 return u.toString();
}
function readMode(env){
 if(!['shadow','read'].includes(env.QUESTION_READ_MODEL_MODE)||!env.QUESTION_DATABASE_URL)return 'off';
 if(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='arena/25610643-proshnobook-com')return env.QUESTION_READ_MODEL_MODE;
 if(env.VERCEL_ENV==='production'&&env.QUESTION_READ_MODEL_PRODUCTION_APPROVED==='1')return env.QUESTION_READ_MODEL_MODE;
 return 'off';
}
module.exports={PAYLOAD_SQL,REVISION_SQL,ITEM_HASH_SQL,manifest,verifiedPayloads,targetURL,readMode};
