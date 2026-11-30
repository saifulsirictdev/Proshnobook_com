// Restore only into a newly created, network-isolated local Docker container.
// No destination URL is accepted. Production credentials never reach Docker.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const SUMMARY_SQL = `BEGIN READ ONLY;
SET LOCAL statement_timeout = '60s';
SELECT json_build_object(
  'restoredPublicTables', count(*),
  'restoredRows', coalesce(sum(((xpath('/row/n/text()', query_to_xml(
    format('SELECT count(*) AS n FROM %I.%I', schemaname, tablename),
    false, true, '')))[1]::text)::numeric), 0)
) FROM pg_catalog.pg_tables WHERE schemaname = 'public';
ROLLBACK;`;
function docker(args, { allowFailure = false } = {}) {
  // Do not pass the parent process's DATABASE_URL, PGPASSWORD, or backup key.
  const env = Object.fromEntries(['PATH','HOME','TMPDIR','SystemRoot'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  const r = spawnSync('docker', ['--context', 'default', ...args], {
    env, stdio: ['ignore','pipe','pipe'], timeout: 900000, maxBuffer: 1024*1024,
  });
  if (r.error || r.status !== 0) {
    if (allowFailure) return null;
    throw Error('ISOLATED_RESTORE_SUBPROCESS_FAILED');
  }
  return r.stdout.toString();
}
async function restoreDump(dumpPath, { run = docker, wait = delay } = {}) {
  const file = path.resolve(dumpPath);
  if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink() || !fs.statSync(file).size || file.includes(',')) throw Error('INVALID_DUMP_FILE');
  const name = `proshnobook-restore-${crypto.randomBytes(12).toString('hex')}`;
  try {
    run(['run','--detach','--name',name,'--network','none',
      '--memory','1g','--cpus','2','--pids-limit','256',
      '--mount',`type=bind,source=${file},target=/backup/database.dump,readonly`,
      '-e','POSTGRES_HOST_AUTH_METHOD=trust','-e','POSTGRES_DB=restore_check',
      'postgres:18']);
    let ready = false;
    for (let i=0; i<60; i++) {
      if (run(['exec',name,'pg_isready','-U','postgres','-d','restore_check'],{allowFailure:true}) !== null) { ready=true; break; }
      await wait(1000);
    }
    if (!ready) throw Error('ISOLATED_RESTORE_STARTUP_TIMEOUT');
    run(['exec',name,'pg_restore','--exit-on-error','--single-transaction',
      '--no-owner','--no-privileges','--username=postgres','--dbname=restore_check','/backup/database.dump']);
    const raw = run(['exec',name,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1',
      '-U','postgres','-d','restore_check','-c',SUMMARY_SQL]);
    const summary = JSON.parse(raw.trim());
    if (!Number.isSafeInteger(summary.restoredPublicTables) || summary.restoredPublicTables < 1 || !Number.isSafeInteger(summary.restoredRows) || summary.restoredRows < 0) throw Error('INVALID_RESTORE_SUMMARY');
    return { ...summary, isolatedRestorePassed: true, destination: 'disposable-network-none-docker', applicationRecoveryTested: false };
  } finally {
    // Mandatory cleanup; a failure here also prevents a success receipt.
    run(['rm','--force','--volumes',name]);
  }
}
module.exports = { restoreDump, SUMMARY_SQL, docker };
