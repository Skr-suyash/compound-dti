# Compound Prototype TODO

Build a convincing prototype of a content social platform that helps people find something worthwhile and leave when they choose. The next milestone is a complete reader and creator demo with shared PostgreSQL data.

**Scope:** a functional prototype using Next.js API routes, PostgreSQL directly, server-managed sessions, the existing scoring engine, and labelled simulated readers. Zustand caches server responses; it no longer owns shared data. Supabase is excluded. Optional local AI is now connected through Compound Lens; production-scale infrastructure remains deferred. See [BACKEND.md](BACKEND.md) for setup and the implemented API.

## Local session timer - 5 December 2026

- [x] Drive the visible session timer from a monotonic browser clock instead of adding pending seconds to server totals. Keep database acknowledgments out of the displayed elapsed time.
- [x] Save elapsed seconds locally per account and session, retain them across navigation and refresh, and exclude hidden, unfocused and idle periods. Freeze immediately when pausing or finishing; resume after a failed control request when the session is still active.
- [x] Keep Neon for shared application data and background session statistics. Preserve the existing heartbeat and receipt endpoints.

**Validation:** Browser sampling advanced from 50 to 77 seconds over 27 seconds with no backward or multi-second jumps, despite a delayed heartbeat returning 500 seconds. Refresh retained the local value; pause froze immediately and resume restarted the clock. Lint and the production build, including TypeScript checking, passed. No automated test suite was added.

## Cloud connection reliability - 5 December 2026

- [x] Use Neon's pooled endpoint for application traffic and retain its direct endpoint for schema commands and backups. Bound initial acquisition, retry one broken connection only before SQL, discard broken rollback connections and return a descriptive 503 for connection unavailability. Recreate cached pools when configuration or pool implementation changes.
- [x] Batch account state reads, bulk-insert initial feed entries and skip account/feed locks when simply reading an existing finite feed. Preserve locking and the recheck for new or repaired feeds. Keep moderation and finite-pool eligibility unchanged.
- [x] Return and merge small tracking patches for heartbeat/read events; stop reloading the full catalog while holding mutation locks. Reuse the current transaction for quality-check throttling instead of checking out another connection. Align the client request deadline with the bounded cold-connect path.
- [x] Verify all 25 state fields against the previous implementation, observe warm snapshots at about 11 seconds before and 3.5 seconds after, and complete eight simultaneous authenticated requests without connection timeouts. Verify heartbeat deduplication, save/unsave and fresh feed creation; observe no remaining lock waiters and remove temporary accounts. Original users/posts remain 21/81. No automated test suite was added.

## Hosted PostgreSQL migration - 4 December 2026

- [x] Add a private full-data backup and a cloud migration command using the existing PostgreSQL driver. Preserve exact numeric/timestamp/binary values, all application tables, applied migration checksums, foreign-key definitions and identity sequences.
- [x] Refuse nonempty or unsupported destinations, require certificate-verified TLS online, validate every row checksum before committing, retain the local database and switch private environment settings only after verification. Replace cached application pools when the configured URL changes.
- [x] Take a 38-table backup and rehearse the entire copy into a disposable local database. Verify all 81 posts and other rows, restored foreign-key settings and the next model identity value; remove the disposable database afterward. No automated test suite was added.
- [x] Use the supplied Neon connection to create a separate `compound_dti` database and migrate all 38 tables. Preserve the original database's existing five tables. Verify the PostgreSQL 18.7-to-17.12 logical copy with UTC-normalized row checksums; retain all 81 posts, 21 users, 112 analyses, media, history, constraints and sequence counters. Keep credentials in the ignored environment file.
- [x] Restart against Neon and verify actual authenticated application reads, a save visible from an independent database connection, a subsequent app read and unsave. Confirm an app connection in Neon while local PostgreSQL is stopped; remove the temporary account and retain the original 21 users and 81 posts. Update remote startup checks and connection budgets for DNS/TLS/cloud wake-up. TypeScript, lint and production build are checked alongside this change.

## Full transcript review - 4 December 2026

- [x] Remove the 40-segment/11,000-character sampling path. Send every accepted segment to both applicable review passes in compact source order; keep exact source IDs and quotations. Return an explicit size/context error for oversized inputs instead of substituting an excerpt.
- [x] Treat the complete fetched English caption track as a complete transcript. Remove unconditional YouTube-to-human-review routing and disclose the caption-only modality separately. Preserve review for genuinely partial user input, unsupported evidence, missing inputs and unresolved context.
- [x] Add structured segment/character coverage to persisted reports, show caption scope in Lens and the creator quality panel, expose all-segment progress, and bump the cache rubric to 14 without resetting community feedback.
- [x] Recheck the reported owned post through the actual publication gate: all 429 segments and 15,653 characters were assessed, producing allow and releasing the held post. Hosted semantic review took about 1.1 seconds. Existing original diagnostic inputs retained allow/flag/allow/review routing for useful content, withheld payoff, humor and an incomplete excerpt. No automated test suite was added.

