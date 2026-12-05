<div align="center">

<h1>Compound</h1>

*A social platform prototype built around explicit intentions, lasting reader value, and sessions that end. Don't optimize for attention—optimize for discovery.*

[![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Ollama](https://img.shields.io/badge/Ollama-000000?style=for-the-badge&logo=ollama&logoColor=white)](https://ollama.com/)
[![Groq](https://img.shields.io/badge/Groq-F55036?style=for-the-badge&logo=groq&logoColor=white)](https://groq.com/)
[![Lens AI](https://img.shields.io/badge/Lens_AI-4F46E5?style=for-the-badge&logo=openai&logoColor=white)](LENS.md)

</div>

## The Problem vs. The Compound Solution

| Traditional attention traps | Compound discovery engine |
|---|---|
| Infinite scroll keeps users drifting without an endpoint | Human-curated daily digest gives readers a clear, finite beginning and end |
| Rage-bait rewards outrage over understanding | Publication quality gates value context, evidence, and meaningful payoffs |
| Dopamine burnout turns healthy curiosity into compulsive use | Bounded 12-post sessions create a hard stop and preserve reader agency |
| Small creators remain hidden behind engagement-based ranking | First-Look creator reach gives promising new voices their first real audience |
| Social feeds optimize for time spent | Rotating cohort rooms turn discovery into small, meaningful peer interaction |

## 6-Step User Journey

```mermaid
flowchart LR
    A[Join] --> B[Choose Interests]
    B --> C[Discover Curated Content]
    C --> D[Meet Cohort Peers]
    D --> E[Meaningful Interaction]
    E --> F[All Caught Up - Hard Stop]
```

## Publication Quality Gate

```mermaid
flowchart LR
    N[Next.js] --> P[PostgreSQL]
    N --> L[Lens Video Worker]
    N --> O[Ollama Embeddings]
    N --> G[Creator Coach - Groq]
    L --> Q[Publication Quality Gate]
    O --> Q
    G --> Q
    Q --> P
```

## Design & Research Posters

| The Brainrot Problem | The Compound Solution |
|---|---|
| [![The Brainrot Problem](docs/images/problem-poster.jpg)](docs/images/problem-poster.jpg) | [![The Compound Solution](docs/images/solution-poster.png)](docs/images/solution-poster.png) |
| Short-form attention harm, cognitive effects, and why it matters | Human curation, First-Look reach, cohort rooms, and bounded sessions |

## Explore the prototype

A social platform prototype built around explicit intentions, lasting reader value, and sessions that end. PostgreSQL owns the shared state.

See [BACKEND.md](BACKEND.md) for database setup, authentication, feature coverage, API routes, and configuration. See [TODO.md](TODO.md) for the product roadmap.

Open `/demo` for the private guided walkthrough: choose a session, inspect humor and bait with actual model results, add supplied facts with Creator Coach, recheck, and leave with a real receipt. Run `npm run demo:prepare` before presenting to prepare matching real cached results. These examples never become public feed posts.

Creator Coach is also available in the quality panel of your own flagged/review-held posts. It preserves your supplied facts and sends a changed draft through the actual publication gate. The composer saves unfinished drafts on this device and offers explicit restoration, including uploaded images.

Blank research materials are in [public/demo/research-kit.md](public/demo/research-kit.md). After collecting and labelling fresh examples, use `npm run lens:study -- --input=.local/my-content-study.json`; this does not replace real participant observation or establish universal model accuracy.

The three implemented differentiators and their validation are logged in [TODO.md](TODO.md#implemented-product-differentiators---26-november-2026). Open `/feed` for session planning and `/session` for your private receipt. Run `npm run db:migrate` when updating an existing local database.

See [LENS.md](LENS.md) for the trained video-model integration, publication quality gate, creator appeals, diagnostic inference, and judging walkthrough. The latest social-design and quality-gate implementation is logged in [TODO.md](TODO.md#social-design-and-quality-gate---26-november-2026).

## Run locally

### Prerequisites

| Requirement | Setup |
|---|---|
| Node.js | Install Node.js 20.9 or newer |
| Dependencies | Run `npm ci` from the repository root |
| Python environment | Complete the one-time [Lens model setup](LENS.md#start-the-demo) |
| Video checkpoints | Download the required [Lens](LENS.md) classifier checkpoints |
| Ollama embeddings | Install and run Ollama with the embedding model |
| Hosted review | Add `GROQ_API_KEY` to the private `.env.local` file |

Use [.env.example](.env.example) and [BACKEND.md](BACKEND.md) when connecting an existing PostgreSQL server or configuring email delivery.

### Unified launcher

Start the complete prototype from one terminal:

```powershell
npm run dev:all
```

This starts PostgreSQL, the Lens video worker, Next.js, and Ollama when needed. It waits for services, applies database migrations, and seeds a fresh database. Existing databases are migrated without reseeding, and already running services are reused.

Press Ctrl+C to stop services created by this command. Services started separately remain running.

Open [http://localhost:3000](http://localhost:3000).

### Individual services

Run these commands in separate terminals when you need explicit control:

| Service | Command | When to use it |
|---|---|---|
| PostgreSQL | `npm run db:local` | Start the local database |
| Lens worker | `npm run lens:worker` | Start local video analysis |
| Next.js | `npm run dev` | Start the web application |
| Database setup | `npm run db:setup` | Perform first-time PostgreSQL setup |
| Database migration | `npm run db:migrate` | Update an existing local database |

The local launcher creates development settings in `.env.local`; keep this file private. Ollama must remain running for embedding-based features.

## Key routes & walkthroughs

| Route or feature | Purpose |
|---|---|
| `/demo` | Private guided walkthrough. Run `npm run demo:prepare` to prepare matching cached model results for presentation. |
| `/feed` | Plan a bounded session and review the curated 12-post daily digest. |
| `/session` | View the private receipt for a completed session. |
| Creator Coach | Preserve supplied facts, re-run changed drafts through the real publication gate, and restore unfinished drafts or uploaded images locally. |

## Documentation & research map

| Resource | What it covers |
|---|---|
| [BACKEND.md](BACKEND.md) | PostgreSQL setup, authentication, feature coverage, API routes, and configuration |
| [LENS.md](LENS.md) | Trained video integration, publication quality gate, creator appeals, diagnostic inference, and the judging walkthrough |
| [TODO.md](TODO.md) | Implemented differentiators and the evolving product roadmap |
| [public/demo/research-kit.md](public/demo/research-kit.md) | Blank research materials for collecting and labelling fresh examples |

After a study run, use:

```powershell
npm run lens:study -- --input=.local/my-content-study.json
```

This is a research workflow, not a replacement for participant observation or proof of universal model accuracy.

## Cloud migration

Move existing local data to hosted PostgreSQL:

```powershell
npm run db:cloud -- backup
```

Configure the private `CLOUD_DATABASE_URL`, then follow the [cloud migration steps](BACKEND.md#move-all-existing-data-to-hosted-postgresql). The migration verifies every table before switching the app and preserves the original local database.

For Neon:

| Environment variable | Use |
|---|---|
| `DATABASE_URL` | Pooled connection for the application |
| `DATABASE_URL_UNPOOLED` | Direct connection for schema commands and backups |

Keep both values and `CLOUD_DATABASE_URL` private in the environment file.

## Pitch and recorded demo

| Material | Summary |
|---|---|
| [Editable pitch deck](artifacts/Compound_Pitch_Bold_Edition.pptx) | 20 main slides plus 6 appendix slides |
| [Recorded demo](artifacts/pitch-video/Compound_Pitch_Demo.mp4) | 4:51 narrated demo |
| [Artifacts index](artifacts/README.md) | Supporting files and presentation resources |

Research figures are simulated, and commercial plans remain proposals. API credentials, local databases, uploaded content, downloaded model weights, session cookies, and build caches remain outside version control.

## Checks

Run these verification commands before sharing changes:

```powershell
npm run lint
npm run typecheck
npm run build
```
