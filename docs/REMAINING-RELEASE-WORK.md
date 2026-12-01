# Release completion validation

## Current cleanup status (supersedes the historical inventory below)

- Full local suite: **2,093 passed, 0 failed, 0 skipped**
  (`node --test --test-concurrency=4 tests/*.test.cjs`).
- TypeScript: PASS (`npm run typecheck`).
- Production dependency audit: PASS, zero advisories (`npm audit --omit=dev --audit-level=high`).
- Local `npm run build` is blocked before compilation: this sandbox cannot download
  Prisma engines from `binaries.prisma.sh`. A native-engine CI build and disposable
  PostgreSQL gate are required before deployment; no local build-success claim.
- Deployment is pending at this checkpoint. No schema, finance-policy, authored
  question, live-content or database write changes were made by this cleanup.

### What resolved the remaining regression failures

1. Historical wallet/withdrawal records are seeded by explicitly named TEST-ONLY
   fixtures, independently of retired public actions. Ledger source accounting
   still uses the real transactional wallet API; refund, claim, handover, concurrency,
   immutable receipts and rollback assertions execute the production handlers.
2. New teacher purchases/withdrawals (including free publication/collection) are
   asserted denied with no writes. Supported ADMIN/PLATFORM purchases test exact
   amounts, confirmation terms, retries, original funding-source refunds and rollback.
3. Marketplace submission fixtures default to current ADMIN policy. Historical
   pending rows are seeded independently; teacher resubmission stays denied and
   fresh role/revision/ownership/rights checks remain required.
4. Geometry's old stock lacks eligible figure-free construction/theorem CQ rows.
   Its release gate still rejects that stock, with a new explicit rollback test.
   The positive transaction test adds two clearly labeled synthetic TEST-ONLY rows
   to exercise the real unchanged gate; no canonical/source records were altered,
   no claim of complete live stock and no publication is made.
5. Print/editor expectations now test the current direct-print/download-choice
   workflow, exact-save and image-readiness gates. Removed answer/reconstruction
   panels remain unmounted; private purchased copies still use receipt authorization.
6. Two answer components' product-facing strings use the established software
   terminology. DeepSeek disclosure, draft/error/review warnings, API enums, stored
   provenance and educational content are unchanged.

### Operational observations still distinct from release checks

Authenticated production target-hit/private-access evidence, realistic outage/load,
cron-fired execution observation, current quota/reset/locality and measured monthly
CU savings are not established by a green local suite. The installed scheduler was
previously manually verified end to end; do not equate that with a timer execution.
These are ongoing operational measurements, not a claim of 100% CU offloading.

---

## Historical diagnostic record (before the completion cleanup)

# Remaining release work — not completion certification

## Verified in this cleanup

- Shared canonical-only diagnostic reader fixes the read-only Biology probe's
  accidental import of a server-only module. It exercises the real reader in
  default-off mode without loading target credentials or a target client.
- Missing provenance dependencies supplied to standalone Math/Physics/Job test
  loaders. No application eligibility policy or authored content was changed.
- Math imported-row tests now explicitly expect the current figure/mark exclusions
  and verify the eligibility check does not mutate imported content. This is not
  permission to republish historical incompatible geometry stock.
- Starter selectors follow current nested category labels and continue-button
  class. Supported homepage/profile/package/official-publication destinations
  are tested; retired teacher-sale/withdrawal promotion is asserted absent.
- Raster export/sample fixtures now represent fresh ADMIN ownership, with explicit
  non-ADMIN denial coverage. Production publication authorization is unchanged.
- An import-UI test's fixed 20ms sleep was replaced by a bounded wait for operation
  completion, retaining every staging, validation and preservation assertion.
- Scheduler and production documentation reconciled with the prior successful
  activation; no new deployment, live writes or routing changes in this cleanup.

## Validation (executed, not inferred)

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| First focused regression group | 133 passed / 0 failed |
| Physics, raster, navigation, homepage, accessibility group | 105 passed / 0 failed |
| Dashboard shortcut tests | 2 passed / 0 failed |
| Latest complete suite, concurrency 4 | **2,043 passed / 49 failed / 2,092 total; zero skips** |
| Import UI after final timing fix | 1 passed / 0 failed; no subsequent full-suite rerun |

Previous broad baseline: 1,930 passed / 87 failed of 2,017. Fixing broken file
loads exposed additional tests, so differing total counts are expected. The
49-failure complete run includes the now individually passing import-UI case;
**do not report an inferred 48-failure full-suite result**.

## Unfinished gates

1. Wallet: 28 tests still assume retired teacher sales/new withdrawals or depend
   on them to create historical state. Rewrite these as current-policy rejection
   tests and independently seeded historical settlement/refund tests; retain
   concurrency, immutable receipts, source preservation, rollback and exact
   ledger assertions. Do not restore retired flows or skip these tests.
2. Marketplace: 10 tests still assume teacher pending/self-resubmission policies.
   Update for fresh ADMIN-only official publication and seed historical pending
   rows separately for moderation checks. Preserve revision/rights/ownership gates.