## Feed eligibility and demo recovery - 4 December 2026

- [x] Keep previously assigned but unopened posts eligible on later days. Exclude actual opens/skips from future daily selections instead of treating every historic assignment as permanent consumption. Keep moderation, topic filtering and daily limits in place.
- [x] Repair legacy empty, unfinished daily feeds and their empty session pools automatically. Preserve nonempty pools, completed feeds, ended receipts, reading history and session choices; use consistent account/feed lock ordering during repair.
- [x] Prevent zero-match choices from replacing a working plan in both the planner and API. Show explicit empty-state guidance and keep Following available when the main selection is empty.
- [x] Remove the "Illustrative demo" badge from seeded post cards through the shared quality-badge component. Actual model/human-review status badges and stored provenance remain available.

**Validation:** Restored the reported account to 12 daily posts, four Sparks and six posts in its saved Learn/Coding session. All 60 intention/budget/topic combinations for that account produced at least two posts within budget, with an unchanged pool and allow-only content. An isolated browser account reproduced the legacy exhausted-assignment bug, verified recovery, switched Learn/Relax/Connect, retained cards when a preview had zero matches, rejected an empty plan through the API, and displayed honest exhaustion/Following states. Desktop/mobile inspection found no runtime errors or horizontal overflow. TypeScript, lint and production build passed; temporary browser accounts were removed. No automated test suite was added.

## One command development startup - 4 December 2026

- [x] Add `npm run dev:all` to start PostgreSQL, the Lens video worker and Next.js together, with Ollama started only when needed. Reuse existing services, check model prerequisites and worker authentication, wait for readiness, and apply migrations before opening the app. Initialize and seed only a fresh database.
- [x] Add owned-process shutdown with Ctrl+C, including Windows terminal input handling, graceful PostgreSQL stop and a private stop marker for the Python worker. Reused services remain running. Document the command in README, BACKEND and LENS.

**Validation:** TypeScript and lint passed. Manual startup brought all three services online, including Next.js with a successful database health response. Ctrl+C exited successfully and closed the owned app, database and video ports while preserving an existing Ollama process. A separate run reused an existing app and Ollama without stopping them on exit. Startup-failure cleanup also stopped the owned worker and database. No automated test suite was added.

## Humor collection - 4 December 2026

- [x] Add eight original comedy Sparks with four scenes each and eight humorous notes across every topic, including Indian campus life, chai, debugging, dinner bills, design feedback and everyday moments. Start with neutral evidence and zero reader ratings, views and saves; retain source provenance without claiming model verification.
- [x] Add an explicit **Just for a laugh** collection in Explore, including the existing houseplant joke, with working topic/search filters. Keep manual-first Spark playback and finite daily/session pools unchanged. New content is immediately accessible in Explore and eligible for newly generated daily selections.
- [x] Include all new content in the repeatable PostgreSQL seed; preserve existing posts, feedback, histories and sessions when seeding an existing database.

**Validation:** Seeded 16 new records into the existing database; a repeated seed added zero duplicates. A temporary browser account verified all 17 collection items, topic/search filtering, opening a humorous note, all four scenes of a comedy Spark, manual playback and the laughter reflection option. The new daily pool contained three humorous items. Desktop/mobile checks found no runtime errors or horizontal overflow; Spark covers now fill their Explore cards. New items start without invented reader engagement, and the temporary account was removed. TypeScript, lint and production build passed. No automated test suite was added.

## Backend implementation

- [x] Direct PostgreSQL schema, versioned migrations, repeatable content seed, local database launcher, and Docker alternative.
- [x] Real email-code verification, durable sessions, optional configured Google OAuth, onboarding, profiles, and server roles.
- [x] Persistent daily feeds, posts in every current UI format, basic screening, image storage, and posting allowances.
- [x] Server-side rating eligibility, separate impressions, scoring, verdict events, and retry-safe creator rewards.
- [x] Saves, replies, helpful marks, follows, poll votes, Circle memberships, reports, and activity read state.
- [x] Wellbeing history, rewards, rater calibration, author insights, admin decisions, algorithm settings, and audit records.
- [x] Replace browser-owned mutations with authorized API calls and visible request failures.
- [x] Development-only simulation and per-account date controls; personal reset preserves public evidence.
- [ ] Configure an actual mail sender and Google OAuth credentials when those external integrations are needed.

## Compound Lens implementation

