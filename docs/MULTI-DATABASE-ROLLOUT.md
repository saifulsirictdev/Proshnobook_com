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
