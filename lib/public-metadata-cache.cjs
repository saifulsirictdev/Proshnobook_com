// Server-only callers, public shell metadata ONLY; never permissions, money or questions.
// Lazy expiry, no timer/polling, coalesced misses, cloned results, no stale-on-error.
function createPublicMetadataCache({ttlMs=30000,maxBytes=128*1024,clock=Date.now}={}) {
 let entry=null,pending=null;
 return async function read(loader,{bypass=false}={}) {
  if(bypass)return loader();
  if(entry&&entry.until>clock())return JSON.parse(entry.json);
  entry=null;
  if(!pending) pending=(async()=>{
   const value=await loader();
   const json=JSON.stringify(value);
   if(typeof json==='string'&&Buffer.byteLength(json)<=maxBytes)entry={json,until:clock()+ttlMs};
   return json;
  })().finally(()=>{pending=null;});
  const json=await pending;
  return json===undefined?undefined:JSON.parse(json);
 };
}
module.exports={createPublicMetadataCache};