- [x] Reused six actual trained GitHub video checkpoints with strict loading and source provenance.
- [x] English speech transcription, caption retrieval, structured transcript review, source quotation checks, and contextual audit.
- [x] Lens inspection UI with real job progress, signal breakdowns, source highlights, model disagreement, and report export.
- [x] PostgreSQL feedback, deduplicated reader estimates, optional reviewed manipulation labels, and versioned classifier training.
- [x] Local service setup and honest presentation cases documented in [LENS.md](LENS.md).
- [ ] Gather representative independent clips and labels to measure false positives and generalization.
- [ ] Confirm upstream checkpoint redistribution terms before distributing model files.

## Design thinking and startup pitch deck - 30 November 2026

- [x] Redesign the supplied pitch deck with Indian design personas, explicitly simulated survey examples, empathy-to-feature reasoning, the define/ideate/prototype/test sequence, current product screenshots, a campus pilot and proposed revenue streams.
- [x] Add editable survey data/chart and business tables, speaker notes and source citations, a transparent gross-revenue scenario, current backend/model coverage, and a link to the recorded demo. Export `artifacts/Compound_Design_Thinking_Pitch.pptx` with 20 main slides and six hidden appendix slides; preserve the original deck. Survey responses are synthetic, not completed research; pricing and commercial projections remain hypotheses.
- [x] Repair PowerPoint compatibility: replace the unsupported `utf8` XML encoding declaration with `utf-8` in generated package parts. Microsoft Open XML SDK opens and validates all 26 slides and the embedded survey workbook with zero schema errors. Save `Compound_Design_Thinking_Pitch_Fixed.pptx` and repair the earlier generated download. Native PowerPoint opening remains unverified in this execution session.
- [x] Create `artifacts/Compound_Pitch_Visual_Redesign.pptx` with a forest-green, ivory and lime theme, larger product screenshots, original cover/campus artwork, varied layouts and editable survey/chart/appendix evidence. Retain 20 main slides, six hidden appendix slides and explicit simulated-research/pricing disclosures; preserve previous versions.
- [x] Create `artifacts/Compound_Pitch_Bold_Edition.pptx` using Canva/Dribbble design references, original chrome/emerald 3D artwork, chartreuse/coral colours, oversized Impact headings, paper textures, layered app screenshots and manual-advance fades. Preserve editable text, five tables, the survey chart/workbook, speaker sources and research/business disclosures; retain prior decks.

## Pitch demo video - 30 November 2026

- [x] Produce a 4:51 English narrated pitch with actual app recordings, source-supported flagging, Creator Coach and recheck, intentional sessions, reflective feedback, Circles/Saved, draft recovery, and a real exit receipt.
- [x] Export 1080p MP4 with readable captions, branded graphics, a quiet synthesized soundtrack, separate subtitles, a cover image, and a timestamped rehearsal script. Preserve labels for reused real analyses and distinguish planned research from completed work. See [the video package](../artifacts/pitch-video/README.md).

## Creator Coach, guided presentation, and recovery - 29 November 2026

- [x] Add a private Creator Coach to owned posts awaiting review. Creators supply a matching title and factual details; optional AI orders those details and offers coaching notes. The server assembles every supplied fact verbatim, retaining qualifications instead of inventing a missing method or result.
- [x] Persist proposals, before/after content, source revision, provider provenance, and application history in PostgreSQL. Applying a draft uses the existing validated revision flow and schedules a separate real quality check. It cannot approve itself or overwrite another revision. Repeated application is idempotent; other accounts cannot read or apply a creator's proposal.
- [x] Add `/demo`, a five-chapter presentation: real session choice, a humorous example, withheld-payoff evidence, factual improvement and recheck, then voluntary exit and a real session receipt. Presentation examples live in owner-only analysis workspaces and never create public feed posts. Chapters are freely navigable, and starting another walkthrough preserves earlier workspaces.
- [x] Add `npm run demo:prepare` to compute/reuse real results for the exact presentation examples. Cached results are explicitly labelled. If the hosted reviewer is unavailable, facts-only coaching remains possible and matching prepared analyses may be reused; unmatched inputs never receive fabricated clearance.
- [x] Recover composer drafts through account-scoped IndexedDB, including text, format, topic, poll options, Spark scenes, image data, alt text, and video metadata. Ask explicitly before restoring an old draft; retain it on network/publishing failure, remove it after successful publication, and remove an emptied draft.
- [x] Add downloadable research guidance, a blank participant-observation sheet, and a blank content-evaluation template. `npm run lens:study -- --input=...` keeps labels out of model prompts and produces a three-way routing table plus failures. These are collection tools; no actual student study or independent evaluation has been fabricated.
- [x] Apply migration `009_creator_coach_and_presentations.sql`; add authenticated Coach/presentation endpoints with ownership checks, rate limits, source-version checks, and private persistence.

