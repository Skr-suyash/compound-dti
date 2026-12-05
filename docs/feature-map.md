# Compound — complete feature map

Mapped from the current code on 5 December 2026: 22 screens in `src/app`, about 70 API endpoints in `src/server/router.ts` and `src/server/lens/router.ts`, and the server logic behind them.

**Native column**: how hard each feature is in a native phone app that talks **directly to the hosted database** (no server in between).
- 🟢 **Direct**: database reads and writes only. Ports straight over.
- 🟡 **Extra work**: needs an outside service called from the phone (Groq), or heavy logic that has to be rewritten in the app.
- 🔴 **Can't run on a phone**: needs the Python/PyTorch worker, Ollama, or something a phone can't host.

---

## 1. Accounts and sign-in

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Landing page | Marketing page: "a feed that ends", reach ladder explainer, three rules, join the pilot | `/` | 🟢 |
| Email sign-in | Six-digit code, expires, 5 attempts, throttled. Dev mode shows the code on screen (no email server configured) | `/login` | 🟢 code shown on screen, as in dev mode today. Real email needs a mail service |
| Google sign-in | OAuth with PKCE | `/login` | 🟡 needs native Google Sign-In setup (Google Cloud client ID for Android) |
| Onboarding | Name, unique handle, bio, 1–4 topics, 18+ agreement, intro to "three things that make Compound different" | `/onboarding` | 🟢 |
| Sign out | Revokes the session | menu | 🟢 |
| Roles | Admin emails get moderator role on first sign-in | — | 🟢 |

## 2. Today: the intentional daily session (core differentiator)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Session planning | Pick intention (Learn / Relax / Connect), time budget (3/5/7/10/15 min) and optional focus topic. Re-planning reuses the same daily pool | `/feed` | 🟢 |
| Daily selection | One persistent feed per user per IST day: ranked slots + discovery slots + Canon. Ranking = 65% format fit, 25% reader value, 10% followed authors. Unopened items roll over, opened/skipped are excluded | `/feed` | 🟡 ranking logic (~250 lines in `intentional.ts`/`state.ts`) rewritten in the app |
| "Why this is in your space" | Explanation for each pick | `/feed` | 🟢 |
| Session timer | Counts only visible, focused, non-idle time. Survives navigation. Heartbeats every few seconds, deduplicated | everywhere | 🟢 |
| Pause / resume | Stops/starts counting | header | 🟢 |
| Stopping cue | At the chosen time, a gentle "good place to leave it" (no lockout) | `/feed` | 🟢 |
| Done for now + receipt | Finish early or on time, optional private takeaway, private session receipt (last 14 kept) | `/session` | 🟢 |
| Resume selection | Return to the same daily pool after finishing | `/session` | 🟢 |
| Feed complete | Marks a fully rated/skipped feed done | `/feed` | 🟢 |
| Sparks strip | Separate small selection of Sparks (short slide posts) | `/feed` | 🟢 |

## 3. Posts and reading

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Post types | Text, link, video reference, image, Spark (animated slides with themes), note, poll | everywhere | 🟢 (video = link/embed only) |
| Post detail | Full post, author box, copy/share link | `/p/[id]` | 🟢 |
| Spark player | Full-screen slide player, manual play | `/sparks/[id]` | 🟢 |
| Reading events | Records opened / skipped / watched / reading seconds | auto | 🟢 |
| Reflective rating | "Was this worthwhile?" -1 / 0 / +1 / +2 with a reason and private note. Replaces the like. Authors can't self-rate | `/p/[id]` | 🟢 |
| "Simply not for me" | Personal taste, kept separate from reach evidence | `/p/[id]` | 🟢 |
| Later reflection ("Still worthwhile?") | On a later day, re-judge a saved+opened post. Replaces earlier contribution, never double counts | `/feed` | 🟢 |
| Save / Saved shelf | Save, unsave, Saved library | `/saved` | 🟢 |
| Replies | Comments up to 5,000 chars, "helpful" marks (not on your own) | `/p/[id]` | 🟢 |
| Polls | One vote per account, change vote atomically | `/p/[id]` | 🟢 |
| Report | Clickbait / misinformation / harassment / spam / unsafe / other | `/p/[id]` | 🟢 |
| Images | JPEG/PNG/WebP, 4 MB, stored in the database, only shown when allowed | everywhere | 🟢 |

## 4. Reach, verdicts and rewards (scoring engine)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Reach ladder | Stage 0→3. Every post gets a fair first audience, climbs only if readers say worth it | Studio | 🟡 Bayesian scoring (`content.ts`, ~930 lines) rewritten in the app |
| Verdicts | testing / valuable / stopped / insufficient / junk, with quorum and thresholds | Studio | 🟡 same |
| Merit & Cred | Ledger: stage rewards, junk penalties, reversals, Merit per 10 calibrated ratings, Cred per topic | `/rewards` | 🟡 same |
| Posting allowance | "Free to post, costly to bait": daily limit from base + merit, minus junk | `/create`, `/rewards` | 🟡 same |

## 5. Creating

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Composer | All post types; Spark slide editor (themes, animated visuals, add/remove slides); poll options; image upload with resize | `/create` (1,089 lines) | 🟢 large UI but plain data |
| Live preview | Preview before publishing | `/create` | 🟢 |
| Draft recovery | Unfinished draft saved on device, restore/discard | `/create` | 🟢 |
| Posts left today | Shows remaining allowance | `/create` | 🟢 |
| Basic screening | Format checks, exact-duplicate detection (held for review, no penalty) | auto | 🟢 |
| Edit before release | Revise title/body while pending; triggers a fresh check | Studio | 🟢 |
| Delete post | Author or admin | Studio | 🟢 |

