# Multi-database rollout: staged, no automatic cutover

## Current safety boundary

`lib/db.ts` and `prisma/schema.prisma` still use the original `DATABASE_URL`.
No website query is routed to `QUESTION_DATABASE_URL` yet. Adding that secret
must not change wallet, login, exams, or financial transactions.

## Stage 1: one-shot connection probe

`node scripts/question-database-probe.cjs` is an operator-invoked **build-time**
diagnostic, restricted to Vercel Preview and branch
`arena/25610643-proshnobook-com`. It never runs as part of normal `npm run build`.
It uses the Preview-scoped `QUESTION_DATABASE_URL` without decrypting or exporting
it to the coding workspace. The driver reads it inside Vercel.

The probe checks a constant SELECT, read-only transaction state and existence
of the Question table in PostgreSQL's catalog. It reads no application rows,
creates no tables, and copies no data. Pool limit is 1; connection, lock and
query waits are bounded. Raw errors and connection strings are never printed.
A successful connection with `questionTablePresent: false` is normal for an
empty new database; it is NOT evidence of a completed import.

Run using a **per-deployment** build-command override (never change saved
project settings): `npx prisma generate && node scripts/question-database-probe.cjs && npm run build`.
Keep the existing Next.js framework and default output directory. Deploy from
the working branch and verify Vercel resolves it to the reviewed commit SHA.
Using a SHA as `git_source.ref` also changes Vercel's commit-ref environment
variable to that SHA and intentionally fails the branch gate; use the branch ref.

Vercel retains this project's Next.js framework even when the connector sends a
null framework override, so a standalone static-output build is not used here.
The probe writes an ignored static noindex report locally, but the authoritative
operator result is the safe `QUESTION_DATABASE_PROBE` build-log line. That
ignored directory is not an application route or a runtime query endpoint.
Do not promote this diagnostic deployment to Production. Do not use a production
deployment as its redeploy source. No `DATABASE_URL` or auth variables need be
copied to Preview. A successful probe does not certify authenticated Preview
pages: the original database and auth secrets are scoped to Production.

## Stage 2: source backup and question-stock design

Before copying, obtain a verified encrypted production-data backup and check
remaining Neon transfer allowance. Source file snapshots are NOT data backups.
Dump/copy/verification all consume network transfer. Avoid redundant full dumps.

Important current-code dependencies:

- `lib/wallet.ts:quoteInTransaction` reads Question inside the same transaction
  as wallet/entitlement checks. Do not move this lookup to a second Prisma client
  and pretend it remains atomic.
- Setting contains financial records, private drafts, review stock, leases,
  quota reservations and library data. Never move the entire Setting table.
- English recovery writes owner draft plus pending review atomically. Preserve it.

Initial candidate: retain Neon authority and use a **server-only approved-stock
read model** in Prisma Postgres. Approved does not mean free/public: maintain
existing authorization and purchase rules. Specify revisioning, deletion and
revocation propagation, freshness checks, reconciliation and failure handling
before enabling it. This is not automatic cross-provider replication.

Preserve IDs and compare counts plus chunked checksums before activation. Test
Bangla, JSON/options, marking, diagrams, approval and private/paid isolation.
Do not route writes independently to two databases without reconciliation.

## Stage 3: optional Supabase content group

Only after a Supabase project and securely configured target connection exist:
inventory and migrate public editorial Post/Category/Page/Notice/Testimonial as
appropriate. Preserve the Post/Category FKs and Category tree; include admin writes.
PDF catalogue metadata needs a dedicated schema, not wholesale Setting routing.
Supabase auth and binary object storage are separate decisions.

## Release and rollback gates

- Production financial concurrency, checkout/entitlement and owner privacy tests
- Read-model synchronization and immediate moderation revocation tests
- Target downtime, operation quota, egress and connection-pressure checks
- Final relevant-write freeze, final sync and explicit authority per data group
- One domain at a time; keep Neon source until verified
- New writes on a new authority require reverse synchronization before rollback;
  switching an environment variable alone is not a safe rollback

No migration, schema push, account/financial writes or production promotion is
part of the Stage 1 diagnostic.

## Supabase empty-target preparation: applied, not cut over

Project `kcbhtngcqdlwhnkfyyom` now has migration
`20261130114634_content_store_v1_server_only` (provider migration version).
The reviewed SQL lives in `scripts/supabase-content-schema.sql`; the isolated
model reference is `prisma/content-store.prisma`. Neither is run by application
builds. Do not run the canonical `prisma/schema.prisma` against this target.

Before application, read-only catalog inspection found no public tables. The
preparation bundle was backed up in Drive as file
`1qW3PW5gbrRoCaPjCIqiisnLtTCGf9I-W` (44,518 bytes; MD5
`4156f550a873b71947e79bb3b7111ff8`). This supplements the earlier tracked-source
backup; neither is a production Neon data backup.

Applied scope is only Category/Post/Page/Notice/Testimonial, with stable
caller-supplied IDs, source-compatible scalar columns, unique/FK constraints,
Category hierarchy and Post views index. Prisma supplies CUIDs and Page
updatedAt when used later; SQL does not invent replacement IDs. Source Post
published=true default is retained, but NO browser role has table privileges.
RLS is enabled on all five tables with zero permissive policies. No auth,
storage, finance, Setting or original Question schema was changed.

Independent post-apply read-only checks verified all five tables have zero rows,
RLS=true, policy count=0, and no effective SELECT/INSERT/UPDATE/DELETE/TRUNCATE/
REFERENCES/TRIGGER privileges for anon or authenticated. No content was copied,
no website environment variable or application client was changed, and no
Production deployment was performed.

Validation: five isolated PGlite PostgreSQL tests execute the DDL, compare fields
to the current generated Prisma metadata, check constraints/Unicode/defaults,
verify deny-by-default permissions (including provider-like default grants), and
reject nonempty targets. Together with probe/audit/backup tests: 18/18 passed;
TypeScript noEmit and git diff --check passed. Prisma migrate diff generation
could not run because the sandbox cannot reach binaries.prisma.sh; the SQL was
hand-reviewed and actually executed in local PostgreSQL/PGlite and Supabase,
not claimed as Prisma-engine drift verification.

### Next gate (still blocked)

Obtain an encrypted live Neon backup plus actual restore validation and quota
headroom before any source-data transfer or routing change. Prior Actions
preflight reported DATABASE_URL_MISSING; do not repeat the dump workflow until
secure operator configuration is ready. No secrets belong in chat. Supabase's
empty schema and the earlier successful Prisma read-only probe are preparation,
not completed three-provider integration. Approved-question synchronization,
revocation, private/paid authorization, target app connection, and authenticated
Preview validation remain outstanding.

### Safe abandonment / rollback at this stage

Leaving these empty, inaccessible tables in the unused target has no website
routing effect. No rollback SQL is run automatically. Do not drop/reset the
project, touch auth, or rerun the fail-on-nonempty SQL. If removing preparation is
later necessary, first re-inventory rows and dependent objects and back up any
new content; obtain explicit review. After cutover, preserving new writes and
reverse synchronization remains mandatory before returning authority to Neon.
