const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {SQL,audit}=require('../scripts/database-size-audit.cjs');
test('audit is metadata-only in an explicitly read-only timed transaction',()=>{
  assert.match(SQL,/BEGIN READ ONLY/);assert.match(SQL,/ROLLBACK/);
  assert.match(SQL,/statement_timeout = '15s'/);assert.match(SQL,/lock_timeout = '2s'/);
  assert.match(SQL,/pg_database_size/);assert.match(SQL,/seq_tup_read/);assert.match(SQL,/pg_stat_activity/);assert.doesNotMatch(SQL,/query\s*,|client_addr|usename|application_name/);assert.match(SQL,/LIMIT 20/);
  assert.doesNotMatch(SQL,/\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY|VACUUM|ANALYZE)\b/i);
  assert.doesNotMatch(SQL,/FROM "?(Question|User|Setting|Wallet)/);
});
test('credentials stay out of subprocess arguments and returned report',()=>{
  let called=0;
  const result=audit({DATABASE_URL:'postgresql://user:private-password@example.invalid/db?schema=public&connection_limit=1'},(cmd,args,opts)=>{
    called++;assert.equal(cmd,'psql');assert.ok(!args.join(' ').includes('private-password'));
    assert.match(opts.env.PGOPTIONS,/default_transaction_read_only=on/);
    assert.equal(opts.timeout,30000);
    assert.equal(opts.env.PGDATABASE,'db');assert.equal(opts.env.PGHOST,'example.invalid');
    assert.equal(opts.env.PGUSER,'user');assert.equal(opts.env.PGPASSWORD,'private-password');
    assert.equal(opts.env.PGSSLMODE,'require');assert.ok(!opts.env.PGDATABASE.includes('://'));
    return {status:0,stdout:JSON.stringify({databaseBytes:123,tables:[]})};
  });
  assert.equal(called,1);assert.equal(result.ok,true);assert.equal(result.metrics.databaseBytes,123);
  assert.ok(!JSON.stringify(result).includes('private-password'));
});
test('missing connection fails before invoking any process',()=>{
  assert.deepEqual(audit({},()=>{throw Error('must not run')}),{ok:false,code:'DATABASE_URL_MISSING'});
});
test('connection failures never leak stderr or credentials',()=>{
  const result=audit({DATABASE_URL:'postgresql://user:secret@example.invalid/db'},()=>({status:2,stderr:'secret'}));
  assert.deepEqual(result,{ok:false,code:'READ_ONLY_QUERY_FAILED'});
});
test('workflow audit path skips database dump and default backup remains opt-in manual',()=>{
  const y=fs.readFileSync('.github/workflows/site-data-backup.yml','utf8');
  for (const name of ['audit','backup']) {
    const guard=y.split(`  ${name}:\n`)[1].split('\n')[0];
    for (const other of ['question_read_model_sync','question_read_model_inspect','neon_targets_inspect','neon_targets_rollout','restore_smoke_test']) assert.ok(guard.includes(`inputs.${other} != true`));
    assert.ok(guard.includes(`inputs.read_only_audit ${name==='audit'?'==':'!='} true`));
  }
  assert.match(y,/default: false/);assert.doesNotMatch(y,/schedule:|push:/);
});
test('connection diagnostics expose fixed codes only, not stderr/user/host/password fragments',()=>{
 const cases=[
  ['private endpoint has exceeded the data transfer quota','DATABASE_PROVIDER_QUOTA_OR_LIMIT'],
  ['Error: You must install at least one postgresql-client-version package','PSQL_CLIENT_NOT_CONFIGURED'],
  ['Endpoint ID is not specified; private-host','DATABASE_ENDPOINT_UNAVAILABLE'],
  ['password authentication failed for user private-user','DATABASE_AUTHENTICATION_FAILED'],
  ['could not translate host name private-host: Name or service not known','DATABASE_HOSTNAME_RESOLUTION_FAILED'],
  ['invalid URI query parameter: private-option','DATABASE_CONNECTION_OPTIONS_INVALID'],
  ['endpoint private-endpoint not found','DATABASE_ENDPOINT_UNAVAILABLE'],
  ['database private-db does not exist','DATABASE_NAME_NOT_FOUND'],
  ['role private-user does not exist','DATABASE_ROLE_NOT_FOUND'],
  ['permission denied for relation private-table','DATABASE_READ_PERMISSION_DENIED'],
  ['connection timed out at private-host','CONNECTION_OR_QUERY_TIMEOUT'],
  ['SSL error: private-certificate','DATABASE_TLS_CONNECTION_FAILED'],
  ['connection refused by private-host','DATABASE_NETWORK_CONNECTION_FAILED'],
  ['unsupported startup parameter: private-option','DATABASE_STARTUP_OPTIONS_UNSUPPORTED'],
 ];
 for(const [stderr,code] of cases){
  const result=audit({DATABASE_URL:'postgresql://private-user:private-password@example.invalid/db'},()=>({status:2,stderr}));
  assert.deepEqual(result,{ok:false,code});assert.doesNotMatch(JSON.stringify(result),/private-|example\.invalid/);
 }
 assert.equal(audit({DATABASE_URL:'postgres://u:p@example.invalid/db'},()=>({status:null,error:{code:'ETIMEDOUT'}})).code,'CONNECTION_OR_QUERY_TIMEOUT');
});
test('libpq receives decoded independent connection fields, not URI-only PGDATABASE or shell quoting',()=>{
 const result=audit({DATABASE_URL:'postgresql://read%40user:p%40ss%3Aword@ep-fixture.neon.tech:5433/app%2Ddb?sslmode=verify-full&channel_binding=require&schema=public'},(cmd,args,{env})=>{
  assert.equal(env.PGHOST,'ep-fixture.neon.tech');assert.equal(env.PGPORT,'5433');assert.equal(env.PGDATABASE,'app-db');
  assert.equal(env.PGUSER,'read@user');assert.equal(env.PGPASSWORD,'p@ss:word');assert.equal(env.PGSSLMODE,'verify-full');assert.equal(env.PGCHANNELBINDING,'require');
  assert.doesNotMatch(args.join(' '),/p@ss|neon\.tech|postgresql:\/\//);
  return {status:0,stdout:'{"databaseBytes":1}'};
 });assert.equal(result.ok,true);
 assert.deepEqual(audit({DATABASE_URL:'postgresql://example.invalid/'},()=>{throw Error('must not connect');}),{ok:false,code:'DATABASE_URL_INCOMPLETE'});
});
test('Neon pooled URL maps only to the same endpoint direct host, never edits the configured secret',()=>{
 const raw='postgresql://u:p@ep-fixture-pooler.us-east-2.aws.neon.tech/app?sslmode=require';
 const env={DATABASE_URL:raw};audit(env,(cmd,args,{env:pg})=>{
  assert.equal(pg.PGHOST,'ep-fixture.us-east-2.aws.neon.tech');assert.equal(pg.PGDATABASE,'app');
  return {status:0,stdout:'{}'};
 });assert.equal(env.DATABASE_URL,raw);
});

test('Checks summary is bounded independently of the full twenty-table artifact',()=>{
 const script=fs.readFileSync('scripts/database-size-audit.cjs','utf8');
 assert.match(script,/tables: report.metrics.tables\?\.slice\(0, 5\)/);
 assert.match(script,/annotationTableLimit: 5/);
});
test('schema audit runs real catalog SQL without exposing rows/defaults/index predicates',async()=>{
 const {PGlite}=require('@electric-sql/pglite');const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE public."ApiUsage" (id text PRIMARY KEY, count integer NOT NULL DEFAULT 0); INSERT INTO public."ApiUsage" VALUES ('private-row',4);`);
  const results=await db.exec(SQL);const raw=results.flatMap(r=>r.rows||[]).find(r=>r.json_build_object)?.json_build_object;
  assert.ok(raw);const table=raw.schema.find(t=>t.name==='ApiUsage');assert.equal(table.columns.length,2);assert.equal(table.indexes[0].primary,true);assert.deepEqual(table.indexes[0].columns,['id']);
  assert.doesNotMatch(JSON.stringify(raw),/private-row/);assert.doesNotMatch(SQL,/pg_get_expr|pg_get_indexdef|adbin/);
 }finally{await db.close();}
});
