// One-shot Preview BUILD diagnostic. Never imported by the website or an HTTP handler.
// No application rows, credentials, raw driver errors, schema writes or migrations.
const fs = require('node:fs');
const path = require('node:path');
const BRANCH = 'arena/25610643-proshnobook-com';

async function probe(env = process.env, createClient) {
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== BRANCH)
    return { ok: false, code: 'PREVIEW_BRANCH_REQUIRED' };
  if (!env.QUESTION_DATABASE_URL) return { ok: false, code: 'QUESTION_DATABASE_URL_MISSING' };
  let url;
  try {
    url = new URL(env.QUESTION_DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.password)
      return { ok: false, code: 'QUESTION_DATABASE_URL_INVALID' };
    if (env.DATABASE_URL && env.DATABASE_URL === env.QUESTION_DATABASE_URL)
      return { ok: false, code: 'SEPARATE_DATABASE_REQUIRED' };
    // Bound both pool acquisition and database connection establishment.
    url.searchParams.set('connection_limit', '1');
    url.searchParams.set('connect_timeout', '10');
    url.searchParams.set('pool_timeout', '10');
  } catch { return { ok: false, code: 'QUESTION_DATABASE_URL_INVALID' }; }
  let client;
  try {
    const make = createClient ?? (options => new (require('@prisma/client').PrismaClient)(options));
    client = make({ datasourceUrl: url.toString(), log: [] });
    const metrics = await client.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await tx.$executeRaw`SET LOCAL statement_timeout = '8s'`;
      await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`;
      const [row] = await tx.$queryRaw`SELECT
        1::int AS ping,
        current_setting('transaction_read_only') AS read_only,
        (to_regclass('public."Question"') IS NOT NULL) AS question_table_present`;
      if (row?.ping !== 1 || row.read_only !== 'on') throw new Error('probe validation');
      return { connection: true, readOnly: true, questionTablePresent: row.question_table_present === true };
    }, { maxWait: 10000, timeout: 12000 });
    return { ok: true, code: 'READ_ONLY_CONNECTION_OK', ...metrics };
  } catch {
    // Deliberately do not output driver error messages: they may include credentials/hosts.
    return { ok: false, code: 'READ_ONLY_CONNECTION_FAILED' };
  } finally {
    if (client) await client.$disconnect().catch(() => {});
  }
}
module.exports = { probe, BRANCH };
if (require.main === module) {
  probe().then(report => {
    const safe = JSON.stringify(report);
    console.log(`QUESTION_DATABASE_PROBE ${safe}`);
    // Output contains only allowlisted booleans/status codes. No server or query endpoint.
    if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === BRANCH) {
      const dir = path.join(process.cwd(), '.database-probe-output');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><meta name="robots" content="noindex,nofollow"><title>Database connection check</title><pre>' + safe + '</pre>');
    }
    if (!report.ok) process.exitCode = 1;
  }).catch(() => { console.log('QUESTION_DATABASE_PROBE {"ok":false,"code":"PROBE_FAILED"}'); process.exitCode = 1; });
}
