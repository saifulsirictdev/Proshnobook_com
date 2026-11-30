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
