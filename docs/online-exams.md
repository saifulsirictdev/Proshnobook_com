# Teacher-led online MCQ exams

## Entry points
- Homepage third creation card → `/online-exams`.
- Teacher dashboard / new five-step wizard / owned exam detail at `/online-exams`, `/online-exams/new`, `/online-exams/[code]`.
- Public, no-account entry: `/join/[code]`; code entry also appears on the dashboard/welcome screen.
- Authenticated TEACHER/ADMIN capabilities use the existing auth system. Contributors retain their existing teacher capability mapping.

## Contract
Only complete, standalone APPROVED A–D MCQs are selected from the requested category, subjects and topics. Linked passage/task records are not flattened. Exact duplicate stems are excluded. Each selected subject contributes at least one question. No provider calls, paid-paper access bypass, question-bank writes or changes to the existing Model Test / practice / PDF editors.

The wizard saves a DRAFT. The teacher may edit the draft title, duration, negative marking and optional schedule without replacing its questions, exchange within the same subject/topic or remove questions (minimum one); answer visibility is opt-in in the preview. Publish rechecks approval and freezes questions/settings. An optional global start/end uses browser-local date/time converted to UTC. Otherwise the teacher manually closes the exam. Global ending/closing ends active attempts and releases results/answer explanations. Closing is permanent.

## Persistence and concurrency
The existing PostgreSQL `Setting` store holds versioned, prefixed JSON records (`oe:v1:*`); no schema migration or environment variable is required. Per-exam PostgreSQL transaction advisory locks serialize joins, starts, saves and teacher transitions across instances. Owner version tokens and monotonically increasing attempt revisions reject stale edits, including multiple tabs. Original bank questions are snapshotted; later bank edits cannot alter an active paper.

Bounds: 200 exams/account; 500 participant registrations/exam; 1–100 questions; 1–180 minutes; 1–4 subjects; up to 60 selected topics. These are application bounds, NOT a claim that a 500-user concurrent load test has been performed. Reassess storage/indexing and per-exam lock contention before high-volume rollout. The metadata scan stops at 6000 scopes and question scan at 10000 rows; truncation fails closed rather than claiming complete stock.

## Guest access and privacy
A 256-bit random bearer secret is issued in an HttpOnly, SameSite=Lax cookie (Secure in production) before the join write. Only its SHA-256 appears in attempt keys. The same token resumes its own attempt without exposing other identities. Tokens are not in URLs, localStorage, QR codes or result rows. Cookie lifetime is 30 days. Keep the same browser, original link and cookies to resume; no cross-device account recovery is promised. A shared phone can start another student after submitting/expiry (up to 20 profile slots per exam/browser) and return to a previous student’s submitted paper/results. Active attempts cannot switch profiles. A cookie-bound registry authorizes only that browser’s profiles; once created, mutations require the currently selected profile ID so stale tabs cannot write into another student’s attempt. These profile IDs are hashes, not bearer secrets. Anyone sharing this browser can see the saved names/rolls and, after closing, those profiles’ results; the entry screen warns users of this. Use separate browser profiles on non-trusted/shared devices. Clearing cookies loses access; profile switching does not provide cross-device recovery.

One canonicalized roll per exam is enforced transactionally. Bengali digits normalize to Latin and whitespace is trimmed; names/rolls are self-reported, not verified student identities. Phone/email are optional and visible only to the owner; they are not required for access/recovery. There is no public leaderboard of student identities. A student sees the selected device-owned profile’s score/rank and an anonymous participant count only after closing. Owner CSV output escapes spreadsheet formula prefixes.

Mutation requests require the existing strict same-origin check; bounded JSON input is validated. Fixed-key persistent join limits allow 1200 attempts/IP/hour (shared school networks are expected). These controls and the random code are NOT a substitute for platform WAF, bot defense, access-code confidentiality or identity verification. Owners should share links only with the intended class. No production platform/WAF configuration was changed.

## Clocks, saving and grading
Start time is server-owned and cannot be reset by reload. Effective deadline is the minimum of personal duration, global end and manual close. Late writes never add/change answers. Expired attempts are evaluated from persisted answers at read time; no cron worker is required. The browser retries autosaves serially and warns on failures. Leaving/hiding the page does not pause time. A lost mutation response can mean a save happened: refresh/verify rather than claiming rollback.

No answer key or explanation is included in active/public question DTOs. Scores, counts, deadlines, ranks and negative marking are computed on the server. Blank answers have no penalty. Wrong-answer penalties are 0, 0.25 or 0.5; total scores can be negative. Ties are ordered by elapsed time, then join time. Visibility-change counts are advisory client telemetry, not proof of cheating; no camera, screenshot capture or full proctoring is implemented.

## Verification
- `npm run typecheck`.
- `node --test tests/online-exam.test.cjs` (unit/service/HTTP checks with an in-memory Prisma/auth double).
- `node scripts/paper-browser/online-exam-check.cjs` (actual React + API + services with that double; Playwright integration, 390/768/1440px, save/reload/network retry, native dialogs, expiry, draft settings persistence/cancel, two students on one phone, prior-profile result recovery, stale-tab protection, owner answer sheet, CSV and browser-generated PDF).
- Broader repository suite: 1837/1864 passed, 27 failures. All 27 failure names reproduced unchanged on the pre-feature e8a332e baseline in a separate archived working directory (128-test rerun: 101 passed, 27 failed). Do not describe the full repository suite as green.
- No authenticated production teacher/student write E2E, physical print or concurrent-500-student load test was performed. Run a small owner-led classroom pilot before high-stakes use.

## Completion-pass rollback
Redeploy b4bc348e9aa9db22c18629ea45836fa9f7bf3b44 (deployment dpl_Fh5zRHGivkE3wZML5rPhRE9fn2qZ) to revert draft settings editing and shared-device switching. Existing attempts remain stored. **After a browser has switched students, this older release only recognizes its original cookie-backed profile, not the additional profiles**; use the current release to recover their access. Do not delete device registries or attempt records.

## Full-feature rollback
Redeploy e8a332eb50daacd6fb505131167622ddf4bf76e9 (production deployment dpl_3izh4bp3mrMkjbpE1mp8JkuXCo4o). Do not delete `oe:v1:*` records: rollback hides the feature without destroying stored papers/results. Teacher and participant records use an isolated namespace and never migrate existing question/draft data.
