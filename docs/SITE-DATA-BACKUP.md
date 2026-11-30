# Database/source backup supplement

This is NOT yet a full-site backup. Existing Blob backup run 44554787467 succeeded and the owner uploaded its two files to Drive (metadata existence checked). Live encrypted database/source backup and isolated PostgreSQL restore have now passed in run 46418699671. Private Drive retention is now verified by matching size and SHA256; config/key export and full application recovery remain unverified.

## Owner prerequisites

Set repository Actions secrets `DATABASE_URL` (actual Neon production database; prefer direct connection) and `BLOB_BACKUP_PASSPHRASE` (same securely retained backup passphrase). Never paste secrets into chat, code or issue logs. The supplied URL determines the database; tooling cannot establish that it is the intended production branch merely from its hostname. Owner must confirm branch, database and role. Account reports PostgreSQL 18; tool deliberately uses the PostgreSQL 18 container client. If server is newer it should fail rather than claim success.

## Run and save

Run **Encrypted database and source backup (manual)** in Actions on the reviewed branch containing this version (currently `arena/25610643-proshnobook-com`). Do not merge or deploy Production merely to run a backup. Leave both `read_only_audit` and `restore_smoke_test` unchecked for a real backup. The workflow reads the database with pg_dump; no production migration or restore commands run. It saves a custom-format logical dump, its pg_restore table of contents and a git archive of the selected commit. It excludes cluster ownership/grants, external databases, secrets, ignored files and Blob contents. Database logical snapshot and source archive are not a coordinated snapshot with the earlier Blob archive: record the timestamps, and avoid site writes during migration planning.

The archive and internal checksums are encrypted with the existing authenticated Blob backup format and decrypted/digest-checked locally before uploading an artifact. `pg_restore --list` validates structure only. After encrypted-byte verification, the byte-identical original dump must also restore successfully with `--exit-on-error --single-transaction` into a fresh local PostgreSQL 18 Docker container. That container uses `--network none`, publishes no ports, receives no Production credentials, and mounts only the dump read-only. It is removed with its volumes in a finally block. Failure (including cleanup failure) prevents a success receipt/artifact. The version-2 receipt records `recovery.isolatedRestorePassed`, public-table and row totals; `applicationRecoveryTested` remains false. No connection URL, pg_dump error details, customer rows or raw files are intentionally printed. Temporary files are removed; artifacts contain only encrypted archive and non-secret report and expire in seven days.

Use Termux `gh run download RUN_ID --repo saifulsirictdev/Proshnobook_com --dir ~/storage/downloads/proshnobook-site-data-backup`. Upload BOTH `.tar.enc` and `.tar.enc.json` to private Drive before artifact expiry. Do not share your backup passphrase with the backup files. Mobile copies and Drive object existence do not replace a restore test.

## Recovery verification and remaining work

Use `scripts/blob-backup-restore.cjs ARCHIVE ARCHIVE.json NEW-OUTPUT.tar` with the passphrase supplied privately through the environment to recover a local TAR. It handles this supplement's encryption format as well. Extract into a private fresh directory; verify internal manifest hashes. Restore `database.dump` ONLY into a newly provisioned disposable empty database, not production. Verify schema, counts, representative application reads and matching Blob records before any migration cutover. Source snapshot includes Prisma schema and repository documentation but does not contain ignored `.env` files.

Still needed before calling this a full website recovery package:
- An encrypted configuration export and all actually used vault key versions (including PDF_VAULT_KEYS / PDF_VAULT_ACTIVE_KEY when present). Never generate substitute keys for existing ciphertext. Review the repository's PDF vault key backup tool.
- DNS/domain registrar and OAuth callback configuration notes.
- Confirmation of all Blob stores/external storage providers used, and point-in-time compatibility with the database.
- A separate trusted restore rehearsal and app/file decryption checks.

Do not delete Vercel, Neon, Blob, domain settings, environment values or original keys based on this workflow alone. No configuration export, paid service or DNS change is authorized by this tooling.

## Secret-free restore smoke test

Select only `restore_smoke_test` on the same manual workflow. This job receives
no application secrets and cannot audit/dump Neon: other jobs are explicitly
excluded. It creates a tiny synthetic database with Unicode, JSON, a primary key
and FK, dumps it, runs the isolated restore helper, checks two tables/two rows,
and verifies rejection of a corrupt dump. This tests Docker orchestration, NOT
live database recovery. Local tests also execute aggregate SQL in PGlite; most
failure-path orchestration tests use injected subprocess mocks.

## Previous transfer blocker (resolved; see Drive verification below)

The owner screenshot shows repository secrets DATABASE_URL and
BLOB_BACKUP_PASSPHRASE. Both were successfully consumed by the real backup job;
do not ask for them again or expose them in chat. No secret values were read by
the agent, copied into the workspace or broadened to Preview.

