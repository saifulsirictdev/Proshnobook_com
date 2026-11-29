const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function load(file,mocks={}){const m=new Module(file,module);m.require=id=>Object.hasOwn(mocks,id)?mocks[id]:require(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;}
const {createReadyCoverCache}=load('lib/ready-cover-cache.ts');
test('cover cache deduplicates concurrent renders and retries failures immediately',async()=>{
 const cover=createReadyCoverCache();let calls=0,release;const make=()=>{calls++;return new Promise(r=>release=r)};
 const a=cover('a',make),b=cover('a',make);assert.equal(a,b);await Promise.resolve();release(new Uint8Array([1,2]));await a;assert.equal(calls,1);await cover('a',make);assert.equal(calls,1);
 await assert.rejects(cover('fail',()=>Promise.reject(Error('bad'))));assert.deepEqual(await cover('fail',async()=>new Uint8Array([3])),new Uint8Array([3]));
});
test('bounded LRU expires, evicts by bytes/entries, and does not cache oversize output',async()=>{
 const old=Date.now;let now=10;Date.now=()=>now;
 try{const cover=createReadyCoverCache({maxEntries:2,maxBytes:4,ttlMs:20});let n=0;const make=async()=>{n++;return new Uint8Array([1,2])};
 await cover('a',make);await cover('b',make);await cover('a',make);await cover('c',make);await cover('b',make);assert.equal(n,4);now+=21;await cover('b',make);assert.equal(n,5);
 await assert.rejects(cover('huge',async()=>new Uint8Array(1_000_001)),/size/);
 await assert.rejects(cover('empty',async()=>new Uint8Array()),/size/);
 }finally{Date.now=old;}
});
test('render queue limits native work and rejects excess distinct pending requests',async()=>{
 const cover=createReadyCoverCache({concurrency:1,maxPending:2});const releases=[];let active=0,max=0;
 const make=()=>new Promise(r=>{active++;max=Math.max(max,active);releases.push(()=>{active--;r(new Uint8Array([1]))})});
 const a=cover('a',make),b=cover('b',make);await Promise.resolve();assert.equal(releases.length,1);await assert.rejects(cover('c',make),/queue/);releases.shift()();await a;await Promise.resolve();releases.shift()();await b;assert.equal(max,1);
});
test('queued work expires without running and can be retried after the active render finishes',async()=>{
 const cover=createReadyCoverCache({concurrency:1,maxQueueWaitMs:5});let release,calls=0;
 const first=cover('active',()=>new Promise(r=>release=r));
 await assert.rejects(cover('queued',async()=>{calls++;return new Uint8Array([1])}),/timeout/);
 assert.equal(calls,0);release(new Uint8Array([1]));await first;
 await cover('queued',async()=>{calls++;return new Uint8Array([1])});assert.equal(calls,1);
});
const id='11111111-1111-4111-8111-111111111111';
const base={id,published:true,url:'https://store.public.blob.vercel-storage.com/ready-papers/x.pdf',at:'2026-01-01T00:00:00Z'};
function route(rows,fail=false){let reads=0,renders=0;const mod=load('app/api/ready-papers/[id]/cover/route.ts',{
 '@/lib/db':{db:{setting:{findUnique:async()=>{const value=rows[Math.min(reads++,rows.length-1)];return value?{value:JSON.stringify(value)}:null}}}},
 '@/lib/ready-papers':{READY_PREFIX:'readypaper:v1:',parseReady:s=>JSON.parse(s)},
 '@/lib/ready-paper-cover':{readyPaperCover:async()=>{renders++;if(fail)throw Error('SECRET_STORAGE');return new Uint8Array([255,216,255,217])}},
 });return {get:(x=id)=>mod.GET(new Request('https://test.invalid'),{params:Promise.resolve({id:x})}),stats:()=>({reads,renders})};}
test('cover endpoint rejects invalid IDs, drafts, deleted, mismatched and unapproved submissions before rendering',async()=>{
 const invalid=route([base]);assert.equal((await invalid.get('../private')).status,404);assert.deepEqual(invalid.stats(),{reads:0,renders:0});
 for(const paper of [null,{...base,published:false},{...base,deletedAt:'now'},{...base,id:'other'},{...base,ownerId:'owner',moderation:'pending'},{...base,ownerId:'owner',moderation:'rejected'}]){
 const r=route([paper]),res=await r.get();assert.equal(res.status,404);assert.equal(r.stats().renders,0);assert.equal(res.headers.get('cache-control'),'no-store');}
});
test('public first-page image response contains no source URL/PDF/private metadata',async()=>{
 const r=route([{...base,ownerId:'owner',moderation:'approved'}]);const res=await r.get();assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/jpeg');assert.equal((await res.arrayBuffer()).byteLength,4);assert.equal(r.stats().reads,2);assert.match(res.headers.get('cache-control'),/s-maxage=300/);
});
test('unpublishing or source changes while rendering fail closed; storage errors are non-cacheable',async()=>{
 for(const after of [null,{...base,published:false},{...base,url:base.url+'2'},{...base,at:'changed'}]){const r=route([base,after]);assert.equal((await r.get()).status,404);}
 const res=await route([base],true).get();assert.equal(res.status,503);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(await res.text(),'');
});
test('client uses only a lazy same-origin JPEG; book covers retain whole pages and existing navigation',()=>{
 const cover=fs.readFileSync('components/ready-papers/paper-cover.tsx','utf8');assert.match(cover,/loading="lazy"/);assert.match(cover,/onError=/);assert.match(cover,/encodeURIComponent\(id\)/);assert.doesNotMatch(cover,/pdfjs|loadPdfImages|\.pdf["'`]|fetch\(/);
 const browser=fs.readFileSync('components/ready-papers/library-browser.tsx','utf8');assert.match(browser,/<PaperCover id=\{p.id\} title=\{p.title\}/);assert.match(browser,/setFilters\(\{ \.\.\.emptyLibraryFilters, group:/);
 const css=fs.readFileSync('components/ready-papers/library-covers.css','utf8');assert.match(css,/aspect-ratio: 210 \/ 297/);assert.match(css,/object-fit: contain/);assert.match(css,/repeat\(2, minmax\(0, 1fr\)\)/);assert.match(css,/\.dark/);assert.doesNotMatch(css,/rp-print-sheet|ph-create/);
 const render=fs.readFileSync('lib/ready-paper-cover.ts','utf8');assert.match(render,/getPage\(1\)/);assert.match(render,/10_000_000/);assert.match(render,/isEvalSupported: false/);assert.match(render,/annotationMode: 0/);assert.match(render,/factory.destroy\(canvas\)/);assert.match(render,/task.destroy\(\)/);
});