## 6. Quality gate and Creator Coach (AI)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Publication quality gate | Every new post is checked by Groq (`openai/gpt-oss-20b`) for bait: promise vs payoff, engagement requests. Distribution paused until "allow" | auto | 🟡 Groq called from the phone (API key inside the app) |
| Quality panel | Creator sees verdict, quoted evidence, rubric | `/studio/[id]` | 🟢 display |
| Request recheck | Fresh inspection, rate limited | Studio | 🟡 Groq |
| Appeal | Creator explains, one pending per post, goes to a human | Studio | 🟢 |
| Creator Coach | Creator supplies facts, AI orders them into a revised draft (facts kept verbatim), apply once, then real recheck | Studio, `/demo` | 🟡 Groq |

## 7. Compound Lens (content analysis lab)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Text/transcript inspection | Paste title + transcript or import .txt/.srt/.vtt; Groq reviews every segment; shows promise, payoff, quoted evidence, signal strength | `/lens` (1,604 lines) | 🟡 Groq |
| YouTube captions | Fetch captions for a YouTube link | `/lens` | 🔴 done by the Python worker (could be rewritten, but YouTube blocks this often) |
| Video upload analysis | MP4/WebM/MOV up to 50 MB: trained EfficientNet + DistilBERT + Whisper 3-fold ensemble, fold disagreement, fusion gates | `/lens` | 🔴 needs PyTorch worker |
| Learned community classifier | Ollama `nomic-embed-text` embeddings + fitted logistic head; train next version | `/lens`, admin | 🔴 needs Ollama |
| Training corrections | Users suggest corrections, moderator approves, "Train next version" | `/lens` | 🔴 depends on classifier |
| Three demo stories | Prepared cases (The missing secret / Small lesson, real payoff / Let people have fun) | `/lens` | 🟡 Groq (cached results can be read from the database 🟢) |
| Recent inspections, retry, evidence report download | Job history, retry failed, JSON report | `/lens` | 🟢 |

## 8. Social and discovery

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Explore | Search, topic filter (coding, careers, design, science, finance, life, arts), format filter, pages | `/explore` | 🟢 |
| Canon | Posts that earned permanent status | `/explore`, profiles | 🟢 |
| Following | Follow authors, following feed | `/u/[handle]` | 🟢 |
| Profiles | Author page, worth-it rate, Canon posts, topic reputation | `/u/[handle]` | 🟢 |
| Circles | Topic communities: catalog, join/leave, member counts, conversation page, compose into a Circle | `/circles`, `/circles/[id]` | 🟢 |
| Activity | Replies to you, verdict changes, rewards, unread marker | `/activity` | 🟢 |

## 9. Creator Studio and personal insight

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Studio overview | Your posts, stage, verdict, worth-it rate, merit | `/studio` | 🟢 |
| Post insights | Reach ladder, confidence (pessimistic/best/optimistic), rating distribution, screening, engagement, history | `/studio/[id]` | 🟢 display (numbers come from the scoring engine) |
| Simulate readers | Dev tool: "Send 12 readers" to your post | `/studio/[id]` | 🟡 needs scoring engine |
| Time well spent | Minutes/day for 14 days, where time went, rated worth it, finished on your terms, last 4 weeks | `/wellbeing` | 🟢 |

## 10. Guided demo (presentation mode)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Walkthrough | Chapters: choose a session → fun example → bait example with real check → Creator Coach → real receipt. Private, never public | `/demo` | 🟡 Groq for the live check; cached results 🟢 |
| Research kit | Research guide, observation sheet, content template | `/demo` | 🟢 static |

## 11. Moderation (admins)

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Held-for-review queue | Approve / remove / restore | `/admin` | 🟢 |
| Quality decisions | Allow / review / flag with mandatory reason, audited | `/admin` | 🟢 |
| Reports | Open reports, resolve | `/admin` | 🟢 |
| Algorithm controls | Daily feed size, discovery share, quorum, promotion bar, junk bar, base posting limit, live preview | `/admin` | 🟢 |
| Platform health | Worth-it rate, regret rate, caught by moderation, posts by verdict, ladder distribution | `/admin` | 🟢 |
| Audit log | Last 100 actions | `/admin` | 🟢 |

## 12. Settings and prototype controls

| Feature | What it does | Screen | Native |
| --- | --- | --- | --- |
| Profile and topics | Edit name, bio, topics (apply next day) | `/settings` | 🟢 |
| Appearance | Light/dark, follows system | `/settings` | 🟢 |
| Jump to tomorrow | Dev: advance your day to test later reflections | `/settings` | 🟢 |
| Reset demo data | Reset your private browsing state | `/settings` | 🟢 |

---

## Summary

| | Count | Notes |
| --- | --- | --- |
| 🟢 Direct | ~60 features | Plain database reads/writes and UI |
| 🟡 Extra work | ~15 features | Groq calls from the phone (quality gate, Coach, Lens text, demo), plus rewriting the feed ranking and reach/verdict/merit scoring engine inside the app |
| 🔴 Can't run on phone | 4 features | Video analysis, YouTube captions, learned classifier, its training. All need the Python worker or Ollama |

**Biggest native risks**
1. **Server logic moves into the app.** Feed ranking, the Bayesian reach engine, rewards and the quality gate are ~3,000 lines of server code that must be ported and kept consistent. Two phones writing at once lose the server's transaction guarantees unless the app uses database transactions carefully.
2. **Direct database access from a phone.** Works over HTTPS if the database is Neon (serverless driver) or Supabase (REST). A plain Postgres host needs a native TCP module. The database password and Groq key ship inside the APK (accepted: demo only).
3. **Size.** The web app is ~13,000 lines of screens and server code. A full native port is weeks of work; a staged port (core first) gets a working demo much sooner.
