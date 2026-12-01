// Aggregate metadata only. No dumps, application rows, migrations or data writes.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const SQL = `BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SELECT json_build_object(
  'databaseBytes', pg_database_size(current_database()),
  'tables', (SELECT COALESCE(json_agg(t), '[]'::json) FROM (
    SELECT relname AS name, n_live_tup AS estimated_rows,
      pg_total_relation_size(relid) AS total_bytes,
      pg_relation_size(relid) AS heap_bytes,
      pg_indexes_size(relid) AS index_bytes,
      seq_scan, seq_tup_read, idx_scan, n_tup_ins, n_tup_upd, n_tup_del
    FROM pg_stat_user_tables WHERE schemaname = 'public'
    ORDER BY pg_total_relation_size(relid) DESC LIMIT 20
  ) t),
  'schema', (SELECT COALESCE(json_agg(s), '[]'::json) FROM (
    SELECT c.relname AS name, c.relrowsecurity AS rls,
      (SELECT json_agg(json_build_object('name',a.attname,'type',t.typname,'notNull',a.attnotnull) ORDER BY a.attnum)
       FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid
       WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
      (SELECT COALESCE(json_agg(json_build_object('primary',i.indisprimary,'unique',i.indisunique,'valid',i.indisvalid,
         'partial',i.indpred IS NOT NULL,'columns',(SELECT json_agg(a.attname ORDER BY k.ordinality)
         FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(num,ordinality)
         LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.num))), '[]'::json)
       FROM pg_index i WHERE i.indrelid=c.oid) AS indexes
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname LIMIT 100
  ) s),
  'connections', (SELECT json_build_object(
    'total',count(*),'active',count(*) FILTER (WHERE state='active'),
    'idle',count(*) FILTER (WHERE state='idle'),
    'idleInTransaction',count(*) FILTER (WHERE state LIKE 'idle in transaction%'),
    'oldestActiveSeconds',max(EXTRACT(EPOCH FROM CURRENT_TIMESTAMP-query_start)) FILTER (WHERE state='active'),
    'waitingOnLock',count(*) FILTER (WHERE wait_event_type='Lock'))
    FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()),
  'publicTableCount', (SELECT count(*) FROM pg_stat_user_tables WHERE schemaname = 'public'),
  'cumulativeStats', (SELECT json_build_object('since', stats_reset,
    'transactionsCommitted', xact_commit, 'transactionsRolledBack', xact_rollback,
    'tuplesReturned', tup_returned, 'tuplesFetched', tup_fetched,
    'cacheBlocksHit', blks_hit, 'diskBlocksRead', blks_read)
    FROM pg_stat_database WHERE datname = current_database())
);
ROLLBACK;`;
// Never return stderr, matches, hostnames or credentials: fixed operator codes only.
function failureCode(result) {
  if (result.error?.code === 'ENOENT') return 'PSQL_UNAVAILABLE';
  if (result.error?.code === 'ETIMEDOUT') return 'CONNECTION_OR_QUERY_TIMEOUT';
  const text = String(result.stderr || '');
  const patterns = [
    [/quota|data transfer|allowance|usage limit|compute.*limit|limit.*exceeded|exceeded.*limit/i, 'DATABASE_PROVIDER_QUOTA_OR_LIMIT'],
    [/must install.*postgresql-client|no suitable cluster|pg_wrapper/i, 'PSQL_CLIENT_NOT_CONFIGURED'],
    [/password authentication failed|authentication failed|no password supplied|password is missing|authentication method/i, 'DATABASE_AUTHENTICATION_FAILED'],
    [/endpoint ID is not specified|invalid endpoint|endpoint.*(suspend|inactive)|project.*(disabled|suspend|inactive)|could not connect to compute/i, 'DATABASE_ENDPOINT_UNAVAILABLE'],
    [/could not translate host name|name or service not known|temporary failure in name resolution/i, 'DATABASE_HOSTNAME_RESOLUTION_FAILED'],
    [/invalid URI query parameter|invalid connection option|invalid percent-encoded token|missing .* in URI|invalid integer value/i, 'DATABASE_CONNECTION_OPTIONS_INVALID'],
    [/endpoint.*(not found|disabled)|compute.*(not found|disabled)/i, 'DATABASE_ENDPOINT_UNAVAILABLE'],
    [/database .* does not exist/i, 'DATABASE_NAME_NOT_FOUND'],
    [/role .* does not exist/i, 'DATABASE_ROLE_NOT_FOUND'],
    [/permission denied/i, 'DATABASE_READ_PERMISSION_DENIED'],
    [/timeout expired|connection timed out|canceling statement due to statement timeout/i, 'CONNECTION_OR_QUERY_TIMEOUT'],
    [/SSL|TLS|certificate/i, 'DATABASE_TLS_CONNECTION_FAILED'],
    [/connection refused|network is unreachable|no route to host/i, 'DATABASE_NETWORK_CONNECTION_FAILED'],
    [/unsupported startup parameter|options.*not supported/i, 'DATABASE_STARTUP_OPTIONS_UNSUPPORTED'],
  ];
  return patterns.find(([pattern]) => pattern.test(text))?.[1] || 'READ_ONLY_QUERY_FAILED';
}
function audit(env = process.env, run = spawnSync) {
  if (!env.DATABASE_URL) return { ok: false, code: 'DATABASE_URL_MISSING' };
  try {
    const u = new URL(env.DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(u.protocol)) return { ok: false, code: 'DATABASE_URL_INVALID' };
    // libpq expands a URI supplied via explicit dbname, not reliably one
    // inherited only as PGDATABASE. Parse to separate environment fields so
    // psql cannot accidentally fall back to the runner's local Unix socket.
    // Credentials remain OUT of argv/logs. Prisma-only URI options never reach libpq.
    const pg = {
      PGHOST: u.hostname.endsWith('.neon.tech') ? u.hostname.replace(/^([a-z0-9-]+)-pooler\./,'$1.') : u.hostname, PGPORT: u.port || '5432',
      PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
      PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password),
      PGSSLMODE: ['verify-ca','verify-full'].includes(u.searchParams.get('sslmode')) ? u.searchParams.get('sslmode') : 'require',
      ...(['require','prefer','disable'].includes(u.searchParams.get('channel_binding')) ? {PGCHANNELBINDING:u.searchParams.get('channel_binding')} : {}),
    };
    if (!pg.PGHOST || !pg.PGDATABASE || !pg.PGUSER || !pg.PGPASSWORD) return { ok: false, code: 'DATABASE_URL_INCOMPLETE' };
    const result = run('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', SQL], {
      env: { ...env, ...pg, PGCONNECT_TIMEOUT: '10',
        PGOPTIONS: '-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=2000',
        PGAPPNAME: 'proshnobook-readonly-size-audit' },
      encoding: 'utf8', timeout: 30000, maxBuffer: 128 * 1024,
    });
    if (result.error || result.status !== 0) return { ok: false, code: failureCode(result) };
    const metrics = JSON.parse(result.stdout.trim());
    return { ok: true, measuredAt: new Date().toISOString(), metrics,
      notes: ['Table row counts are estimates, not exact counts.',
        'Counters are cumulative since stats reset, NOT monthly network usage.',
        'Provider billing/egress usage and current limits require the provider dashboard.',
        'No application rows or database connection details were exported.'] };
  } catch { return { ok: false, code: 'AUDIT_FAILED' }; }
}
module.exports = { SQL, audit };
if (require.main === module) {
  const report = audit();
  const output = process.env.DATABASE_AUDIT_OUTPUT;
  if (output) { fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
  console.log(JSON.stringify(report));
  // Surface ONLY the same aggregate report through the Checks API; raw runner
  // logs/artifact downloads may be unavailable to restricted audit clients.
  if (process.env.GITHUB_ACTIONS === 'true') {
    // Checks annotations are size-limited; full twenty-table report stays in artifact.
    const noticeReport = report.ok ? { ...report, metrics: { ...report.metrics, schema: undefined, tables: report.metrics.tables?.slice(0, 5) }, annotationTableLimit: 5 } : report;
    const message = JSON.stringify(noticeReport).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log(`::${report.ok ? 'notice' : 'error'} title=Read-only database metadata audit::${message}`);
    const schema=report.metrics?.schema || [];
    // GitHub limits notices per step. Emit complete names once, then only
    // bounded operationally relevant details; full catalog stays in artifact.
    if(report.ok) console.log('::notice title=Database schema inventory::'+JSON.stringify({tables:schema.map(t=>t.name),limit:100,truncated:schema.length===100}));
    for (const table of schema.filter(t=>['Question','Setting','User','ModelTestStart','ApiUsage'].includes(t.name))) {
      const safe = JSON.stringify(table).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
      if (Buffer.byteLength(safe) < 3800) console.log(`::notice title=Database schema catalog::${safe}`);
    }
  }
  if (!report.ok) process.exitCode = 1;
}
