# Approved-question read model: operator runbook

## Authority and release status

Neon remains authoritative for every Question, private draft, user, exam,
wallet/ledger, entitlement and checkout transaction. This is an application copy,
NOT native replication and NOT a second writer. Supabase editorial preparation
is separate. Current website mode defaults to **off**. Do not enable Production
merely because a TCP probe, schema setup or synthetic test passes.

Verified backup: Drive `18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi`, size
320190816, SHA256
`026e77776108e79809791ad6215ede81ef68bb47f0fc9c24c4dbc815e91a986f`;
GitHub live backup/isolated restore run 46418699671. Drive owner-only sharing and
size/hash match were independently checked. Full application recovery is still
not certified. Preserve the passphrase outside GitHub; never paste secrets here.

## Schema and target-only setup

`scripts/question-read-model-schema.sql` defines only QuestionReadSnapshot,
QuestionReadItem, QuestionReadHead in Prisma Postgres. It does not use the
canonical Prisma schema, create a canonical Question table, or enable browser
access. RLS is enabled, PUBLIC grants removed, and credentials are server-only.

Exact-branch Preview operator `question-read-model-target-setup.cjs` refuses any
preexisting public tables, creates the three tables transactionally, tests
synthetic Bangla/JSON/diagram roundtrip under a savepoint, rolls fixture records
back, checks all three tables empty, then commits schema only. No production or
source connection is used. It requires VERCEL_ENV=preview, exact branch
arena/25610643-proshnobook-com and QUESTION_TARGET_SETUP=approved-read-model-v1.
No ordinary build runs this script. Do not rerun against a populated target or
reset a database to make this check pass.

## Manual synchronization

Use existing **Encrypted database and source backup (manual)** workflow on this
reviewed branch. Set only `question_read_model_sync=true` and provide the above
Drive file ID as `verified_backup_drive_file_id`; audit/backup/smoke jobs are
excluded. This performs NO new full backup, schema migration, website deployment
or runtime flag changes. Required repository Actions secrets:

- DATABASE_URL: existing Neon source; already verified by live backup.
- QUESTION_DATABASE_URL: TCP Prisma Postgres target. The existing Vercel
  Preview-sensitive secret does not automatically become an Actions secret.

`question-read-model-sync-preflight.cjs` emits fixed prerequisite codes only.
Do not broaden Vercel Production secrets to Preview or use chat to transport
credentials. The target URL must be a credentialed postgres URI on *.prisma.io;
unsupported hosts fail closed rather than silently writing another provider.

The source snapshot uses one RepeatableRead, explicitly READ ONLY transaction,
a 60-second SQL timeout and a 100000-approved-row safety bound. Only six model
assembly fields are copied: id, text, topic, options, correct, explanation.
Private unapproved rows, Setting, finance and users are not queried/exported.
All values are parameter-bound; dynamic SQL contains constant fragments only.

A fresh target snapshot is inserted in bounded batches, then every payload's
PostgreSQL SHA256 plus count and sorted ID/revision manifest are checked. A
serialized target transaction publishes the head atomically; errors roll back
without replacing the last head. An older capture cannot overwrite a newer
head. Old snapshots are intentionally retained: no destructive cleanup is
provided. Monitor storage; never run this in a frequent schedule without a
reviewed retention policy and provider quota headroom.

## Reader, freshness and paid/private protection

Only approved-stock internal AutoModel assembly and complete-book checks use
`lib/question-read-model.ts`. Existing teacher/admin authentication runs before
these calls; returned action output remains IDs/assignments, not paid answers.
Mixed owner-draft paths, checkout, requirePaidQuestions, PDF retrieval, finance,
auth and admin mutations continue using canonical Neon.

For EACH model read, Neon selects the current approved IDs in the exact requested
category/subject/topic scope AND hashes all six replicated fields using SHA256
of PostgreSQL JSONB text. The target must match those IDs/revisions and recompute
the hash of its own JSONB payload. No xmin/TTL-only trust, cached approval,
automatic dual-write or cross-provider financial transaction is used.
Revocation/deletion/scope changes exclude the ID at the source SELECT's snapshot,
as for an ordinary canonical read. Content edits, corrupt/missing copies and
target outages fall back to a NEW current Neon approved-content query. Snapshots
older than 24h are also rejected. No source read failure permits target-only
access. Previously returned results cannot be retroactively retracted; purchase
and access checks at consumption stay mandatory and unchanged.

