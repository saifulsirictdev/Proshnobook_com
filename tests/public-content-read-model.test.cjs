const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite'),{Prisma}=require('@prisma/client');
const {captureContent,publishContent}=require('../scripts/neon-rollout.cjs');
const {neonTargetURL,neonReadMode}=require('../lib/neon-database-url.cjs');
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/25610643-proshnobook-com',NEON_CONTENT_DATABASE_URL:'postgres://u:p@ep-target.us-east-2.aws.neon.tech/app',NEON_CONTENT_READ_MODE:'read'};
function adapter(db){
 const client={canonicalCalls:0,$transaction:async fn=>{
  await db.exec('BEGIN');
  const query=async(sql,values=[])=>sql.includes('pg_advisory_xact_lock')?{rows:[]} : db.query(sql,values);
  const tx={$executeRawUnsafe:async(s,...p)=>(await query(s,p)).affectedRows??0,$queryRawUnsafe:async(s,...p)=>(await query(s,p)).rows,
   $executeRaw:async(strings,...values)=>{const s=Prisma.sql(strings,...values);return (await query(s.text,s.values)).affectedRows??0;},
   $queryRaw:async(s)=>(await query(s.text,s.values)).rows};
  try{const r=await fn(tx);await db.exec('COMMIT');return r;}catch(e){await db.exec('ROLLBACK');throw e;}
 }};
 client.post={findMany:async args=>{client.canonicalCalls++;return (await db.query('SELECT * FROM public."Post" WHERE published=true'+(args.where.tags?' AND $1=ANY(tags)':'')+' ORDER BY "createdAt" DESC,id ASC LIMIT '+args.take,args.where.tags?[args.where.tags.has]:[])).rows;}};
 client.page={findUnique:async args=>{client.canonicalCalls++;return (await db.query('SELECT * FROM public."Page" WHERE slug=$1',[args.where.slug])).rows[0]??null;}};
 return client;
}
function reader(source,target,custom=env){
 const js=ts.transpileModule(fs.readFileSync('lib/public-content-read-model.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(js,{exports,Date,Map,Number,globalThis:{},process:{env:custom},require:name=>{
  if(name==='server-only')return {};
  if(name==='./read-route-telemetry.cjs')return require('../lib/read-route-telemetry.cjs');if(name==='@/lib/db')return {db:source};
  if(name==='@prisma/client')return {Prisma,PrismaClient:function(){return target;}};
  if(name==='./neon-database-url.cjs')return {neonTargetURL,neonReadMode};throw Error('Unexpected import');
 }});return exports;
}
test('Neon URL and preview/production gates fail closed, pooler alias cannot point back to canonical',()=>{
 assert.throws(()=>neonTargetURL(env.NEON_CONTENT_DATABASE_URL,env.NEON_CONTENT_DATABASE_URL.replace('ep-target.','ep-target-pooler.')));
 assert.throws(()=>neonTargetURL('postgres://u:p@ep-a.neon.tech/app?sslmode=disable'));
 assert.match(neonTargetURL(env.NEON_CONTENT_DATABASE_URL),/sslmode=require/);
 assert.equal(neonReadMode({...env,VERCEL_ENV:'production'},'NEON_CONTENT_DATABASE_URL','NEON_CONTENT_READ_MODE'),'off');
 assert.equal(neonReadMode({...env,VERCEL_GIT_COMMIT_REF:'main'},'NEON_CONTENT_DATABASE_URL','NEON_CONTENT_READ_MODE'),'off');
 assert.equal(neonReadMode({...env,VERCEL_ENV:'production',NEON_READ_MODELS_PRODUCTION_APPROVED:'1'},'NEON_CONTENT_DATABASE_URL','NEON_CONTENT_READ_MODE'),'read');
});
test('actual public loader verifies target SQL hashes, dates, tags, edit/unpublish/delete, stale/corrupt/outage and default off',async()=>{
 const s=new PGlite(),t=new PGlite();
 try{
  for(const db of [s,t])await db.exec(fs.readFileSync('scripts/neon-content-schema.sql','utf8'));
  await s.exec(`INSERT INTO public."Post" (id,title,body,published,tags) VALUES ('public','বাংলা','লেখা',true,ARRAY['বাংলা']),('draft','private','secret',false,ARRAY[]::text[]);
   INSERT INTO public."Page" (id,slug,title,body,"updatedAt") VALUES ('about','about','পরিচিতি','মূল',CURRENT_TIMESTAMP);`);
  const source=adapter(s),target=adapter(t);await publishContent(target,await captureContent(source));
  const load=reader(source,target);const posts=await load.loadPublicPosts({tag:'বাংলা'});
  assert.equal(posts.length,1);assert.equal(posts[0].title,'বাংলা');assert.ok(posts[0].createdAt instanceof Date);assert.equal(source.canonicalCalls,0);
  assert.equal((await load.loadPublicPage('about')).body,'মূল');assert.equal(await load.loadPublicPage('missing'),null);
  await s.exec(`UPDATE public."Post" SET body='সংশোধিত' WHERE id='public'`);
  assert.equal((await load.loadPublicPosts())[0].body,'সংশোধিত');assert.equal(source.canonicalCalls,1);
  await s.exec('UPDATE public."Post" SET published=false');assert.equal((await load.loadPublicPosts()).length,0);
  await s.exec('DELETE FROM public."Page"');assert.equal(await load.loadPublicPage('about'),null);
  await s.exec(`UPDATE public."Post" SET published=true,body='লেখা' WHERE id='public'`);
  await t.exec(`UPDATE public."Post" SET body='tampered'`);assert.equal((await load.loadPublicPosts())[0].body,'লেখা');
  await t.exec(`UPDATE public."ContentReadState" SET "capturedAt"=CURRENT_TIMESTAMP-INTERVAL '25 hours'`);
  assert.equal((await load.loadPublicPosts())[0].id,'public');
  const broken={...target,$transaction:async()=>{throw Error('secret driver error');}};
  assert.equal((await reader(source,broken).loadPublicPosts()).length,1);
  assert.equal((await reader(source,broken,{...env,NEON_CONTENT_READ_MODE:'off'}).loadPublicPosts()).length,1);
  assert.equal((await reader(source,target,{...env,NEON_CONTENT_READ_MODE:'shadow'}).loadPublicPosts()).length,1);
  await assert.rejects(load.loadPublicPosts({take:10000}),/INVALID_CONTENT_LIMIT/);
 }finally{await Promise.all([s.close(),t.close()]);}
});
test('admin drafts, auth, payment and post view writes are never routed to content target',()=>{
 for(const file of ['app/actions/posts.ts','app/actions/admin.ts','lib/wallet.ts','app/blog/[id]/page.tsx','app/post-views.ts'])assert.doesNotMatch(fs.readFileSync(file,'utf8'),/public-content-read-model|NEON_CONTENT_DATABASE_URL/);
 assert.match(fs.readFileSync('lib/public-content-read-model.ts','utf8'),/import "server-only"/);
});
