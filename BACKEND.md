# Compound PostgreSQL backend

Compound now uses a shared PostgreSQL database and Next.js API routes. The existing Zustand store is an in-memory view cache; posts, accounts, ratings, feeds, interactions, rewards, and moderation decisions are owned by the server. Supabase is not used.

## Run the prototype

If the [Lens model setup](LENS.md#start-the-demo) is already complete, run `npm run dev:all` to start the database, app and models in one terminal. The launcher migrates existing databases without reseeding and performs initial setup for a fresh database. The commands below start the database and app separately.

From `compound-app`, install dependencies with `npm install`.

The simplest local option runs a real PostgreSQL server from the development dependency, without Docker:

```powershell
npm run db:local
```

Leave that terminal running. The command stores the cluster in `.local/postgres`, listens only on `127.0.0.1:55432`, and adds missing development settings to `.env.local`. Existing environment settings are preserved. It uses a local development database password; use your own database credentials outside this setup. Ctrl+C stops the server and preserves its data.

In another terminal:

```powershell
npm run db:setup
npm run dev
```

Open `http://localhost:3000`. Enter an email on the login screen. With `ALLOW_DEV_OTP=true` and no SMTP configuration, the screen displays the actual single-use development code. No email is sent. Use a second browser profile to demonstrate another account.

`db:setup` applies migrations and seeds 46 posts, 16 clearly fictional author profiles, and five Circles. Seeding is repeatable and preserves existing records. Newly registered users start with their own empty Studio and activity history.

### Use an existing PostgreSQL server

Copy `.env.example` to `.env.local`, set `DATABASE_URL`, and replace `AUTH_SECRET` with a random secret. PostgreSQL must use UTF-8 encoding. Then run `npm run db:setup` and `npm run dev`. The app connects directly through `pg`.

Alternatively, `docker compose up -d postgres` starts the database described in `compose.yaml` on loopback port 5432. Use the matching connection string from `.env.example`. This option requires a working Docker daemon.

### Move all existing data to hosted PostgreSQL

Use an empty PostgreSQL 17 or newer database, such as a Neon project. Put its **direct/unpooled** connection string in the private `.env.local` as `CLOUD_DATABASE_URL`. Keep `DATABASE_URL` pointing at the current local database until verification succeeds. The migration enforces certificate-verified TLS for the online connection.

```powershell
npm run db:cloud -- backup
# Pause the app and let model jobs finish for the final cutover.
npm run db:cloud -- migrate
```

The backup command takes a consistent read-only snapshot into the ignored `.local/database-backups` directory. These compressed Compound snapshots contain private database rows and the exact versioned schema; they are not `pg_dump` archives and must not be published. They preserve database-produced JSON text without converting numeric values, timestamps or binary media through JavaScript.

The migration refuses a populated destination or PostgreSQL older than 17. It replays the project's PostgreSQL 17-compatible SQL and copies typed rows, rather than restoring a newer-major-version `pg_dump` archive. It takes a fresh backup, holds source table write locks during the copy, recreates the exact applied migrations, and copies all application tables, including accounts, posts, media, model records, feedback and history. Foreign-key checks are deferred within the destination transaction to handle the post/analysis reference cycle, then validated and restored to their original definitions. Identity sequence counters are preserved. Both connections use UTC and the same bytea output for canonical verification across server defaults. Every table's row count and row checksum must match before the destination commits.

Only after successful verification does the command update `DATABASE_URL` to the cloud connection and retain the original as `LOCAL_DATABASE_URL`. The local cluster remains intact. Restart the app against the new configuration before accepting writes; the connection pool also replaces a cached connection if Next.js reloads a changed URL. Keep the existing `AUTH_SECRET`. Other app instances must use the same cloud connection for shared data; hosting the web app itself is a separate step.

**Completed migration, 5 December 2026:** copied the local PostgreSQL 18.7 database into a separate `compound_dti` database on Neon PostgreSQL 17.12. All 38 tables passed exact row verification, including 81 posts, 21 users and 112 analysis records. The existing five tables in the supplied project's original database were left untouched. The app's private connection now points to Neon and `LOCAL_DATABASE_URL` retains the original local connection. A fresh private snapshot is retained in `.local/database-backups`. The launcher validates remote PostgreSQL through its driver rather than a short local-port probe; connection budgets allow for cloud wake-up and TLS negotiation.

The app passed an authenticated cloud read, save, independent-connection verification, subsequent app read and unsave while local PostgreSQL was stopped. The temporary account was removed afterward; original users and posts were preserved. `npm run dev:all` uses the online database and can reuse already running app/model services. The web app and local model worker still run on their existing host; this database migration does not deploy those services.

### Cloud connection reliability

For Neon, use its pooled endpoint in `DATABASE_URL` and the direct endpoint in `DATABASE_URL_UNPOOLED`. Administrative database commands, startup schema checks and backups use the direct setting; regular API traffic uses the pooled one. See [Neon's connection guidance](https://neon.com/docs/connect/connection-pooling). The private environment is configured this way for `compound_dti`.

The application keeps one bounded pool per server process, reuses idle connections for up to 60 seconds and recycles connections after five minutes. Acquisition has an eight-second budget and can retry one broken initial connection before any SQL runs. A queue timeout is not retried, and transactions or writes are never replayed automatically. Broken rollback connections are discarded. Transaction-local statement and lock limits work with the pooler; unavailable connections produce a retryable 503 rather than an unexplained 500.

State reads batch account collections into one query. Existing daily feeds load without holding account/feed locks; creating or repairing a feed still acquires the established locks and rechecks before writing. Initial feed entries are inserted in one batch. Periodic session and reading updates return small state patches instead of reloading the entire catalog while holding account/post locks. The client merges those patches and uses a 30-second API deadline for a bounded cold reconnect.

**Observed verification:** all 25 state fields matched the previous implementation. A warm comparison took about 11 seconds before and 3.5 seconds after on the configured connection. Eight simultaneous authenticated state/tracking requests all completed, with a maximum of about 12.7 seconds and no remaining database lock waiters. Heartbeat replies were about 5.6 KB versus a 149 KB full state. Repeated heartbeat IDs did not count time twice; save/unsave and fresh topic-filtered feed creation also passed. Temporary verification accounts were removed; all original 21 users and 81 posts remain.

### Configure a moderator

Set `ADMIN_EMAILS` before an email's first verified sign-in, or grant the role to an account that has already signed in:

```powershell
npm run db:admin -- you@example.com
```

Refresh the app. Moderation navigation and APIs require the server-stored admin role. Role changes cannot be submitted through profile requests.

## Feature coverage

| UI feature | Backend behavior |
| --- | --- |
| Email sign-in | Expiring six-digit OTP, five verification attempts, one-time consumption, email throttling, hashed challenge evidence |
| Google sign-in | OAuth authorization code flow with PKCE, browser-bound state, verified provider email, server-created session |
| Onboarding and settings | Unique handle, name, biography, one to four topics, server validation, persistent profile |
| Today | One persistent feed per user and IST date; discovery and earned-reach slots; separate bounded Sparks selection. Unopened assignments stay eligible on future days; opened/skipped posts are excluded. Legacy empty, unfinished pools recover automatically without regenerating a nonempty selection. |
| Following | Persistent follow relationships and posts from followed authors |
| Explore and Canon | Search, topic and format filters, visible posts and Canon state; personal feedback remains separate from earned reach |
| Publishing | Text, links, video references, images, Sparks, notes, and polls; server quotas, validation, retry-safe publish keys |
| Images | JPEG, PNG, and WebP validation, 4 MB limit, PostgreSQL binary storage, authorized image delivery |
| Screening | Real format checks and exact-text duplicate detection; duplicate content is held for human review without a junk penalty |
| Reflective ratings | One current rating per account and post; authors cannot self-rate; only assigned and opened items can supply reach evidence |
| Reading and Sparks | Persistent opened, skipped, watched, and reading-time records; duration does not rank content |
| Reach and verdicts | Existing Bayesian scoring on the server; post locks, stage changes, insufficient-data protection, recorded explanations |
| Saved | Persistent save and unsave, aggregate save count, and an API for the future Saved library screen |
| Discussion | Persistent replies, helpful marks, no self-helpful votes, uniqueness constraints |
| Polls | One current vote per account and poll; changing a vote adjusts both options atomically |
| Profiles | Shared public author catalog, author posts, follows, topic reputation |
| Circles | Stored Circle catalog, membership, member count API, and topic content API |
| Studio | Author-owned post insights, rating distribution, screening result, events, reach state |
| Wellbeing | History derived from recorded reading activity, topics, ratings, and feed completion |
| Merit and Cred | Persistent ledger for stage rewards, confirmed-junk penalties, reversal after moderator review, and one Merit per ten calibrated matching ratings |
| Activity | Persisted replies, verdict events, rewards, and last-seen timestamp feed the existing activity screen |
| Reports and moderation | Reasons and details, duplicate-report prevention, admin-only decisions, resolution status, audit history |
| Algorithm controls | Admin-only validated configuration; an existing daily selection is not regenerated by changing configuration |
| Prototype controls | Development-only reader simulation, per-account day override, and personal reset; shared data is preserved |

New posts receive deterministic basic screening. Real model analysis through **Compound Lens** combines a reused trained video checkpoint, hosted transcript review, a fitted local classifier, and reflective votes. See [LENS.md](LENS.md) for setup and scope. Set `GEMINI_API_KEY` in the server's `.env.local`. Hosted review uses `gemini-3.5-flash-lite` with a shared 120-second deadline. Set `TAVILY_API_KEY` for online fact-checks. Video inference and learned embeddings remain local. Seeded historical counts remain illustrative demo evidence; the models provide evidence for review, with source links for grounded findings.

Rubric 14 reviews every accepted transcript segment, with explicit segment/character coverage in each report. Full fetched English captions are treated as complete transcripts; the caption-only modality is disclosed separately instead of automatically requiring human review. Pasted text remains limited to 30,000 characters; the pipeline accepts up to 60,000 transcript characters and 3,000 segments, with an explicit error rather than a sampled verdict when that limit is exceeded. Earlier sampled model reports are excluded from the current cache.

## Authentication and configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Application PostgreSQL connection; use Neon's pooled endpoint with verified TLS online |
| `DATABASE_URL_UNPOOLED` | Direct endpoint for schema/administrative commands and backups; defaults to `DATABASE_URL` |
| `DATABASE_POOL_SIZE` | Pool size per server process, default 10 |
| `APP_URL` | Application origin for mutation checks and OAuth callbacks |
| `AUTH_SECRET` | At least 32 random characters used to protect OTP hashes |
| `ADMIN_EMAILS` | Comma-separated emails granted admin on first verified registration |
| `ALLOW_DEV_OTP` | Return a local sign-in code when SMTP is absent; ignored in production |
| `ENABLE_DEMO_TOOLS` | Enable simulation and personal demo time controls; ignored in production |
| `SMTP_URL` | Nodemailer SMTP connection for actual email delivery |
| `MAIL_FROM` | Verified sender address for sign-in email |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret, server only |
| `LOCAL_POSTGRES_PORT` | Optional port override for the local PostgreSQL launcher |

Register `${APP_URL}/api/v1/auth/google/callback` with Google. The Google button stays disabled until its required configuration is present. Sessions use random opaque tokens in HttpOnly, SameSite cookies; only token hashes are stored in PostgreSQL. Production cookies require HTTPS. Development codes and simulation are disabled by `NODE_ENV=production` regardless of their switches.

## API reference

All paths below begin with `/api/v1`. Mutations require `Content-Type: application/json` and `X-Compound-Request: 1`. Browser cookies identify the account. Cross-origin mutations are rejected. Errors have the form `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`.

Most frontend mutations return `{ "result": ..., "state": ... }`. `state` is a fresh, authorized snapshot used to reconcile the existing screens. Session heartbeats and reading events return `{ "result": null, "patch": ... }`; the client merges the supplied session/history/reading fields without clearing the catalog or other state. The initial snapshot contains at most 1,000 recent posts visible to the current account; this is a prototype synchronization boundary, not a production feed architecture.

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/health` | Database connectivity status |
| GET | `/auth/providers` | Whether Google OAuth is configured |
| POST | `/auth/code` | `{ email }`; returns `challengeId` and expiry, plus a development code only when explicitly enabled |
| POST | `/auth/verify` | `{ challengeId, code }`; creates a session and returns state |
| POST | `/auth/logout` | Revoke the current session |
| GET | `/auth/session` or `/state` | Current authorized state; unauthenticated requests return `state: null` |
| POST | `/profile` | `{ name, handle, topics, bio?, adult: true }` to complete onboarding |
| GET, PATCH | `/profile` | Read or update name, biography, topics |
| GET | `/feed` | Today's existing selection, or generate it once |
| POST | `/feed/complete` | Mark a fully rated or skipped main feed complete; retries do not duplicate rewards |
| POST | `/feed/next-day` | Development-only, per-account day advance |
| GET | `/posts` or `/explore` | `q`, `topic`, `type`, `limit` from 1 to 100, `cursor`; returns `items`, `nextCursor` |
| POST | `/posts` | `Draft` fields from `src/lib/types.ts`; optional `Idempotency-Key` header |
| GET, DELETE | `/posts/:id` | Read a visible post; removal requires author or admin |
| POST | `/posts/:id/screen` | Idempotent basic screening; author or admin |
| POST | `/posts/:id/read` | `{ seconds?, skipped?, watched? }`; records opening and bounded time increments |
| PUT | `/posts/:id/rating` | `{ value, reason?, note? }`; values -1/0/1/2; reason compatibility is validated; private notes and eligibility are server-owned |
| PUT | `/posts/:id/save` | `{ enabled }` |
| GET | `/saved` | Current user's saved posts, with the list filters above |
| POST | `/posts/:id/replies` | `{ body }`, up to 5,000 characters |
| PUT | `/posts/:id/replies/:replyId/helpful` | `{ enabled }` |
| PUT | `/posts/:id/vote` | `{ option }`, zero-based option index |
| POST | `/posts/:id/report` | `{ reason?, detail? }`; reason is clickbait, misinformation, harassment, spam, unsafe, or other |
| GET | `/users/:handle` | Public profile and visible authored posts |
| PUT | `/users/:handle/follow` | `{ enabled }`; self-follow is rejected |
| GET | `/following` | Current user's followed-author posts |
| GET | `/circles` | Catalog and actual membership counts |
| GET | `/circles/:id` | Circle information and posts in its topic |
| PUT | `/circles/:id/membership` | `{ enabled }` |
| GET | `/studio` | Current user's posts and verdict state |
| GET | `/posts/:id/insights` | Author or admin only |
| POST | `/posts/:id/simulate` | `{ value }`; development only, own post or admin |
| GET | `/wellbeing` | Recent history, current reads, effective day |
| GET | `/rewards` | Ledger and authoritative posting allowance |
| GET | `/activity` | Authored-post events, replies, ledger, last-seen timestamp |
| PUT | `/activity/seen` | Advance the current user's last-seen timestamp |
| GET | `/media/:id` | Authorized image response with a validated content type |
| GET, PATCH | `/admin/config` | Admin only; validated algorithm settings |
| PATCH | `/admin/posts/:id` | Admin only; `{ action: "approve" | "remove" | "restore", reason? }` |
| GET | `/admin/reports` | Admin only; up to 100 open reports |
| GET | `/admin/audit` | Admin only; up to 100 recent audit records |
| GET | `/admin/health` | Admin only; user, post, held-post, and open-report counts |
| POST | `/demo/reset` | Development only; reset the current user's private browsing state without deleting shared content or public evidence |

## Data and transaction rules

SQL migrations live in `db/migrations`. The migration runner checks applied-file checksums and serializes migration execution. Add a new migration rather than editing one already applied.

The schema stores accounts, sessions, OTP challenges, OAuth state, posts, verdict events, daily feeds and assignments, reads, impressions, ratings, calibration records, saves, replies, helpful marks, follows, votes, Circles and memberships, reports, ledger entries, algorithm configuration, audit records, and image assets.

- Requests validate their input on the server. The client cannot supply its author ID, role, rating eligibility, reach stage, score, quota, or reward balance.
- Account and post locks serialize conflicting changes. Ratings, stage changes, events, and creator rewards commit in one transaction.
- Unique constraints prevent duplicate ratings, poll votes, follows, saves, reports, memberships, and feed assignments. Publishing supports an explicit retry key.
- Exposure is recorded separately from rating and only once for each account and post. Changing a rating replaces evidence rather than creating another viewer.
- Personal feedback on an unassigned post is stored without increasing its scoring evidence. An author cannot rate their own content.
- New users receive no fabricated personal history, posts, or rewards. Seeded profiles are marked as seed data and cannot sign in through a reserved email.
- Daily selection and posting allowances use Asia/Kolkata dates. Demo time is per account and does not change other users' clocks.
- Held and removed content is visible only to its author or an admin. Removed items are filtered from an assigned feed without replacing them with more content.
- Read-duration increments are bounded by elapsed server time and never used as a ranking input. Reading and watched signals are user activity, not proof that a person understood the content.
- Development simulation changes real prototype evidence and is intentionally unavailable in production. Use an isolated development database for demonstrations.

## Maintenance and validation

```powershell
npm run db:migrate
npm run db:seed
npm run db:cleanup
npm run typecheck
npm run lint
npm run build
```

`db:cleanup` removes expired session, OTP, OAuth, and rate-limit records. Run it periodically when hosting the prototype. Back up PostgreSQL before making changes to a database you need to preserve. `db:seed` does not reset the database.

No automated test files were added, as requested. Manual API walkthroughs exercise separate accounts and server-side permission boundaries. SMTP delivery and Google OAuth require external credentials and must be verified once configured. Optional local AI is documented in LENS.md. Payments, realtime subscriptions, and production operational infrastructure remain outside this prototype.

## Intention, value, and closure

Migration `005_intention_value_closure.sql` adds one persistent reading session per account/day, explicit choices, a frozen pool and plan, deduplicated time events, visited posts, private receipts, rating reasons, and separate later reflections. Apply it with `npm run db:migrate` before running the updated app.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| PUT | `/api/v1/session/plan` | `{ intention: "learn"/"relax"/"connect", budgetMinutes: 3/5/7/10/15, focusTopic: topic/null }`; create or update a plan over the same pool |
| POST | `/api/v1/session/heartbeat` | `{ sessionId, eventId, seconds }`; 1-30 seconds, unique event ID and elapsed-server-time bound |
| POST | `/api/v1/session/pause` | Stop counting active time |
| POST | `/api/v1/session/resume` | Resume the same day's selection, including after an early finish |
| POST | `/api/v1/session/finish` | `{ reflection? }`; optional private takeaway and idempotently stored receipt |
| PUT | `/api/v1/posts/:id/later-reflection` | `{ value: -1/0/1, note? }`; requires the post to have been saved and opened on an earlier effective day |

The shared state snapshot includes `session`, `receipts` (latest 14), `myFeedback`, and `laterQueue`. Receipt URLs contain no public sharing capability. Notes and takeaways are private to the signed-in account. Post evidence exposes aggregate eligible reason counts, later-response totals, and explicit simulated-count provenance.

Session ranking uses 65% disclosed format fit, 25% reader value under a neutral prior, and 10% explicitly followed authors. Post length is an estimate used to fit a plan, never a passive engagement signal. Adjustments do not regenerate the candidate pool. Following and Explore remain deliberate browsing destinations under the same session clock.

The visible session timer runs locally in the browser using a monotonic clock. Elapsed seconds are saved in local storage per account and session, survive navigation and refresh, and are never rebased by database responses. A browser without a saved value starts from the existing session total once. Pause and finish freeze the display immediately while their requests complete. This local counter is specific to that browser; it is not a live cross-device clock.

Active time is a client-reported estimate of visible, focused interaction across app navigation. Hidden, unfocused, explicitly paused, ended, and two-minute-idle periods do not accumulate. Background heartbeats still persist statistics to Neon for history and receipts. Server time bounds and event deduplication prevent repeated submissions from inflating those records; this is not proof of human attention. At the selected time, the UI offers a stopping cue without forcing a lockout. Unsent time can be lost from server records if the browser or network closes abruptly, without resetting the locally saved display.

Immediate ratings retain their original meaning. A later reflection replaces the same eligible account's current reach contribution; it never doubles the independent reader count or stage evidence. Without an eligible immediate reflection, later feedback is personal insight only. A stopped post can earn further reach if corrected evidence clears the existing thresholds. AI scores are separate from feed and reach priors. Personal relevance reasons do not affect reach, and dislike alone cannot trigger an automatic junk penalty. New feed-completion and voting-agreement rewards are disabled; old ledger records are preserved as history.

### Judging walkthrough

1. Open Today, change Learn to Relax, and compare the visible plan and explanations. Start a session.
2. Open a selected post and submit a worthwhile reason, or choose "Simply not for me" to demonstrate the difference between personal taste and reach evidence.
3. Choose Done for now before completing the selection, optionally write a takeaway, and show the private receipt. Resume from its secondary control to demonstrate the unchanged pool.
4. Read and save a post. In Settings > Prototype controls, advance that account's day. The optional Still worthwhile panel can now collect a later reflection. Show that the independent reader count stays unchanged.

No extra model download or external service is required for these three features.

## Quality gate and creator review

Migration `009_creator_coach_and_presentations.sql` adds owner-only coaching drafts and presentation workspaces. Coach generation runs outside database transactions; the apply step locks the source, validates its revision, uses the existing format/revision guards, and schedules the actual check only after commit. Proposed draft bodies are assembled from every creator-supplied fact verbatim. AI ordering failures fall back explicitly to the original supplied order. An applied Coach draft is never an automatic approval.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/lens/coach?postId=...` or `?presentationId=...` | Owned source and latest saved Coach proposal |
| POST | `/api/v1/lens/coach` | `{ postId or presentationId, baseRevision, title, facts }`; optional AI order, persisted factual proposal |
| POST | `/api/v1/lens/coach/:id/apply` | Apply once, reject stale revisions, schedule the real recheck |
| GET/POST | `/api/v1/lens/presentations` | Latest owned presentation / create another private workspace |
| GET/PATCH | `/api/v1/lens/presentations/:id` | Restore workspace / save `{ step }` |
| POST | `/api/v1/lens/presentations/:id/inspect` | Inspect the fixed fun/bait example; actual stored job, labelled cache reuse |

Presentation analyses are standalone private jobs, never inserted into `posts`. Real session controls remain real and use that account's existing daily pool; there are no fabricated completion rewards or reader events. Composer recovery is account-scoped local IndexedDB, with explicit restore/discard and clear-on-success behavior. Research templates contain no participant data; the optional study CLI keeps human labels out of model requests and reports failed/reviewed cases separately.

Apply migrations with `npm run db:migrate`. New publishing requests schedule actual Lens work after the database transaction commits. Until a supported allow decision, distribution is paused. See LENS.md for the policy, media coverage, diagnostic examples, and model limitations.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/posts/:id/quality` | Creator/admin only: current job, source evidence, and appeals |
| POST | `/api/v1/posts/:id/quality-check` | Creator requests a fresh inspection; rate limited; cannot bypass an upheld human flag |
| PATCH | `/api/v1/posts/:id` | Creator revises title/body before release; validates the existing format, changes revision identity, and schedules a fresh check |
| POST | `/api/v1/posts/:id/appeal` | Creator submits `{ explanation }` for human review; one pending request per post |
| PATCH | `/api/v1/admin/quality/:id` | Admin supplies `{ outcome: allow/review/flag, reason }`; reason is mandatory and audited |

Pending/review/flagged content is visible to its creator and moderators. Public assignments, browsing lists, direct post access, and media authorization require allow. Existing non-seed content is reviewed before further distribution; illustrative seed content is clearly identified as an exception. A gate flag is distinct from a community junk verdict and does not itself reduce a posting allowance. Approving a gate decision does not erase unrelated community evidence.

`/circles/:id` renders a bounded topic-based conversation page. Joining/leaving uses the existing membership API; composing from a Circle selects that Circle's topic. Original social demo content and the added life/arts topics can be installed with `npm run db:seed`, which preserves existing data and daily selections.