Modes (server-only):
- unset/off: original canonical query only, no target client instantiated.
- shadow: verify target, return current canonical rows. This costs extra reads.
- read: verified target payloads or canonical fallback.

Only the exact Preview branch accepts shadow/read initially. Production also
requires QUESTION_READ_MODEL_PRODUCTION_APPROVED=1, an explicit release gate;
this variable has NOT been configured. No browser endpoint or NEXT_PUBLIC
credential exists. Rollback: set mode off. Because all writes remain on Neon,
no new target-authoritative writes need reverse syncing for this limited read
model. This does not apply to future Supabase editorial authority changes.

## Tradeoffs and remaining gates

Source SHA256 projection avoids repeated full-text/JSON transfer but still
reads/hashes content on Neon. This is NOT claimed to eliminate source compute,
and may cost more CPU than a canonical-only read for small workloads. Measure
source latency/compute, target latency, operation counts and egress before
activation. Never claim adding providers alone solves inefficient queries.

Require live snapshot count/checksum verification, authenticated Preview
assembly/paid/private regression, realistic outage/pressure tests, current
provider quota and app-server-region review before a controlled release.
App runtime was previously iad1 while Prisma target was selected Singapore;
review locality before Production. Supabase source transfer/admin-write routing
requires its own server-only connection, authority/sync/final-write coordination
and rollback tests. Do not silently enable it as part of this question copy.

Tests: `node --test tests/question-read-model.test.cjs` executes schema,
source/target sync and actual TS adapter against isolated PGlite databases,
including edits/revocation/deletion/private drafts/Unicode/JSON, checksum
failures, older publisher, outage, expiry and off/shadow flags. Advisory-lock
behavior is mocked in PGlite (real PostgreSQL advisory lock is used by live
publisher); concurrent publisher serialization is not certified by that mock.
The existing AutoModel harnesses now load the real reader's default-off branch
with their original DB mocks. Production financial concurrency is not claimed.

## Live operator blockers (86c547a diagnostic run)

- Preview operator `dpl_5yRUnr4qoL1qKowHNz1Fs1hsWY9L` reached
  `schema_statement_6`: the final `REVOKE ALL ... FROM PUBLIC` statement.
  Prisma reported P2010 / PostgreSQL 42501 (insufficient privilege). Do not
  remove/skip this protection, claim setup succeeded, or retry unchanged.
  The underlying provider privilege restriction is not yet established.
- All DDL is in one transaction. The automated failure-injection test proves
  rollback in isolated PostgreSQL-compatible PGlite, not the remote catalog.
  Use exact-branch Preview `QUESTION_TARGET_SETUP=inspect-read-model-v1` for a
  read-only remote catalog confirmation; it prints only aggregate counts and
  one CREATE privilege boolean, never credentials/role names/raw exceptions.
- Actions run `46425233398` failed preflight QUESTION_DATABASE_URL_MISSING.
  Vercel Preview secrets do not populate Actions. A separately secured Actions
  target connection is required; configure it through GitHub's secret UI, not
  chat. Do not widen Production secret scope or extract Vercel sensitive values.
- No source capture, target snapshot publication or Production cutover has run.
  Provider-approved target privileges, successful protected schema setup, secure
  workflow connectivity and all validation gates above are still required.

### Actions secret verification without sync

Dispatch `site-data-backup.yml` on the exact working branch with
`question_read_model_inspect=true`, all other booleans false, and the verified
Drive backup reference above. This runs configuration preflight and the target's
read-only aggregate catalog inspection. It never connects to the source DB,
creates schema, captures question rows, publishes snapshots, or starts a backup.
Even if both inspect and sync are selected, inspect wins and publication is
skipped. Actions may only invoke the operator's inspect mode on this repository
and branch; schema setup remains exact-branch Preview-only.
