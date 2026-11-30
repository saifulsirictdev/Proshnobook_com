# Three Neon projects: protected staged rollout

## Authority and rollback

The user selected Neon for both new targets instead of Prisma Postgres and
Supabase. Old target credentials/resources are not deleted or modified.

- Canonical DATABASE_URL: users/auth, financial transactions, entitlements,
  exams/results, private drafts, original Question, editorial admin writes and
  view counters. No authority, source schema or source write path is migrated.
- NEON_QUESTION_DATABASE_URL: approved-question snapshot read model only.
- NEON_CONTENT_DATABASE_URL: public editorial copy only: all Category/Page/
  Testimonial records, published Post, active Notice. No drafts/inactive notices,
  Setting, credentials, private questions or financial records are copied.

All source capture/verification transactions explicitly set READ ONLY. Target
setup and publication are transactional but two targets are NOT a distributed
transaction. There are no automatic migrations/build-time operators or schedules.

Rollback is mode off: every new write still exists in the canonical DB. No reverse
migration of target-authoritative writes is needed. Do not delete canonical data.

## Backup gate

Verified encrypted original backup and isolated restore:
Actions run 46418699671; private Drive file 18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi.
The existing independently verified receipt is retained in the operator workspace.
The new operator requires this exact receipt reference; it does not itself
re-check the external Drive file on each run. Original source is never written.
A pre-change tracked source archive at a5ef8ff is also retained in the ignored
operator backup directory. This is not certification of full application recovery.

## Live results

- Read-only connections: run 46433536575, success.
- Protected setup: run 46436797447, success; 3 question tables, 5 editorial
  tables plus ContentReadState; RLS on and PUBLIC grants revoked, catalog verified.
- Initial copy: run 46438008027, success, exact commit 9f5b0e7:
  - Questions: 31,539, manifest SHA256
    37211ddcb0a0a7bb646023368b6a28fb56afc5dd3000927ef082349a0b6c2741
  - Category: 3, manifest SHA256
    25c6a39b2416cfbd6fe029fbfedba192e1d2db97e6174565ecd5df36d5f4c9e2
  - Published Post / Page / active Notice / Testimonial: 0 each at capture.
- Independent current-source verification: run 46438259560, success; counts
  and all manifests match the current canonical source, not just copy metadata.
- Earlier copy failed before publication: direct canonical endpoint normalization
  fixed source access; typed projection of advisory-lock result fixed Prisma's
  inability to deserialize PostgreSQL void. Failed target transactions rolled back.

## App read paths and fail-closed modes

Defaults are OFF. No Production release flag is configured by this change.

- NEON_QUESTION_READ_MODE=shadow|read selects the Neon question target (takes
  precedence over the older Prisma-specific config). Internal authenticated
  approved-stock AutoModel assembly only; consumption/payment checks unchanged.
- NEON_CONTENT_READ_MODE=shadow|read selects the content target for public blog,
  tag list, feed, popular tags, and public /p/[slug] pages. Admin/draft single-post
  reads and all mutation paths remain canonical. Category and other public
  consumers not listed here are not silently rerouted.
- Exact working-branch Preview only. Production additionally requires
  NEON_READ_MODELS_PRODUCTION_APPROVED=1, a separate release decision.
- Every read requires current canonical scoped IDs/full-content hashes before
  accepting target payloads. Unpublish/revoke/edit/delete invalidates old content
  immediately at source SELECT snapshot. Outage, stale/missing/corrupt target or
  snapshots older than 24h fall back to a fresh canonical read. Source failure
  never enables target-only serving. Shadow always returns canonical content.

No NEXT_PUBLIC secret and no new HTTP diagnostic endpoint exist.

## Manual operator

Use existing site-data-backup.yml on branch arena/25610643-proshnobook-com:

- neon_targets_inspect=true: connection/catalog only; takes precedence over rollout.
- neon_targets_rollout=true and neon_rollout_action=setup: empty-target protected
  setup, or verify already-prepared protected table inventory.
- action=copy: approved-question bounded snapshot publication and initial empty
  content copy with stable IDs and full JSONB checksums. Captures both sources
  before publication; no claim of cross-target atomicity.
- action=refresh: capture read-only sources, atomically replace each target's public
  content after verifying the old manifest and rejecting older captures. Question
  publication reuses an unchanged snapshot only after checking incoming and stored
  payload hashes; otherwise publishes a new head. Target-only retention preserves
  head plus at most one non-head rollback snapshot under the publication lock.
- action=verify: independent current-source and target checksums/counts.
- action=validate: actual TS adapters with real databases, limited scopes and
  comparative timing, target capacity gate, synthetic content transaction fixture
  rolled back, focused regression tests, full npm build and built-app HTTP smoke.
- All write/validation actions require verified_backup_drive_file_id above.
  All unrelated backup/audit/Prisma/synthetic-restore jobs are skipped.

Never rerun initial copy blindly: editorial initial copy refuses nonempty tables.
Use guarded manual refresh for later snapshots. Automated recurring sync, final
write coordination and authority transfer remain separate release decisions.
No scheduled copying was enabled to consume quota silently.

