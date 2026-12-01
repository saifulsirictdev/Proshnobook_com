const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createPublicMetadataCache}=require('../lib/public-metadata-cache.cjs');
test('public-only cache clones values, expires, and coalesces concurrent misses',async()=>{
 let now=0,calls=0;const read=createPublicMetadataCache({clock:()=>now});
 const loader=async()=>{calls++;return {title:'বাংলা',nested:[1]};};
 const [a,b]=await Promise.all([read(loader),read(loader)]);a.nested.push(2);
 assert.deepEqual(b.nested,[1]);assert.equal(calls,1);assert.deepEqual((await read(loader)).nested,[1]);
 now=30000;await read(loader);assert.equal(calls,2);
});
test('no stale serving or failed-load caching; explicit kill switch bypasses',async()=>{
 let now=0;const read=createPublicMetadataCache({clock:()=>now});await read(async()=>['old']);now=30001;
 await assert.rejects(read(async()=>{throw Error('unavailable');}));
 assert.deepEqual(await read(async()=>['new']),['new']);
 assert.deepEqual(await read(async()=>['bypass'],{bypass:true}),['bypass']);
 assert.deepEqual(await read(async()=>['unused']),['new']);
});
test('oversized public results are not retained and null remains cacheable',async()=>{
 const read=createPublicMetadataCache({maxBytes:4});let n=0;
 const large=async()=>{n++;return 'too long';};await read(large);await read(large);assert.equal(n,2);
 const small=createPublicMetadataCache();n=0;const empty=async()=>{n++;return null;};
 await small(empty);await small(empty);assert.equal(n,1);
});
test('five-minute display cache reduces repeated loads without timers and expires at its hard bound',async()=>{
 let now=0,calls=0;const read=createPublicMetadataCache({ttlMs:300000,clock:()=>now});
 const loader=async()=>{calls++;return {title:'public'};};
 for(let i=0;i<10;i++){now=i*30000;await read(loader);}
 assert.equal(calls,1);now=300000;await read(loader);assert.equal(calls,2);
 for(const file of ['lib/public-shell-data.ts','lib/site.ts'])assert.match(fs.readFileSync(file,'utf8'),/ttlMs: 300000/);
 assert.doesNotMatch(fs.readFileSync('lib/public-metadata-cache.cjs','utf8'),/setInterval|setTimeout/);
});
test('integration only selects public display values and leaves auth/financial reads outside cache',()=>{
 const shell=fs.readFileSync('lib/public-shell-data.ts','utf8');
 assert.match(shell,/import "server-only"/);assert.match(shell,/select: \{ text: true \}/);
 assert.match(shell,/select: \{ slug: true, title: true \}/);
 assert.doesNotMatch(shell,/db\.(user|wallet|question|setting|attempt)|unstable_cache/);
 const layout=fs.readFileSync('app/layout.tsx','utf8');assert.match(layout,/auth\(\)\.then/);assert.match(layout,/publicNotice\(\)/);
 const site=fs.readFileSync('lib/site.ts','utf8');assert.match(site,/PREFIXES.map/);assert.match(site,/PUBLIC_METADATA_CACHE === "off"/);
 assert.match(fs.readFileSync('scripts/database-size-audit.cjs','utf8'),/pg_stat_activity/);
});

test('recurring refresh only dispatches the existing protected target operator',()=>{
 const y=fs.readFileSync('.github/workflows/neon-read-refresh.yml','utf8');
 const operator=fs.readFileSync('scripts/neon-refresh-dispatch.cjs','utf8');
 assert.match(y,/cron: '17 2,14 \* \* \*'/);assert.match(y,/scripts\/neon-refresh-dispatch.cjs/);
 assert.match(operator,/BRANCH='arena\/25610643-proshnobook-com'/);
 assert.match(operator,/workflow_id:'site-data-backup.yml',ref:BRANCH/);
 assert.match(operator,/neon_rollout_action:'refresh'/);
 for(const source of [y,operator.split('\n').filter(line=>!line.trim().startsWith('//')).join('\n')])assert.doesNotMatch(source,/secrets\.|DATABASE_URL|read_only_audit|psql|pg_dump/);
});
