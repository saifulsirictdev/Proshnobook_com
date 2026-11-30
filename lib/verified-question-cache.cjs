// Server-process memory only. Approval/revisions must be re-read from canonical
// BEFORE every get. No browser/CDN cache, no cached permission or source failure fallback.
const {Buffer}=require('node:buffer');
function createVerifiedCache({maxBytes=8*1024*1024,maxEntryBytes=2*1024*1024,maxEntries=64,ttlMs=30000,clock=Date.now}={}){
 const entries=new Map();let bytes=0;
 function remove(key){const row=entries.get(key);if(row){bytes-=row.bytes;entries.delete(key);}}
 return {
  get(key,signature){
   const row=entries.get(key);
   if(!row)return null;
   if(row.signature!==signature||row.expiresAt<=clock()){remove(key);return null;}
   entries.delete(key);entries.set(key,row);
   return JSON.parse(row.json); // Never share mutable question/options objects between requests.
  },
  set(key,signature,rows,snapshotValidUntil){
   remove(key);const now=clock(),expiresAt=Math.min(now+ttlMs,snapshotValidUntil);
   if(!Number.isFinite(expiresAt)||expiresAt<=now)return;
   const json=JSON.stringify(rows),size=Buffer.byteLength(json)+Buffer.byteLength(key)+signature.length;
   if(size>maxEntryBytes||size>maxBytes)return;
   while(entries.size&&(entries.size>=maxEntries||bytes+size>maxBytes))remove(entries.keys().next().value);
   entries.set(key,{signature,json,expiresAt,bytes:size});bytes+=size;
  },
  stats(){return {entries:entries.size,bytes};},
 };
}
module.exports={createVerifiedCache};
