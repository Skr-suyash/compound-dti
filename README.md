# Compound

A social platform prototype built around explicit intentions, lasting reader value, and sessions that end. PostgreSQL owns the shared state.

See [BACKEND.md](BACKEND.md) for database setup, authentication, feature coverage, API routes, and configuration. See [TODO.md](TODO.md) for the product roadmap.

Open `/demo` for the private guided walkthrough: choose a session, inspect humor and bait with actual model results, add supplied facts with Creator Coach, recheck, and leave with a real receipt. Run `npm run demo:prepare` before presenting to prepare matching real cached results. These examples never become public feed posts.

Creator Coach is also available in the quality panel of your own flagged/review-held posts. It preserves your supplied facts and sends a changed draft through the actual publication gate. The composer saves unfinished drafts on this device and offers explicit restoration, including uploaded images.

Blank research materials are in [public/demo/research-kit.md](public/demo/research-kit.md). After collecting and labelling fresh examples, use `npm run lens:study -- --input=.local/my-content-study.json`; this does not replace real participant observation or establish universal model accuracy.
The three implemented differentiators and their validation are logged in [TODO.md](TODO.md#implemented-product-differentiators---26-november-2026). Open `/feed` for session planning and `/session` for your private receipt. Run `npm run db:migrate` when updating an existing local database.

See [LENS.md](LENS.md) for the trained video-model integration, publication quality gate, creator appeals, diagnostic inference, and judging walkthrough. The latest social-design and quality-gate implementation is logged in [TODO.md](TODO.md#social-design-and-quality-gate---26-november-2026).

## Run locally

Install Node.js 20.9 or newer and run `npm ci` from the repository root. Complete the one-time [model setup](LENS.md#start-the-demo), including the Python environment, video checkpoints, Ollama embeddings and Groq key. Then start the complete prototype in one terminal:

```powershell
npm run dev:all
```

This starts PostgreSQL, the Lens video worker and Next.js, and starts Ollama when needed. It waits for services, applies database migrations and seeds a new database. Existing databases are migrated without reseeding, and already running services are reused. Press Ctrl+C to stop services created by this command; services you started separately stay running.

To run services separately, use `npm run db:local`, `npm run lens:worker` and `npm run dev` in separate terminals. On first setup, run `npm run db:setup` after PostgreSQL starts. Ollama must also be running for embeddings.

Open [http://localhost:3000](http://localhost:3000). The local launcher creates development settings in `.env.local`; keep that file private. Add your own `GROQ_API_KEY` there for hosted content review. Use [.env.example](.env.example) and [BACKEND.md](BACKEND.md) when connecting an existing PostgreSQL server or configuring email delivery.

To move the existing local data to hosted PostgreSQL, use `npm run db:cloud -- backup`, configure the private `CLOUD_DATABASE_URL`, then follow the [cloud migration steps](BACKEND.md#move-all-existing-data-to-hosted-postgresql). The migration verifies every table before switching the app and preserves the original local database. Neon uses a pooled `DATABASE_URL` for the app and `DATABASE_URL_UNPOOLED` for schema commands and backups; both remain in the private environment file.

## Pitch and recorded demo

The latest [editable pitch deck](artifacts/Compound_Pitch_Bold_Edition.pptx) and [4:51 narrated demo video](artifacts/pitch-video/Compound_Pitch_Demo.mp4) are included in [artifacts](artifacts/README.md). The deck contains 20 main slides and six hidden appendix slides. Research figures are explicitly simulated, and commercial plans remain proposals.

The application source, migrations and demo assets are included. API credentials, local databases, uploaded content, downloaded model weights, session cookies and build caches remain outside version control.

## Checks

Run `npm run lint` and `npm run build` before sharing changes. `npm run typecheck` checks TypeScript separately.