**Validation:** lint and the production build (including TypeScript checking) passed. A real creator post went from flag through factual coaching to a new revision and allow decision. All supplied facts were retained; duplicate application did not create another revision, stale application returned 409, and another account received 403/404. The browser completed all five guided chapters, restored the walkthrough after reload, and saved an actual early-exit receipt. Text/image/caption drafts restored; account isolation, clearing after successful publication, and removal of an emptied draft passed. With the hosted key absent only in an isolated validation process, prepared real analyses were reused, facts-only coaching was disclosed, and no presentation posts entered the public feed. The study runner rejected the unfilled template before inference. Desktop/mobile screenshots showed no runtime errors or horizontal overflow. No automated unit-test suite was added.

## Grounded findings and money-teaser correction - 27 November 2026

- [x] Fix a hosted contextual-review schema that permitted `supported=true` without a source citation. A finding is now either absent or a required numbered source reference with an explanation. Supported booleans are derived from these findings.
- [x] Resolve quotations on the server from the original numbered segments in both passes. Models select relevant source IDs; they do not rewrite quotation strings. Invalid references are rejected and require review. Preserve the existing strong-signal thresholds, contextual corroboration, partial-context holds, and human decisions under `compound-quality-2`.
- [x] Version the new source-reference contract as `compound-lens-rubric-13`, invalidating older cached analyses. No money/hashtag keyword blacklist or case-specific flag override was added.
- [x] Re-inspect the user's current ₹50,000 teaser with the actual hosted model. It returned flag in approximately 1.9 seconds, with a withheld-promise finding and source evidence in both passes. The stored post remains held from distribution; Studio displayed the flag and the new engine on desktop and mobile.
- [x] Extend the existing manual diagnostic examples with the supplied teaser, a delivered earnings explanation with an optional comment request, a critique quoting similar bait, and a fictional money-themed joke. Add case selection and optional pacing to the diagnostic CLI to respect provider limits.
- [x] Honor a short Groq Retry-After once within the existing shared deadline. Longer provider limits remain explicit failures/private review holds.

**Validation:** TypeScript, lint, and production build passed. All eight fresh diagnostic cases produced their expected routing: two flags, five allows, and one review. The actual saved post also flagged. The allowed cases included a detailed earnings explanation, a critique quoting similar bait, and a fictional money-themed joke. Desktop/mobile Studio checks showed no runtime errors or horizontal overflow. Diagnostic examples are manually labelled prototype cases, not an independent benchmark. No automated unit-test suite was added.

## Hosted review and latency - 27 November 2026

- [x] Move text/transcript review to Groq `openai/gpt-oss-20b`, using the server-only key in `.env.local`. Preserve the local trained video model, learned classifier, community evidence, quotation verification, and conservative publication gate.
- [x] Share a 20-second deadline across primary/context review, with one bounded repair for malformed structured output. Failures stay private for human review; there is no automatic fallback to the slow local LLM.
- [x] Bound the optional learned-classifier embedding request to five seconds and disclose unavailable classifier evidence. Separate hosted text queue lanes from the CPU video queue.
- [x] Add migration `008_lens_job_attempts.sql`, atomic job/publication updates, stale-job recovery during polling, and retry-attempt guards against late results. Preserve human decisions and content-revision checks.
- [x] Show authenticated hosted-model availability and actual provider provenance. Remove obsolete creator messages saying the model is disconnected or a completed check is still waiting.
- [x] Add a `--fresh` mode and timing/provenance fields to the existing manual diagnostic runner. Update LENS.md, BACKEND.md, the environment example, and upstream attribution.

**Observed live results:** the key and selected-model access worked. Four uncached diagnostic jobs completed in approximately 0.8-1.5 seconds with allow/flag/allow/review routing and learned classifier version 2. A separate text request through the app completed in 1.5 seconds. The existing 11-second video fixture completed in 32.3 seconds overall (29.1 seconds local video work, 0.7 seconds hosted review), compared with its earlier 93.4-second local-LLM run. These are workstation observations, not latency guarantees or independent accuracy claims.

**Recovery checks:** a missing key caused a failed job and a private review hold; restoring the key and retrying produced an allow decision. An orphaned job expired, its retry completed, and an obsolete attempt could not overwrite it. An aborted request produced MODEL_TIMEOUT. The creator's publish flow reached allow and the browser showed Hosted AI ready. No automatic unit-test suite was added.

**Validation:** TypeScript, lint, and the production build passed. Desktop/mobile browser checks showed the hosted provider and completed publication evidence, with no runtime errors or horizontal phone overflow. The API key was absent from the rendered page; temporary browser authentication artifacts were removed.

## Visual redesign - 27 November 2026