## Remaining release conditions

Adding a database is not itself an optimization. Current hash verification still
reads/hashes source content; it can increase source CPU and request latency.
Views changing on Post may invalidate a copy; canonical fallback is safe but can
make offloading ineffective. Do not claim source compute or Vercel usage reduced
without measurements. No production financial/auth concurrency certification.

Before Production: successful live adapter validation and app build, authenticated
Preview checkout/private/paid regression, realistic pressure/outage validation,
verified quota headroom and measured benefit, refreshed snapshot/final sync,
secure Production target secrets and explicit release flag. Preview currently
has new target secrets but historically lacked canonical auth/DB credentials;
these are not broadened or extracted by the operator. Ohio targets and iad1 app
runtime are both US regions, not a verified same-region deployment.

Local build attempt: npm run build was blocked by sandbox outbound restrictions
on binaries.prisma.sh. Direct next build compiled then was killed during type
checking under sandbox memory limits; generated tracked files were restored.
Neither attempt is reported as a passing full build. CI validation is the
independent full-build path; record its actual conclusion before claiming pass.

## Independent functional validation and release decision

Actions run **46439369849**, job **141919946950**, exact code commit
**2d475ee2f62b39446c59aaf0550a527248bed785**, SUCCESS (2m27s):

- Actual TS question adapter served 1,000 / 1,000 / 803 scoped approved rows
  from the NEW Neon target; all fields matched canonical data; zero fallbacks.
- Actual TS public content reader returned zero published posts and null for a
  nonexistent page, matching the source. Nonempty edit/unpublish/delete cases
  are tested with real isolated SQL, not claimed as live editorial data.
- Live content fixture roundtrip verified Unicode, arrays, foreign keys and
  rollback: zero synthetic rows retained in all five tables.
- Target database sizes: question 48,971,776 bytes; content 8,159,232 bytes.
  Both below the conservative 400 MiB storage gate. This does NOT verify monthly
  compute/egress quota or total account allowance.
- Focused CI regression suite: 22/22 passed.
- Exact command `npm run build`: PASSED in CI, with deliberately dummy DB/auth
  values rather than live credentials. No fake production authentication claim.
- Built Next app started and HTTP smoke passed: /, /blog, /feed.xml, /robots.txt,
  /login all 200; unauthenticated /dashboard 307 redirects to /login.
- Aggregate notices are retained in the ignored operator receipt directory.

**Production activation is withheld, not completed.** Functional success does
not equal a performance/security release approval. Measured adapter vs direct
canonical read timings (milliseconds) in that CI environment:

| Approved rows | New verified read path | Direct canonical read |
|---:|---:|---:|
| 1000 | 2195 | 715 |
| 1000 | 1168 | 399 |
| 803 | 1082 | 344 |

This is approximately 3x latency for these three samples, NOT a production
load benchmark. No evidence of source-compute savings was established. Extra
source hashing and sequential cross-DB reads can be counterproductive. Do not
turn on live modes or claim quotas/cost reduced from these results. All modes
remain default off and no Production target secrets or release flag were set.
Authenticated Vercel Preview, real paid/private checkout regression, pressure
and outage tests, durable bounded resync/retention, and demonstrated performance
benefit remain prerequisites, not silently waived by broad execution permission.


## Cache/refresh follow-up (supersedes the earlier latency result)

Code commit **4b1bbd820d24958d63556b476c6480eb918abd0e**:

- Guarded live refresh **46456697902**, job **141981579309**, SUCCESS.
  All 31,539 questions and 3 categories retained their original manifests.
  Question snapshot was verified/reused; no old target snapshots needed deletion.
  Source remained read-only; Production routing was unchanged.
- Live validation **46456920742**, job **141982335479**, SUCCESS, including
  focused regression tests, full `npm run build` and built-app HTTP smoke.
- Three scopes matched canonical content, zero fallbacks. Twelve mandatory
  canonical header/hash reads and three target reads across cold+three warm
  requests per scope demonstrate cache reuse without cached authorization.

| Rows | Cold adapter ms | Direct canonical ms | Warm median ms |
|---:|---:|---:|---:|
| 1000 | 900 | 228 | 47 |
| 1000 | 319 | 81 | 46 |
| 803 | 244 | 74 | 43 |

Warm latency passed the diagnostic 125% gate; cold reads remain slower. These
are small CI samples, not representative load, Vercel usage or cost savings.

The cache is server-process memory only: 8 MiB total, 2 MiB per entry, 64 entries,
30 seconds maximum and never beyond snapshot expiry. Values are cloned on read.
It is Neon-only and can be disabled with `NEON_QUESTION_CACHE=off`. Current scoped
canonical approval and full field revisions are still required on EVERY request;
source outage never permits target-only serving. Canonical header verification is
now one SELECT (no transaction setup roundtrips); its former transaction-local
8-second timeout does not apply to that source SELECT. Review source query timeout
and realistic pressure before release. Full source hashing still consumes compute.

