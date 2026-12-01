#!/usr/bin/env node
// Narrow additive repair for two existing Prisma models. No app rows or existing
// table grants are read/rewritten. A failed compatibility check rolls back ALL DDL.
const {spawnSync}=require('node:child_process');
const {databaseEnv}=require('./site-data-backup.cjs');
const SQL=`BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
SELECT pg_advisory_xact_lock(706214389);
DO $repair$
BEGIN
 IF to_regclass('public."ModelTestStart"') IS NULL THEN
  CREATE TABLE public."ModelTestStart" (
   "testId" TEXT NOT NULL, "userId" TEXT NOT NULL,
   "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   CONSTRAINT "ModelTestStart_pkey" PRIMARY KEY ("testId","userId")
  );
  ALTER TABLE public."ModelTestStart" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public."ModelTestStart" FROM PUBLIC;
 END IF;
 IF to_regclass('public."ApiUsage"') IS NULL THEN
  CREATE TABLE public."ApiUsage" (
   "key" TEXT NOT NULL, "count" INTEGER NOT NULL DEFAULT 1,
   "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("key")
  );
  ALTER TABLE public."ApiUsage" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public."ApiUsage" FROM PUBLIC;
 END IF;
END $repair$;
DO $validate$
DECLARE t text; expected jsonb; actual jsonb; pk text[]; defaults jsonb;
BEGIN
 FOREACH t IN ARRAY ARRAY['ModelTestStart','ApiUsage'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname=t AND c.relkind='r' AND NOT c.relforcerowsecurity
   AND pg_get_userbyid(c.relowner)=current_user) THEN RAISE EXCEPTION 'RUNTIME_SCHEMA_OWNER_OR_KIND_MISMATCH'; END IF;
  SELECT jsonb_object_agg(a.attname,format_type(a.atttypid,a.atttypmod)||CASE WHEN a.attnotnull THEN ':required' ELSE ':nullable' END)
   INTO actual FROM pg_attribute a WHERE a.attrelid=format('public.%I',t)::regclass AND a.attnum>0 AND NOT a.attisdropped;
  expected=CASE WHEN t='ModelTestStart' THEN '{"testId":"text:required","userId":"text:required","startedAt":"timestamp(3) without time zone:required"}'::jsonb
   ELSE '{"key":"text:required","count":"integer:required","createdAt":"timestamp(3) without time zone:required"}'::jsonb END;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'RUNTIME_SCHEMA_COLUMNS_MISMATCH'; END IF;
  SELECT array_agg(a.attname::text ORDER BY k.ordinality) INTO pk FROM pg_index i
   CROSS JOIN LATERAL unnest(i.indkey::smallint[]) WITH ORDINALITY k(num,ordinality)
   JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
   WHERE i.indrelid=format('public.%I',t)::regclass AND i.indisprimary AND i.indisvalid AND i.indpred IS NULL;
  IF pk IS DISTINCT FROM (CASE WHEN t='ModelTestStart' THEN ARRAY['testId','userId'] ELSE ARRAY['key'] END)
   THEN RAISE EXCEPTION 'RUNTIME_SCHEMA_PRIMARY_KEY_MISMATCH'; END IF;
  SELECT jsonb_object_agg(a.attname,pg_get_expr(d.adbin,d.adrelid)) INTO defaults FROM pg_attrdef d
   JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE d.adrelid=format('public.%I',t)::regclass;
  IF t='ApiUsage' AND defaults->>'count' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'RUNTIME_SCHEMA_DEFAULT_MISMATCH'; END IF;
  IF COALESCE(defaults->>CASE WHEN t='ApiUsage' THEN 'createdAt' ELSE 'startedAt' END,'') NOT IN ('CURRENT_TIMESTAMP','now()','transaction_timestamp()') THEN RAISE EXCEPTION 'RUNTIME_SCHEMA_DEFAULT_MISMATCH'; END IF;
 END LOOP;
END $validate$;
COMMIT;`;
function allowed(env){return env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='saifulsirictdev/Proshnobook_com'&&env.GITHUB_REF==='refs/heads/arena/25610643-proshnobook-com'&&env.RUNTIME_SCHEMA_APPROVED==='1'&&/^\d+$/.test(env.VERIFIED_BACKUP_RUN_ID||'');}
function deploy(env=process.env,run=spawnSync){
 if(!allowed(env))return {ok:false,code:'RUNTIME_SCHEMA_GATE_REQUIRED'};
 try{
  const pg={...databaseEnv(env.DATABASE_URL),PGOPTIONS:'-c default_transaction_read_only=off'};
  const result=run('docker',['run','--rm','-i',...Object.keys(pg).flatMap(k=>['-e',k]),'postgres:18','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1'],{
   env:{...env,...pg},input:SQL,encoding:'utf8',timeout:180000,maxBuffer:128*1024});
  if(result.error||result.status!==0)return {ok:false,code:'RUNTIME_SCHEMA_TRANSACTION_FAILED_NO_RAW_ERRORS'};
  return {ok:true,code:'RUNTIME_SCHEMA_VERIFIED',tables:['ModelTestStart','ApiUsage'],existingRowsChanged:false,backupRunId:env.VERIFIED_BACKUP_RUN_ID};
 }catch{return {ok:false,code:'RUNTIME_SCHEMA_CONFIGURATION_FAILED'};}
}
module.exports={SQL,allowed,deploy};
if(require.main===module){const report=deploy();console.log(`::${report.ok?'notice':'error'} title=Runtime schema::${JSON.stringify(report)}`);if(!report.ok)process.exitCode=1;}
