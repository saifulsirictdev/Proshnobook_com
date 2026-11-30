# Private accounts and the account-first dashboard

## Scope

- Ordinary teacher/student accounts no longer have a public teacher profile. `/teachers/QB-…` fails closed for non-admin owners, even with a previously valid TID mapping. `/my-profile` routes a signed-in non-admin to the private `/profile`; the mobile Profile button also uses `/profile`.
- The only remaining public identity is the administrator's official `/teachers/proshnobook` profile. Fresh database roles protect official photo/details edits and public profile aliases. Following the official profile remains supported; ordinary profiles cannot be followed or edited publicly.
- The dashboard now has a server-valued balance card, followed by Recharge and Transactions actions. Zero and unavailable balance are distinct. Admins see charge-free status and do not receive a misleading recharge requirement. Database/PDF creation shortcuts, subscriptions, saved papers, private account editing and the header Login/Dashboard button remain.
- The wallet shows the same authoritative balance first, then the existing recharge form and payment instructions, followed by source balances and unchanged history. Submitting a recharge request does not credit funds; existing admin approval is still required. Send Money is not removed or changed.

## Retired seller marketplace and withdrawals

- Seller submission/promotion links were removed from the dashboard, PDF library homepage, database builder and PDF studio. `/marketplace` redirects to official publications. General users cannot use seller submission/export actions or seller preview routes.
- Legacy detail/sample URLs serve only publications whose current owner is an ADMIN. New purchases from a non-admin seller are rejected before debit/credit/receipt writes. Official administrator publication and platform purchase flows remain; their historical URL prefix is retained for compatibility, not a public teacher marketplace.
- The public feed and public paper-social endpoints are official-only. An old `official: true` flag cannot promote a currently non-admin owner. Public profile lookup does not expose a teacher identity.
- New withdrawal requests return a closed-feature response without creating a hold or changing a wallet. The old withdrawal page redirects to `/wallet`. Existing ADMIN claim, settlement and rejection/release actions are retained so historical held funds are not stranded by removing the UI.

## Data safety / what is NOT removed

No migration, balance recalculation, cash movement, database deletion, blob deletion or production write was performed as part of this change. Existing bonus/recharge/received/earned sources retain their exact stored amounts. Old receipts, purchase entitlements, private copies, refunds, audit records and pending historical financial obligations are retained. The dashboard links to previously collected copies, and opening a prior receipt does not charge again. A previously published public blob URL is not revoked by disabling the profile UI; this is feature retirement, not a storage/privacy purge.

English, question-bank/PDF checkout prices, package entitlements, online exams, billing/recharge approval, slide teaching-board tools, PPTX and DOCX exporters are not redesigned here.

## Validation

- 43 focused account/profile/social/wallet-source/layout tests pass.
- 24 selected existing wallet regression tests pass: recharge validation/approval/retry safety, source funds, question checkout, transfers, ADMIN platform purchases/refund behavior.
- 3 selected official-publication tests pass, including role revocation before commit and immutable approved PDF publication.
- Real-component browser harness: 19 cases pass at widths 320 / 390 / 980 / 1440, ordinary teacher and admin dashboard/wallet layouts, zero/large/unavailable balance, private mobile profile navigation, absent retired links, and a mocked recharge request without balance credit. No browser page errors.
- Typecheck and `git diff --check` pass.

The full historical test suite is not certified by this scoped run. Old tests which require teachers to publish/sell or create new withdrawals describe retired behavior; they are not evidence that those flows should remain enabled. The existing `ready-mobile-workspace-actions` test also has pre-existing direct-print/AI-output string assumptions that do not match the base commit (base has two direct print callbacks, not three); that unrelated test was left unchanged.

Run browser validation with:

```sh
LD_LIBRARY_PATH=/tmp/al2023/lib NODE_PATH=/home/user/Proshnobook_com/.cache/homepage-redesign/tools/node_modules node scripts/paper-browser/dashboard-account-check.cjs
```

Source backups and SHA-256 manifest: `.cache/dashboard-account/before/` in the isolated release checkout's parent workspace cache. Base release: `14790732db2b8b522a21d4a76eb9db05078d3617`. Rollback/live before this change: `dpl_2uEtL2LmGPm2t2vdENjYjZx2Euvx`. This implementation has not been deployed.
