# Free-tier compute: bounded first fix

## Owner goal

Reduce unnecessary database work without paid upgrades, weakening authorization,
moving finance writes, deleting source questions, or promising unlimited free use.
Three projects alone are not a compute saving; compare total provider CU usage.

## Root cause and changes

Ordinary explicit-topic AutoModel preparation and preflight still selected full
approved question payloads from canonical via `visibleQuestions`. Only legacy
registered/full-book guards used the verified Question read-copy. Both ordinary
paths now use `loadVisibleModelRows`:

- Current canonical approval/scope/full-field revision validation still executes
  on every approved read, including verified payload cache hits. No xmin-only or
  cached authorization, no stale-on-error or relaxed publication criteria.
- Approved payloads use the existing verified target/cache when explicitly enabled.
- Private unapproved drafts are queried canonically with exactly the authenticated
  owner's hashed source, requested scope and remaining combined 10,001-row bound.
- Approved-first/id ordering is preserved. Concurrent cross-snapshot duplicate
  IDs trigger a fresh canonical visible query. Private DB failure fails closed.
- Off/shadow mode retains the old single canonical query. Target outages retain
  canonical fallback. Checkout, receipts and browser answer authorization unchanged.

Public branding/contact text, active notice text and footer title/slug lists now
have five-minute rather than thirty-second warm-process lazy cache bounds. This
can reduce repeated display-metadata loads in a warm process (up to tenfold for a
sustained repeating workload); it is NOT a measured CU reduction. Changes to these
public fields may take five minutes per process to appear. The 128 KiB limits,
cloned results, request coalescing, kill switch and no stale-on-error remain.
No cache timers or database keepalive loops were introduced. Authentication,
private content, page bodies, PDF locations, balances and entitlements are excluded.

## Limits and verification requirements

Canonical full-field hashing still costs compute; this fix does not eliminate
canonical question work. Combining separate approved/private SELECTs adds a
private-scope query in read mode, so total CPU/CU benefit must be measured rather
than assumed. Empty or cold/serverless workloads may see little cache benefit.
No new indexes, generated revision columns, triggers or schema migrations were
applied. Such changes need separate backed-up SQL/plan validation, not a rushed
finance/content migration.

Focused tests cover routing, current-header revalidation on warm cache, private
isolation, bounds, off/shadow, outage and conflict fallback, plus AutoModel and
public metadata cache regressions. The gated live validation now exercises the
same visible-stock helper using a random nonexistent draft owner (SELECT only),
in addition to the existing adapter parity/build/disposable transaction checks.

Production deployment remains gated on CI. Operational billing savings, actual
production hit/fallback percentages and free-plan lifetime are not certified by
these tests. Neon Usage screenshots/API across a representative period are needed
for total project CU comparison.