3. Geometry supplement: real complete-stock gate reports `Written model regression`.
   Investigate compliant stock/quotas and printed layout. Do not alter question
   content, relax release checks, claim live import or publish to make it pass.
4. Print/editor/terminology failures below need individual policy/behavior review;
   not every source-regex mismatch establishes a product bug.
5. Production: authenticated target-hit/private-access evidence, real fallback and
   outage/load checks, cron-trigger observation, quota/reset/locality monitoring,
   and measured CU savings remain open. Anonymous health is not evidence for these.

## Exact failing inventory from latest complete run

### `marketplace.test.cjs` (10)

- submission snapshots server questions, blocks duplicate, isolates from original changes
- fresh admin moderation requires reviewed flag and current revision; changes allow resubmission
- approved application cannot be silently replaced and no money is moved
- four shared exam types are required for new submissions, legacy labels remain honest
- admin cannot approve an empty visible paper but can request corrections
- ADMIN submission publishes immediately with server validation and an audit; teacher remains pending
- ADMIN can publish an existing own pending paper but teacher cannot self-approve
- both uploaded PDF and Ready Library exports use owner draft snapshots, teacher review and unchanged rights gate
- fresh ADMIN always publishes as official; teacher requests never gain the official identity
- teacher free publication remains pending and validates rights

### `phone-edit-layout.test.cjs` (1)

- removed answer panels do not mount background work; lower workspace remains

### `phone-preview-minimal.test.cjs` (1)

- phone final preview retains print actions and removed answer workers stay unmounted

### `print-targets.test.cjs` (1)

- portrait download stays normal while landscape automatically imposes a booklet

### `purchased-paper-editor.test.cjs` (1)

- purchased setup uses private receipt, skips bank checkout and does not save into sellable bank drafts

### `question-bank-import-ui.test.cjs` (1)

- real Parse button reports missing inputs locally, stages pasted JSON, preserves earlier staging on invalid text and links to management
  - Subsequently fixed and passed in isolation; full rerun outstanding.

### `ready-mobile-workspace-actions.test.cjs` (1)

- phone and desktop both print directly from setup with no replacement preview toolbar

### `ready-save-visibility.test.cjs` (1)

- setup keeps explicit account save and visible result beside direct print

### `software-terminology.test.cjs` (2)

- UI text, accessible labels and Bengali messages use software terminology
- source provenance, provider disclosure and unverified-draft warnings are retained

### `ssc-geometry-plain-release.test.cjs` (1)

- approve only the fifty new canonical IDs; live-style approved stock satisfies all quotas; repeat idempotent

### `wallet.test.cjs` (28)

- withdrawal holds earnings only, duplicate request debits once and active request blocks another
- withdrawal reject releases earnings once; nonadmin cannot review; paid after rejection blocked
- paid withdrawal requires actual payment confirmation and unique TrxID, no second wallet debit
- withdrawal record write failure rolls back earnings hold; rejection history failure preserves hold
- market purchase atomically splits 60/40 and stores immutable copy; concurrent retries charge once
- market purchase seller/history/platform failure rolls back buyer debit and seller earnings
- buyer can change institution only, not questions/price/owner; another user cannot edit copy
- refund restores exact bonus/recharge/received/earnings sources and reverses seller earnings once
- only actual buyer may complain; admin required for review; explicit refund consent and reason
- insufficient seller earnings or original source/platform mismatch blocks refund without taking other funds
- refund receipt/copy/history/complaint failures roll back all money and access changes
- rejected complaint changes no balances and cannot later be refunded or overwritten
- withdrawal cannot settle before claim; other admin cannot steal or settle even with forged form
- claim record write or request write failure rolls back ownership and audit; claims do not expire
- claim audit mismatch or removed hold blocks payment recording without changing money
- new withdrawal maximum is enforced, existing hold remains settleable after reduction
- two-party handover freezes settlement until acceptance, updates claim and keeps immutable audit without changing funds
- only current claimant can offer/cancel; only designated fresh ADMIN can accept
- failed handover audit/claim writes roll back claim, pointer and funds
- stale/cancelled handover and changed hold/claim audit cannot transfer authority
- concurrent acceptance commits one transition/audit and no release or duplicate payout
- refund readiness is admin-only and read-only; ready state is not a refund
- refund readiness excludes recharge/bonus/received/held earnings and reports exact shortfall without creating debt
- refund readiness rejects missing/mismatched receipts and source ledger, corrupt wallet and closed complaint
- an earlier ready result does not bypass financial revalidation after seller earnings change
- purchase confirmation returns committed receipt amount and distinguishes retry from new debit
- PDF raster sale preserves immutable image pages, exact split, idempotency and source-preserving refund
- free paper collection is retry safe, grants a valid copy, and never moves wallet funds or creates sale receipts

### `word-workspace.test.cjs` (1)

- studio does not mount marked panels and every lower preview action waits for save

