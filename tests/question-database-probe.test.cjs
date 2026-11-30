const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {probe, BRANCH} = require('../scripts/question-database-probe.cjs');
const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: BRANCH,
  QUESTION_DATABASE_URL: 'postgresql://test:private-value@database.invalid/stock?sslmode=require' };
function fake({fail=false,readonly='on'}={}) {
  const calls=[];let disconnected=0;
  const make=options=>{
    assert.deepEqual(options.log,[]);
    assert.match(options.datasourceUrl,/connection_limit=1/);
    return {$transaction:async(fn,opts)=>{
      assert.equal(opts.timeout,12000);
      return fn({$executeRaw:async strings=>{calls.push(strings.join(''));},$queryRaw:async strings=>{
        calls.push(strings.join(''));if(fail)throw Error(env.QUESTION_DATABASE_URL);
        return [{ping:1,read_only:readonly,question_table_present:false}];
      }});
    },$disconnect:async()=>{disconnected++;}};
  };
  return {make,calls,disconnected:()=>disconnected};
}
test('only approved Preview branch can connect, production never instantiates a client',async()=>{
  const never=()=>{throw Error('must not instantiate');};
  for(const overrides of [{VERCEL_ENV:'production'},{VERCEL_ENV:undefined},{VERCEL_GIT_COMMIT_REF:'main'}])
    assert.deepEqual(await probe({...env,...overrides},never),{ok:false,code:'PREVIEW_BRANCH_REQUIRED'});
});
test('missing, malformed and accidentally reused connections fail closed',async()=>{
  assert.equal((await probe({...env,QUESTION_DATABASE_URL:''})).code,'QUESTION_DATABASE_URL_MISSING');
  for(const value of ['private-value','https://host.invalid','postgresql://host.invalid/db'])
    assert.equal((await probe({...env,QUESTION_DATABASE_URL:value})).code,'QUESTION_DATABASE_URL_INVALID');
  assert.equal((await probe({...env,DATABASE_URL:env.QUESTION_DATABASE_URL})).code,'SEPARATE_DATABASE_REQUIRED');
});
test('probe explicitly uses read-only transaction and only constant/catalog SELECT; cleans up',async()=>{
  const f=fake();const result=await probe(env,f.make);
  assert.deepEqual(result,{ok:true,code:'READ_ONLY_CONNECTION_OK',connection:true,readOnly:true,questionTablePresent:false});
  assert.equal(f.calls[0],'SET TRANSACTION READ ONLY');
  assert.match(f.calls[1],/statement_timeout/);
  assert.match(f.calls[3],/to_regclass/);
  assert.doesNotMatch(f.calls.join(' '),/\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY)\b/i);
  assert.doesNotMatch(f.calls[3],/\bFROM\b/i);
  assert.equal(f.disconnected(),1);
});
test('raw errors and non-readonly results never leak connection details',async()=>{
  for(const options of [{fail:true},{readonly:'off'}]) {
    const f=fake(options);const result=await probe(env,f.make);
    assert.deepEqual(result,{ok:false,code:'READ_ONLY_CONNECTION_FAILED'});
    assert.ok(!JSON.stringify(result).includes('private-value'));assert.equal(f.disconnected(),1);
  }
});
test('existing production client remains unchanged and no application route imports diagnostic',()=>{
  const db=fs.readFileSync('lib/db.ts','utf8');
  assert.doesNotMatch(db,/QUESTION_DATABASE_URL|question-database-probe/);
  assert.match(db,/new PrismaClient\(\)/);
});