- [x] Replace the beige dashboard treatment with a light canvas, white surfaces, forest green accents, clearer typography, and quieter borders. Preserve light/dark themes and reduced-motion support.
- [x] Simplify primary navigation to Your space, Explore, Circles, Activity, and Saved; move creator, wellbeing, rewards, Lens, moderation, and settings into a quieter toolkit. Keep these destinations accessible through the mobile menu.
- [x] Rebuild the feed around people, original media, conversational notes, visible replies, private reflections, and bookmarks. Collapse session configuration into a compact adjustable strip. The first post starts at approximately 268px on a 390px-wide phone, compared with the previous 545px.
- [x] Replace Explore's article-heavy shelves with mixed social cards, explicit topic/format/search filters, newest-first ordering, and manual pages of twelve posts. No automatic loading or watch-time ranking.
- [x] Add a Circle directory with real membership totals and persistent join/leave controls, richer Circle conversations, a Saved destination using existing PostgreSQL bookmarks, and a calmer profile cover.
- [x] Add original generated creative imagery and a fictional seeded portrait. Serve optimized local WebP assets; keep provenance and full prompts in [public/demo/ASSETS.md](public/demo/ASSETS.md). Existing real member posts are not rewritten by seed refreshes. Illustrative posts and conversations remain labelled demo content.
- [x] Preserve the publication quality gate, fixed session pool and ranking rules, pause/resume, private reflections, clear exit, and saved receipts. Model behavior is unchanged by this visual work.

**Validation:** lint, TypeScript, and the production build passed (24 routes). Inspected desktop, phone, and dark-theme screenshots. Manual Chrome walkthroughs verified bookmark persistence, Circle membership persistence, search/format filtering, empty results, explicit pagination, session configuration, pause/resume, exit dialog, and mobile navigation. Feed layouts had no horizontal overflow at 320, 390, 768, and 1024px; the directory, Circle, Explore, Saved, and profile pages also fit a 390px phone. No browser runtime errors or broken images were observed in these walkthroughs. No automated test suite was added.