Earlier runner connection failure had two tooling issues: URI-only PGDATABASE
could fall back to a runner-local connection, and the pooled endpoint rejected
read-only startup options. Operator scripts now parse independent libpq fields
and use the same Neon endpoint's direct hostname (remove only the exact
first-label -pooler suffix on a validated Neon host). Application connections
and environment settings were not changed. Direct read-only audit run
46418598024 succeeded: 84,140,032 database bytes, 23 public tables. These are
live database metrics, not provider storage/egress or remaining quota.

Live backup run 46418699671 on commit
35e0f4aec1acd309ea68769cd3324cde6bf5ce67 succeeded. Required preflight, read-only
pg_dump, encrypted roundtrip, network-isolated pg_restore/aggregate checks,
container cleanup and encrypted-only artifact upload all passed. No application
recovery or cross-provider migration is implied.

Existing artifact (do not redump merely to copy it):
- Name: encrypted-site-data-backup-46418699671
- Artifact ID: 15377943121
- ZIP bytes: 320,190,816 (about 305.4 MiB)
- GitHub-reported SHA256:
  026e77776108e79809791ad6215ede81ef68bb47f0fc9c24c4dbc815e91a986f
- GitHub-reported expiry: 2026-12-07T12:27:18Z
- Run: https://github.com/saifulsirictdev/Proshnobook_com/actions/runs/46418699671

The workspace download attempt failed because GitHub redirects artifacts to a
storage host unavailable from this sandbox. No artifact bytes or internal report
were downloaded/independently checked; the run/job/step API confirms success of
the exact reviewed code. Drive's workspace upload tool also has a 100 MB limit.
Do not put the encrypted archive in public Git history or a public release to
work around these restrictions.

Owner: open the run on a signed-in phone browser, scroll to Artifacts, download
the above ZIP, and upload the unchanged ZIP into private Proshnobook_backups in
Drive before expiry. Leave the encrypted archive and JSON report together;
never upload the passphrase with them. Report the upload name or link so Drive
size/checksum and permissions can be checked. No need to attach 320 MB in chat.

Drive file 1CNranQ0P9S7MJMmDlz1r23WPAfKpzdzm is ONLY the 1,776-byte
verification receipt (MD5 8beb2a804c73278cae9cf5c17278bb83), NOT a database
archive. Data transfer/cutover stays blocked until actual private retention and
remaining application/synchronization/authorization checks pass.

## Verified implementation checkpoint

- Implementation pushed on the current PR branch at
  `2d8c8a97d30c5824acf88a4e11fe46ce50a48f6c`.
- 28 focused local tests passed (backup encryption, isolated restore failure
  paths, aggregate SQL, Supabase schema/permissions, audit and Preview probe).
  TypeScript noEmit and git diff --check passed.
- Actual GitHub-hosted Docker smoke run
  https://github.com/saifulsirictdev/Proshnobook_com/actions/runs/46415587049
  completed **success** on that exact SHA: restore-smoke passed; real backup and
  audit jobs were both skipped. This exercises valid synthetic dump restoration
  and corrupt-dump rejection, not a live Neon backup. Raw log download was
  unavailable from the sandbox's network; success was verified using run/job API.
- The incidental automatic Preview build `dpl_BStaynPna4Fpjr5dQsbz7hp5JgRa`
  was canceled; it was not an authenticated website test or Production release.
- Production was independently rechecked and remains READY/PROMOTED at
  `dpl_H1URBgJPKmTAmasyzUW9URd5LjD5`, SHA
  `ee646b546e09d41a0380f190d7129f54302b40eb`.
- This initial checkpoint preceded the successful live backup above. Private
  Drive retention, application recovery and three-provider cutover remain incomplete.


## Drive retention independently verified

Owner-provided Drive file `18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi` is
`encrypted-site-data-backup-46418699671.zip`, stored in private
`Proshnobook_backups` (`1KIionpPpDzYHhlHZAYIam-JsvwYYQGBB`). Drive reports:

- Size: **320,190,816 bytes**, exactly matching GitHub artifact 15377943121.
- SHA256: `026e77776108e79809791ad6215ede81ef68bb47f0fc9c24c4dbc815e91a986f`,
  exactly matching the GitHub artifact digest independently obtained earlier.
- MD5: `f7327ec241a1ea5112eb616b4ca646eb` (additional Drive checksum).
- Permissions: one user/owner permission only, with no public/group/domain share.
- Not trashed; correct binary ZIP, not a shortcut or receipt placeholder.

The transferred ZIP therefore matches the original encrypted artifact by size
and SHA256. No redundant Neon dump, Drive re-upload or permission change was
needed. Archive download exceeds this connector's 100 MiB limit, so no download,
new decryption or new restore of the Drive copy is claimed. Prior isolated
restore/encrypted-roundtrip evidence remains the successful GitHub job on the
reviewed source SHA. Full application recovery has NOT been certified.

**The private backup-retention gate is satisfied.** Continue controlled
question-read-model implementation and validation, but do not equate this with
completed Prisma Postgres integration, data synchronization, private/paid access
testing, current provider quota validation or authorization for automatic
Production cutover. All source application rows and runtime routing remain
unchanged by this verification.
