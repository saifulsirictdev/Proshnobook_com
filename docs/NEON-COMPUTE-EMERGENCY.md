# Canonical Neon compute warning: safe response

The owner supplied an email showing QuestionMaker at 80.1 / 100 monthly CU-hours.
This is an email snapshot, NOT a current provider usage reading or evidence of
when the billing cycle resets. SQL storage size does not measure CU-hours.

## Evidence and backup

- Read-only metadata audit 46464816054 succeeded: canonical database 84,140,032
  bytes; 23 public tables; estimated Question rows 32,141 and Setting rows 3,418.
  Cumulative SQL counters cannot attribute monthly compute or predict exhaustion.
- Fresh encrypted backup + isolated disposable restore run **46464941496**,
  job **142010960382**, SUCCESS before emergency code changes were published.
  GitHub artifact **15400607276**, compressed artifact size 320,334,222 bytes,
  expires at provider-reported 2026-12-07T16:42:56Z. This is the artifact size,
  not the inner encrypted archive checksum. No new Drive upload is claimed.
  Prior independently verified private Drive backup remains available.
- The scheduled public health probe does not query the DB. AI worker is manual
  only. Neither was disabled as a speculative fix. No active traffic blocked.
- No Production connection, project compute setting, source data/schema,
  financial/auth paths or new read-model flags were changed.

## Prepared mitigation (requires deployment)

Public shell settings, active notice TEXT and footer page title/slug lists use
separate lazy process-memory caches: 30-second TTL, 128 KiB per cache, concurrent
miss coalescing, cloned JSON, no timer/polling and no stale-on-error after expiry.
Failed queries are not cached. PUBLIC_METADATA_CACHE=off bypasses these caches.
Admin changes to these public display fields may take 30 seconds per process to
appear. Request authentication is still evaluated separately on every request.
No balances, roles, sessions, entitlements, question payloads, PDF URLs, private
records, library records or payment data enter this cache. Cold serverless
instances do not share it. This reduces repeated public metadata queries only;
it is not evidence of CU-hours or cost saved until deployed and measured.

Enhanced metadata-only audit reports cumulative per-table scan/write counters
and aggregate connection states/oldest active age. It exports no query text,
usernames, client addresses, endpoints, passwords or application rows; transaction
is READ ONLY, timed, rolled back. No pg_stat reset, termination or index DDL.

## Immediate operator checks in Neon console

Use the canonical project's current Usage/Compute dashboard, not email age:
1. Verify current remaining CU-hours and actual reset date/time.
2. Inspect minimum/maximum compute and autosuspend setting. If suitable for actual
   load, use the smallest supported minimum and bounded autoscaling; enable normal
   scale-to-zero. Reducing maximum compute can increase latency; do not blindly
   change it during active exams/payments. No provider settings changed here.
3. Inspect monitoring for long-active queries and unexpected connections. Identify
   owner before terminating anything. This agent has no configured Neon control-
   plane connector/API access; SQL cannot change provider billing settings.
4. If continuity is immediately at risk, a deliberate plan upgrade may be safer
   than relocating a financial database. No paid upgrade was purchased here.

## Fourth-project contingency — not executed

A fourth project is NOT a storage-only copy or a safe URL-only swap. It does not
refund the original project's consumed quota or pool project allowances. Confirm
provider terms and effective account limits; do not treat project creation as a
substitute for sustained capacity planning.

If the owner chooses canonical relocation, create a separate candidate in the
intended region and save its connection securely as
NEON_CANONICAL_CANDIDATE_DATABASE_URL in GitHub Actions (and only the appropriate
restricted deployment environment). Never paste passwords/URLs into chat.

Required order:
- Preserve old database and independent encrypted backups. Check candidate is
  genuinely separate and empty, with sufficient capacity and supported extensions.
- Full-schema/full-data restore into candidate, including auth/users, wallets,
  ledger, recharge, entitlements, private drafts, original questions, Settings,
  exams/results, locks, constraints, indexes, defaults and sequences. The existing
  approved-question read-model copy is NOT a complete canonical migration.
- Verify counts/IDs/Unicode/JSON/checksums, constraints, sequence/default behavior,
  permissions and financial invariants. Use disposable/authenticated Preview for
  sign-in, paid/private access and transactional regression checks.
- Announce and enforce a short write freeze covering app, webhooks, cron/jobs and
  all administrators; drain in-flight writes; take FINAL backup/sync and verify.
  Without verified write freeze or a tested replication handoff, STOP.
- Switch server-only canonical connection in a controlled deployment; check
  login/read/write/ledger and callback behavior before reopening writes. Exactly
  ONE database may be financial authority. Never run dual writable authorities.
- After reopening writes, rollback MUST preserve/reconcile all new writes; simply
  restoring the old URL would lose transactions. Keep old DB intact, not writable
  by old deployments. No project deletion or reverse copy was authorized/executed.

## Known unrelated test limitation

The broader current-site-identity test expects an About-page /marketplace link
that is absent in the committed baseline. That unrelated test was not weakened
or changed. Cache-specific, audit, footer and brand tests are run separately.


## Implementation verification

Emergency application commit **3bd75aa999677f43d45bf9f98855796a101df8e3**:
local TypeScript check passed; 18/18 targeted cache/audit/footer/brand tests passed.
CI validation **46465641204**, job **142013561148**, SUCCESS, including actual
live read-model parity (source read-only), focused tests, full build without live
credentials and built-app HTTP smoke. These are NOT authenticated production
transaction tests. Incidental Vercel Preview was canceled; no live cache saving
is claimed. Production continues using its prior deployment.

Enhanced audit **46465631850** succeeded. Its original Checks annotation exceeded
the provider's message-size limit; the full JSON artifact exists but could not be
downloaded through this sandbox's outbound restriction. Subsequent summaries cap
tables at five while retaining all twenty in the full artifact, avoiding invalid
truncated JSON. Do not infer connection metrics from the truncated first notice.

## Latest controlled activation

Last verified Production is **dpl_FYpWJ3ZwKaiiMMRKiAzhuhvbXEXe** /
**c734fb53c36a94fae83dbba6f82c55e5a76c861d**, READY/PROMOTED with both read modes
and the public metadata cache enabled. PR 38 was merged; workflow 435995287 is
active on main. Manual dispatcher 46477406706 and child refresh 46477425034 both
succeeded. A cron-fired execution has not been observed. Retain operator branch
`arena/25610643-proshnobook-com`, which the dispatcher references.

See NEON-THREE-PROJECT-ROLLOUT.md for evidence, schedule and rollback, and
REMAINING-RELEASE-WORK.md for regression status. This cleanup is not a new
production deployment. Broad suite failures, authenticated production target-hit,
private access, fallback/outage/load, current quota/locality and measured CU-hour
savings remain unverified. No compute saving is claimed. Stale copies safely
revert to canonical at 24 hours; all auth/finance/writes remain canonical.