**Design references:** [Cosmos](https://www.cosmos.so/) for media prominence and spacious discovery; [Are.na](https://www.are.na/about) for human-organized connections. These informed the direction; Compound retains its own finite sessions and evidence-based quality gate.

## Social design and quality gate - 26 November 2026

- [x] Replace article-first feed cards with conversational notes, media-led cards, compact reading links, visible discussion entry points, and quieter session controls.
- [x] Add Everyday Life and Arts & Culture interests, original labelled demo moments, and functioning topic-based Circle pages with persistent membership, bounded conversations, and topic-aware composition.
- [x] Hold new posts privately until an allow decision. Apply the gate to daily assignments, session plans, Following, Explore, Circle lists, direct post access, and uploaded-media access. Illustrative seed content is an explicit exception, labelled in the UI.
- [x] Implement allow/review/flag decisions under `compound-quality-2`. Require source-grounded evidence from primary and contextual passes for strong automatic flags. Scores alone do not establish a violation.
- [x] Audit the actual audience promise and delivered payoff. Narrative, humor, and reviews can deliver value without practical instruction. Partial context, ungrounded quotations, missing media inputs, or material model disagreement lead to human review.
- [x] Creator quality panel with actual job progress, quoted evidence, private revision/recheck tools, and persisted appeals. Revisions receive a fresh identity; stale model output cannot publish a different revision or override a moderator.
- [x] Reasoned moderator decisions and appeal outcomes. An upheld human flag cannot be bypassed by a model rerun. Model flags alone do not reduce posting allowances.
- [x] Remove the timed publishing animation that previously implied quality checks had completed. Publishing now reports the actual gate state.
- [x] Add original diagnostic inputs in `ml/quality-cases.json` and the real-inference runner `npm run lens:evaluate`; results are saved locally with engine/version provenance.

**Observed routing:** the four diagnostic examples produced allow/flag/allow/review for an ordinary subscribe request, a deliberately withheld template, plant comedy, and an incomplete excerpt. Prepared bait/lesson/satire cases and a newly revised photography explanation were also inspected. These are original prototype checks, not an independent benchmark or a universal accuracy claim.

**Walkthrough:** a flagged post was unavailable to another reader; an allowed post was accessible. Insufficient text stayed private for human review. A creator appeal and moderator approval persisted; a flagged example was revised, re-inspected, and allowed. Browser checks covered mobile feed, Circle join/leave state, Studio evidence, creator appeal, moderator reasoning, and refusal of a model rerun after a human-upheld flag. No horizontal overflow or runtime errors were observed in those flows.

**Still required:** independent representative evaluation, stronger adversarial and coordinated-abuse resistance, durable production queues, and visual review for media that the available text pipeline cannot inspect. Local model failure leads to human review, never fabricated clearance. No automated unit-test suite was added.

**Design references consulted:** [Are.na connections](https://help.are.na/docs/getting-started/connections) for human-organized discovery, and [Bluesky composable moderation](https://bsky.social/about/blog/4-13-2023-moderation) for separating labels, review, and user-facing decisions. The implementation retains Compound's own visual system and finite-session rules.

## Implemented product differentiators - 26 November 2026

These are the three agreed features. Their UI and PostgreSQL behavior are now implemented.

- [x] **Intentional Sessions:** Learn, Relax, or Connect; 3/5/7/10/15-minute budgets; optional focus within chosen topics; transparent format/value/follow ranking; animated preview and per-post explanations. Changing controls reuses a fixed daily pool. Estimated content lengths determine plan size; the app does not pad a short selection.
- [x] **Lasting Value:** optional reflection reasons and private notes; entertainment and connection count as positive value; personal relevance feedback does not affect reach. Next-day reflections on read-and-saved content remain separate from immediate reactions and replace an eligible reader's earlier reach vote without adding another reader. Creator insights show value reasons and later feedback.
- [x] **The Complete Session:** persistent visible session controls, pause/resume, a chosen-time reminder, an optional private takeaway, and a saved receipt at `/session`. Early exit preserves unfinished content. Resuming reuses the same pool. Active time follows visible/focused interaction and stops after two idle minutes.
- [x] Remove future feed-completion and voting-agreement rewards; remove wellbeing streaks and finish-every-item prompts. Existing ledger history remains intact.
- [x] Manual-first Sparks, optional explicit auto-advance, background pause, a deliberate choice before another Spark, and a session exit inside the player.
- [x] Neutral priors for feed and reach decisions. Watch time, repeat plays, replies, and saves do not improve ranking; Lens remains separate supporting evidence. An automatic missing-payoff penalty requires a quorum of explicit eligible reader reasons plus negative community evidence.
- [x] Migration `005_intention_value_closure.sql`, authenticated session/feedback endpoints, receipt persistence, heartbeat deduplication, and later-reflection eligibility.

**Validation:** production build, TypeScript, and lint; actual API walkthrough of a stable pool, deduplicated feedback and time, personal-vs-reach evidence, early exit with no reward, receipt retry/resume, and next-day vote replacement. Browser walkthroughs cover desktop/mobile planning, reader reflection submission, recorded active time, and the private receipt. No horizontal mobile overflow or browser runtime errors were observed. No automated test files were created.

**Prototype limits:** ranking is a disclosed format-based heuristic, content lengths and active time are estimates, daily pools are finite, and seed/simulated evidence is labelled. The features have not been shown to prevent addiction. Representative user evaluation and abuse-resistant evidence collection remain future work.

## Current project assessment

The app already has considerable breadth. Extend the existing flows before adding more content formats or dashboards.

| Area | Already implemented | Main gap for the prototype |
| --- | --- | --- |
| Entry | Landing page, verified email-code entry, optional Google OAuth, topic onboarding | Configure external mail and Google when needed; distinguish fictional seed content |
| Daily experience | Intentional sessions, fixed daily pool, explainable ranking, Following | Evaluate the choices and explanations with users |
| Content | Articles, links, notes, images, YouTube embeds, polls, Sparks | Finish the core journey rather than adding formats |
| Feedback | Reflection reasons, private notes, later feedback, eligibility and deduplication | Add a dedicated saved-content library |
| Discovery | Search, topic filters, Canon shelves, suggested people | Feed generation can fall back to unselected topics |
| Creator experience | Composer, preview, quotas, Studio, reach ladder, simulated reader reactions | Draft recovery and predictable demo scenarios |
| Wellbeing | Recorded activity, optional takeaways, private exit receipts; no consumption streaks | Evaluate whether endings feel complete |
| Community | Follow controls, Circle membership toggles, activity list | Circles have no dedicated community experience |
| Moderation | Server reports, admin decisions, algorithm settings, and optional real Compound Lens models | Validate model generalization; complete creator appeals |

Source entry points: [store](src/lib/store.ts), [feed builder](src/lib/feed.ts), [scoring](src/lib/scoring.ts), [types](src/lib/types.ts), [daily feed](src/app/%28app%29/feed/page.tsx), [reader](src/app/%28app%29/p/%5Bid%5D/page.tsx), [Studio](src/app/%28app%29/studio/%5Bid%5D/page.tsx), and [wellbeing](src/app/%28app%29/wellbeing/page.tsx).

## P0 Build next

Complete these five product improvements next, extending the PostgreSQL-backed flows where shared state is involved.

### 1 Intentional sessions and an early exit

- [x] Let the reader choose an intention such as Learn, Relax, or Connect, and a 3, 5, 7, 10, or 15 minute budget before starting.
- [x] Use the selected topics and estimated content lengths to suggest a manageable session. Allow fewer posts when suitable content is scarce; never pad the feed with unrelated topics.
- [x] Show a calm time reminder and an always available **Done for now** action. Preserve unfinished posts without marking them read or negatively rated.
- [x] Track active session time across Today, Following, Explore, posts, and Sparks. Pause while the page is hidden or the session is explicitly paused; do not use duration as a ranking signal.
- [x] Persist the session across navigation and reloads. Keep the daily feed stable; changing an intention must not generate unlimited fresh recommendations.

**Demo acceptance:** choose 5 minutes, read one item, stop early, reload, and resume the remaining items. Stopping early produces a neutral summary with no lost points or broken streak.

**Start in:** `src/lib/types.ts`, `src/lib/store.ts`, `src/lib/feed.ts`, `src/components/app-shell.tsx`, feed and settings pages.

### 2 Saved content library

- [ ] Add a clearly discoverable **Saved** destination using the existing `saved` IDs and `toggleSave` action.
- [ ] List saved posts with topic, format, estimated reading time, and an unsave action. Include topic filtering and a useful empty state.
- [ ] Let readers reopen saved content directly, without regenerating the daily feed or changing its reach through a personal rating.
- [ ] Keep saved content after a reload and handle deleted or unavailable posts gracefully.

**Demo acceptance:** save an article from Today, find and read it in Saved, reload, then unsave it. Reuse the implemented `/saved` and save mutation APIs; no collection hierarchy is needed.

**Start in:** `src/lib/store.ts`, `src/components/app-shell.tsx`, existing post cards; add a `/saved` page.

### 3 Make reflective feedback match the product promise

- [x] Distinguish personal feedback from ratings eligible to affect reach. Only assigned, opened items supply reach evidence; feedback on other posts stays personal.
- [x] Enforce eligibility on the server for every client entry point; update the reader's confirmation to distinguish personal feedback.
- [x] Record an assigned item's exposure once when opened, separately from rating.
- [x] Keep rating changes idempotent so they cannot manufacture viewers or duplicate promotion rewards.
- [x] Offer an optional reason for negative feedback, such as misleading promise, repetition, or simply not relevant. Personal taste alone must not become a moderation violation.
- [x] Keep insufficient evidence distinct from confirmed junk; low traction alone brings no penalty.

**Demo acceptance:** rate an unassigned post from Explore and show that its reach evidence stays unchanged. Open and rate an assigned post, change the rating, and show exactly one exposure and one current vote. A below-quorum post receives no penalty.

**Start in:** `src/lib/store.ts` (`ratePost`, `applyRating`, `openPost`), `src/lib/scoring.ts`, `src/components/social.tsx`, reader and Spark components.

### 4 Make leaving feel like success

- [x] Remove the wellbeing streak and the Merit reward for consuming the entire feed. Retain creator rewards for valuable content if useful to the demo.
- [x] Give **Done for now** and the caught-up state a clear stopping action, a brief summary, and optional private reflection. Keep further browsing secondary.
- [x] Move **Jump to tomorrow**, reset, simulation, and moderation controls into a labelled demo area. They should not appear as ordinary ways to keep consuming.
- [x] Keep Sparks bounded and require a deliberate action to start another Spark. Offer manual scene advancement, persistent pause, and pause when the page is hidden. The current player already stops between Sparks; preserve that behavior.
- [ ] Let users hide public rating totals and social proof while reading. Use private feedback rather than popularity pressure as the main interaction.

**Demo acceptance:** leave after one post or finish the selection; both paths feel complete. No streak, completion points, automatic next Spark, or prominent new-feed action pulls the reader back in.

**Start in:** `src/app/(app)/feed/page.tsx`, wellbeing and rewards pages, `src/components/spark-player.tsx`, `src/components/social.tsx`, `src/lib/store.ts`.

### 5 Repeatable and honest demo scenarios

- [ ] Add a labelled demo panel with reset and reproducible scenarios: valuable content earns reach, low traction stays unpenalized, confirmed bait receives a penalty, and a reader stops early.
- [x] Use a per-account server date for daily feed generation, posting quotas, and current reading history, with development-only time advance.
- [ ] Reuse Studio's simulated readers with fixed scenario inputs so the same actions reliably demonstrate the same outcome.
- [ ] Add resettable presentation scenarios on top of actual format and exact-text duplicate checks. Use Compound Lens for actual AI evidence and keep simulated reader reactions labelled.
- [ ] Mark seeded statistics, testimonials, and social proof as illustrative demo data. Provide one-click demo entry without implying that an email was sent or a real Google account was authenticated.
- [ ] Finish handling upload and connection failures without losing a draft. Include an offline fallback for remote media used in the presentation.

**Demo acceptance:** reset and complete the reader and creator walkthrough twice with consistent results and no external account, API key, email, or live AI dependency.

**Start in:** `src/lib/seed.ts`, `src/lib/store.ts`, `src/lib/utils.ts`, login, composer, settings, and Studio pages.

## P1 Add after the core demo works

These are optional extensions. Choose the one that best supports the presentation rather than building all of them.

### 6 Private takeaways and delayed reflection

- [ ] Let a reader save a short private takeaway with a post and optionally mark **Tried this** later.
- [ ] Surface one dismissible **Still glad you read this?** card from previously saved or positively rated content. Use the demo clock to demonstrate a later visit.
- [ ] Show takeaways and reflections in Saved or wellbeing. Skip points, mandatory journaling, and push reminders.

**Done when:** one post can be read, annotated, revisited, and reflectively endorsed across a simulated week. This demonstrates lasting value beyond an immediate reaction.

### 7 One functioning Circle

- [x] Turn one existing Circle into a page with a purpose, community rules, a small seeded post list, a discussion prompt, and join or leave behavior.
- [x] Connect its posts and replies to existing components. Keep a finite list with a visible end.
- [ ] Describe membership and activity counts as demo data; skip live chat, presence, and member administration.

**Done when:** joining a Circle leads to a usable content and conversation experience, rather than just toggling membership.

### 8 Creator drafts and improvement feedback

- [ ] Autosave a text or link draft locally and restore it after navigation or reload.
- [ ] Add a simple **What will the reader get from this?** prompt and a plain preview of the title, promised value, source, and content.
- [ ] Use an original demo script and actual Compound Lens evidence to demonstrate a concrete title improvement and revised preview.

**Done when:** a creator can recover unfinished writing and improve a misleading title before publishing. No live AI integration or new editor framework is required.

### 9 Personal content controls and a visible report outcome

- [ ] Add **Less like this** and mute-author actions, with undo and a settings list. Keep these separate from reporting harmful content.
- [ ] Make reports collect a reason and appear in the existing local moderation queue. Demonstrate one review decision and a creator explanation.
- [ ] Filter held or removed posts consistently from Today, Following, Explore, and saved-content views, while explaining unavailable items.
- [ ] Honor topic selections consistently: the current `buildFeed` falls back to every topic when the selected-topic pool is smaller than the feed size.

**Done when:** muting changes the reader's experience without penalizing the author, and a report has a traceable simulated outcome.

### 10 Calm activity preferences

- [ ] Add local preferences for reply activity, creator decisions, and reward activity, including an option to hide unread badges.
- [ ] Preview an optional digest inside the app using existing activity data. Keep push, email delivery, and background scheduling out of the prototype.

**Done when:** preferences visibly change the activity list and badges, without generating new alerts to reengage the user.

## Defer beyond this prototype

- Microservices, distributed job queues, realtime delivery, and production-scale hosting infrastructure.
- Production-scale AI moderation, robust originality detection, and automated fact checking. Local transcript review, embeddings, and transcription are now available through Compound Lens.
- Payments, subscriptions, creator cash payouts, paid reach, staking, and confidence bets.
- Native mobile apps, live chat, DMs, realtime presence, and large community administration.
- More post formats, recommendation models, complex learning tracks, leaderboards, streaks, and referral rewards.

The existing startup and technical plans remain reference material; the implemented backend and these remaining product tasks define this prototype milestone.

## Prototype completion checklist

- [ ] Reader journey: enter demo, choose topics and session intention, read, rate, save, stop early, and revisit Saved.
- [ ] Creator journey: compose, see simulated screening, open Studio, run a repeatable audience scenario, and inspect the reach explanation.
- [ ] Fairness journey: an unassigned personal rating cannot change reach, repeated actions do not duplicate evidence or rewards, and insufficient ratings cause no penalty.
- [ ] Healthy-use journey: stop at any point, retain unfinished content, pause Sparks, and use Explore without bypassing session reminders.
- [ ] Sparse and empty states: too few posts in selected topics, empty Saved, no followed authors, unavailable content, and no search results remain usable.
- [ ] Check the main journeys at mobile and desktop widths, with light and dark themes, keyboard navigation, visible focus, and reduced motion.
- [ ] Confirm prototype claims match simulated behavior and distinguish seeded history from the current user's activity.
- [ ] Rerun lint, TypeScript, and production build checks after changes. Verify rating eligibility, duplicate effects, session persistence, and demo-clock behavior through manual API walkthroughs. Do not add automated test files unless requested.

Baseline on 22 November 2026: `npm run lint` and `tsc --noEmit --incremental false` pass. This assessment used source inspection and those checks; the browser journeys above still need visual verification.

## Design references

The priorities above are product recommendations for this prototype, not evidence that its design prevents addiction. The [Center for Humane Technology's discussion of attention incentives](https://www.humanetech.com/the-cht-perspective) informs the review of stopping cues and rewards. [W3C guidance on pausing moving and updating content](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) supports giving readers control over timed content; it does not establish that the app is accessible or non-addictive.