No schedule or Production activation was configured. Authenticated Preview needs
properly scoped canonical/auth credentials (currently not provisioned there), and
paid/private/load/outage, account quota and deployment-locality gates remain open.
The prior backup receipt was reused, not a newly created database backup.

## Controlled Production read release — supersedes default-off status above

The owner explicitly requested completion of live read routing. Fresh encrypted
backup + isolated restore **46472042905** succeeded. Final refresh
**46472984216** verified all 31,539 approved questions and 3 categories with the
same manifests, reusing question payloads without source payload transfer.
The new hash-only refresh still checks current source approval/full revisions
and stored target payload integrity under the publication lock.

Final validation **46474671235**, exact app/operator commit
**e8864fa2aba6cc4b8d9a1026d63302b1c1dc8ae9**, SUCCESS:
- Actual live read-copy parity, mandatory canonical validation, zero fallbacks
  in the measured scopes, full build and built-app HTTP smoke.
- Disposable PostgreSQL auth, wallet checkout/recharge/ledger/transfer concurrency,
  rollback, retired withdrawal/teacher-sale rejection, current admin platform
  purchase/refund/financial-report checks passed. No live financial writes.
- Targeted local adapter/refresh/security/cache/audit tests: 42/42 passed.

Initial controlled Vercel Production **dpl_4b5uN45v67WzCJWrqsyZrDYnXnU2**, exact commit above,
READY/PROMOTED, alias proshnobook.com verified. Existing sensitive target env vars
were extended to Production without extracting their values. Production-only
NEON_QUESTION_READ_MODE=read, NEON_CONTENT_READ_MODE=read and
NEON_READ_MODELS_PRODUCTION_APPROVED=1 were configured and their key presence in
the resulting deployment was verified. Canonical DATABASE_URL/auth/financial
values, schema and write paths were not changed. Public metadata cache is enabled.

Post-promotion anonymous fetches: /api/health returned liveness OK; /blog rendered
"No posts yet", matching canonical published content. The broader public smoke
46475982305 passed but completed just BEFORE this promotion and is not labelled
post-release proof. Authenticated Production AutoModel traffic and actual target
hit/fallback rates have not been observed. Configured routing is not evidence
that every request avoids canonical fallback, nor does it cover the whole QB API.

### Scheduler activation — supersedes earlier inactive/open-PR notes

PR **38** was merged without an admin override at merge commit
**c734fb53c36a94fae83dbba6f82c55e5a76c861d**. The last verified Production
release is **dpl_FYpWJ3ZwKaiiMMRKiAzhuhvbXEXe**, READY/PROMOTED at that SHA.
Post-promotion anonymous health and blog checks succeeded. This regression-cleanup
change has NOT been deployed and does not change live routing or finance policy.

Workflow **435995287** is active on the default branch. Its schedule is
`17 2,14 * * *` UTC (08:17 and 20:17 Bangladesh time; GitHub delays are possible).
Manual dispatcher run **46477406706** and its protected refresh child
**46477425034**, job **142055250042**, both succeeded. The child reused the
31,539-question snapshot with `sourcePayloadTransferred=false` and canonical
read-only access. This proves dispatch/child operation, NOT a cron-fired run.
Keep operator branch `arena/25610643-proshnobook-com`: the dispatcher explicitly
references it. Automatic branch deletion is disabled. After 24 hours, stale
snapshots still fail safely back to canonical.

### Remaining limits and no blanket release certification

- Latest complete local diagnostic run: **2,043 passed / 49 failed of 2,092**,
  with zero skips, using `node --test --test-concurrency=4 tests/*.test.cjs`.
  One newly exposed timing-sensitive import-UI test was subsequently fixed and
  passed in isolation; a complete suite has not been rerun after that final fix.
  See `docs/REMAINING-RELEASE-WORK.md` for the exact unresolved inventory.
  Earlier baseline was 1,930 passed / 87 failed of 2,017; counts differ because
  fixing file-load errors exposes previously unexecuted tests. No green-suite or
  latest-CI-success claim is made.
- Historical test fixtures reflect intentional retired policies, not permission
  to re-enable withdrawal or teacher marketplace writes. Production finance was
  unchanged. The geometry supplement's full-stock verification still fails;
  that gate was NOT weakened or bypassed.
- Source full-field hashes still run every read. Cold requests can be slower,
  scopes larger than the cache entry bound may never cache, and no measured
  reduction in monthly CU-hours/egress/cost or full production load certification
  exists. Public content currently has no published posts/pages to offload.

Rollback: immediately set both read modes to off (or approval flag to 0) and
redeploy, or restore the previous known deployment
**dpl_H1URBgJPKmTAmasyzUW9URd5LjD5** / ee646b546e09d41a0380f190d7129f54302b40eb.
Do not reverse-copy target data. All new writes remain canonical, so read-routing
rollback preserves them. Environment changes affect subsequent deployments;
restoring a previous deployment does not reset saved project env values.
