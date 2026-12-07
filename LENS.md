# Compound Lens demo and model guide

Compound Lens combines a reused trained video classifier, a hosted transcript reviewer, a small locally trained classifier, and actual community feedback. It is a working research prototype for English content. It does not establish that a clip causes addiction or that a universal brainrot definition has been solved.

## Gemini review and fact-checking

The web backend defaults to Gemini 3.5 Flash-Lite for transcript review and Creator Coach. Lens searches the web through [Tavily](https://www.tavily.com/pricing) for material claims, then asks Gemini to assess the returned evidence. Reports show the source links cited in the review. Set a server-side Tavily key on the free tier for up to 1,000 basic searches per month. Unverified or disputed material claims and suspected deceptive or undisclosed promotion route to human review under `compound-quality-3`. Attention flags still require corroborated transcript evidence. The reviewer and contextual pass share a 120-second default deadline. Local video inference and embeddings run as before.

## Full transcript coverage - 4 December 2026

The transcript reviewer now receives every accepted source segment, including the ending. It no longer selects only 40 beginning/middle/end segments or silently skips text after 11,000 characters. Compact numbered source lines retain the exact IDs used to verify quotations. Reports record reviewed and total segment/character counts under `transcriptCoverage`; rubric 14 invalidates earlier sampled-analysis caches while retaining reader-feedback identity.

Fetching a full available English YouTube caption track now marks that transcript complete. A nonblocking scope note explains that frames and non-speech audio were not inspected; caption-only input no longer automatically forces human review. Explicitly incomplete user excerpts, failed source verification, ambiguous payoff and missing inputs still require review. The pipeline reviews the whole accepted transcript or returns an explicit size/context error, rather than substituting a sample and presenting a verdict.

The reported computer-science video was re-inspected with all 429 caption segments and all 15,653 transcript characters. Its real result changed from review to allow, with about 1.1 seconds of hosted semantic review. Original diagnostic inputs still routed allow/flag/allow/review for useful content with an optional subscribe request, withheld instructions, comedy and an explicitly incomplete excerpt. These are prototype checks, not an independent accuracy benchmark.

## Hosted review - 27 November 2026

The original hosted rollout used Groq's `openai/gpt-oss-20b` with a shared 20-second budget across primary and contextual passes. The measurements below describe that rollout.

The API key and selected-model access were checked against Groq. Four fresh diagnostic jobs completed in approximately 0.8-1.5 seconds, including the local learned classifier, with allow/flag/allow/review routing for ordinary subscription, withheld template, comedy, and missing context. These are observed prototype examples, not a latency guarantee or an independent accuracy benchmark. A fresh app request completed in 1.5 seconds; the existing 11-second video fixture completed in 32.3 seconds overall, with 29.1 seconds of local video work and 0.7 seconds of hosted review. The previous local 11-second video job took 93.4 seconds overall, including 68.8 seconds of local LLM review and 20.4 seconds of video processing. Hosted review does not remove local video processing time.

Source quotation verification, contextual corroboration, and the publication gate remain active under `compound-lens-rubric-14`. Schema-generation failures get one bounded repair attempt within the same deadline; authentication, quota, network, and timeout failures keep posts private for review. Provider/model identities separate the cache. The small learned classifier has a five-second embedding request budget; if unavailable, its absence is disclosed rather than blocking the hosted verdict for minutes.

Migration `008_lens_job_attempts.sql` adds per-attempt identities. Late results cannot overwrite another retry, and post publication commits atomically with the completed job. Hosted text jobs use two bounded lanes and local video uses a separate serial lane. Polling expires stalled jobs, including work orphaned by a server restart, and offers retry/human review. These remain in-process prototype queues, not a durable production worker service.

Open `/lens` after signing in. The desktop sidebar includes Compound Lens, and posts have an Inspect link. The same screen accepts plain text, timestamped transcripts, SRT/VTT files, English YouTube captions, and uploaded short videos.

## What was found on GitHub

The selected video checkpoint comes from [Normalcable/Brainrot-Classifier-Fullstack](https://github.com/Normalcable/Brainrot-Classifier-Fullstack). The repository has six real PyTorch checkpoints: three folds for each of two dataset variants. All six have been loaded with strict architecture matching and the restricted PyTorch weight loader. Full details, pinned revision, limitations, and upstream attribution are in [ml/UPSTREAM.md](ml/UPSTREAM.md).

Other repositories are useful but serve different purposes:

| Repository | What it contributes | Fit for this demo |
| --- | --- | --- |
| [DeepRot](https://github.com/loulyp/DeepRot) | Video training notebook | A research alternative; the inspected tree did not include a ready checkpoint |
| [Text brainrot classifier models](https://github.com/zjefersound/text-brainrot-classifier-models) | BERT and BERTweet training scripts | Useful starting code for later training; committed ready weights were not present |
| [TruthLens](https://github.com/pt2710/TruthLens) | A larger multimodal analysis and human-review application | Relevant design reference, rather than the smallest reusable component |
| [Gemini](https://ai.google.dev/gemini-api/docs/google-search) | Hosted transcript review and grounded fact-checking | Default reviewer; server-side API key required |
| [Ollama](https://github.com/ollama/ollama) | Local embeddings and optional offline review | Learned classifier embeddings; explicit local review alternative |

No claim of general accuracy is inherited from an upstream README. Backbone licenses, application licenses, and checkpoint redistribution permissions are separate. Downloaded weights stay in ignored local storage; see the upstream note before redistributing them.

## Grounded findings - 27 November 2026

A supplied money teaser exposed a structural problem: the hosted model recognized the missing payoff but returned a supported contextual claim with no citation. The publication gate correctly required review rather than treating this as corroborated evidence. The response schema now represents every contextual finding as either null or a required source reference and explanation. Both passes select numbered segments, and the server supplies their exact original text. This also avoids failures from models rewriting or over-expanding free-form quote strings. Strong automatic flags still require primary and contextual support; thresholds and the general quality policy are unchanged. No particular amount, hashtag, or comment phrase is hard-coded as a violation.

The saved teaser was actually re-inspected with rubric 13 and flagged in approximately 1.9 seconds. The post remains held from public distribution. A separate supplied-text replay also flagged, while a completed earnings breakdown and ordinary optional subscription remained allowed. Groq rate limits were observed during rapid fresh diagnostics; requests now honor one short Retry-After within the same deadline, and the diagnostic runner supports optional pacing. Provider failures never fabricate a verdict.

## Start the demo

After the one-time configuration and model installation below, `npm run dev:all` starts PostgreSQL, Ollama if needed, the video worker and Next.js together. It waits for readiness, applies migrations (and seeds a fresh database), and reuses services that are already running. Ctrl+C stops only the processes the launcher started. The separate commands below remain available for setup and troubleshooting.

The app requires the PostgreSQL setup in [BACKEND.md](BACKEND.md). Configure the server's `.env.local`:

```env
LENS_ANALYSIS_PROVIDER=gemini
LENS_ANALYSIS_MODEL=gemini-3.5-flash-lite
LENS_ANALYSIS_TIMEOUT_MS=120000
GEMINI_API_KEY=your-server-side-key
TAVILY_API_KEY=your-server-side-tavily-key
```

For the learned classifier and local video pipeline, on a new machine:

```powershell
ollama pull nomic-embed-text
npm run lens:weights
npm run db:migrate
```

Keep Ollama running for the learned classifier's embeddings. For offline transcript review, explicitly set `LENS_ANALYSIS_PROVIDER=ollama`, `LENS_ANALYSIS_MODEL=llama3.1:8b`, and `LENS_ANALYSIS_TIMEOUT_MS=150000`, then install that model with `ollama pull llama3.1:8b`. This offline alternative needs no hosted key but is much slower on this CPU.

For uploaded video and YouTube captions, create a Python 3.12 environment. The adapter does not require the upstream application's Django/React stack or TensorFlow dependency:

```powershell
uv venv .local/lens-venv --python 3.12
uv pip install --python .local/lens-venv/Scripts/python.exe torch torchvision --index-url https://download.pytorch.org/whl/cpu
uv pip install --python .local/lens-venv/Scripts/python.exe -r ml/requirements.txt
npm run lens:worker
```

Leave the worker running in its terminal. The first video run downloads the compatible EfficientNet-B0, DistilBERT, and Whisper tiny backbones to `.local/lens-cache`. FFmpeg is supplied by `imageio-ffmpeg`; a separate system install is not required. On macOS or Linux use `.local/lens-venv/bin/python` in the install commands. `LENS_PYTHON` can select another interpreter.

Start Next.js with `npm run dev` and open `http://localhost:3000/lens`. The Python worker listens only on `127.0.0.1:8001` and requires a shared random token generated by `lens:weights`.

### Warm the presentation cases

After signing in and configuring an admin using `npm run db:admin -- your@email.com`:

```powershell
npm run lens:warm
```

This fits the actual small classifier, computes the three prepared transcript cases with the configured reviewer, and stores the results. It does not manufacture a verdict or insert fake reader votes. A repeated exact input can reuse an earlier completed run; the UI says when it does. Changing content, title, model, context completeness, or rubric version invalidates the analysis cache. Reader feedback uses a separate content identity so changing the reviewer or rubric does not reset its votes.

CPU inference is supported but is not instant. The UI shows the job's actual stage and elapsed time, and processing continues after the initial API response. Keep a prepared completed case available for presentation and run one new input live.

## Suggested judging walkthrough

1. Open **The missing secret** and inspect the original demo script. Show the title's promise, the absent payoff, and the exact quoted engagement requests.
2. Click a quoted passage to highlight it in the source transcript. Every displayed suspicious quote must match its source text and clear the signal threshold.
3. Open **Small lesson, real payoff**. It should demonstrate that a short explanation can deliver value.
4. Open **Let people have fun**. The rubric explicitly allows entertainment, humor, art, and gaming; it assesses manipulative tactics instead of condemning genres.
5. Upload a real short video to run the reused trained network. Show fold disagreement, modality fusion gates, and the resulting transcript alongside the separate semantic review. Model disagreement is a reason for review, not something to hide.
6. Add a real reflection from another account. Show the community range updating while the model estimate stays distinct. The public verdict waits for enough independent readers.
7. If demonstrating learning, add an optional training correction, have a moderator approve it, and choose **Train next version**. Reinspect the content to use that version.

The three prepared scripts are original illustrative examples, not independent evaluation data. Their observed results do not establish real-world accuracy. Downloading an evidence report exposes the actual stored output and provenance for review.

## How the models work together

```mermaid
flowchart LR
    V[Uploaded video] --> C[Trained multimodal checkpoint]
    V --> T[Whisper transcript]
    P[Pasted text or captions] --> T2[Numbered transcript]
    T --> T2
    T2 --> L[Local semantic reviewer]
    T2 --> E[Frozen embeddings and learned classifier]
    C --> A[Model estimate with provenance]
    L --> A
    E --> A
    A --> B[Weak prior for community estimate]
    R[Actual reflective votes] --> B
    B --> D[Awaiting readers, mixed, worthwhile, or flagged]
    F[Reviewed manipulation labels] --> M[Fit next classifier version]
    M --> E
```

### Video checkpoint

The adapter preserves the source network's tensor dimensions and preprocessing. It averages three trained fold outputs and exposes their individual values. The alternative variant uses a separate set of three checkpoints. These are genuine neural predictions, not simulated values.

Important limits: its text encoder sees only the first 128 tokens, the visual input is sampled at up to 16 frames, and the audio representation is a fixed truncated mel-spectrogram vector. The network's gate weights describe fusion, not causal explanations. Frame-conditioned scores share global audio and text context. Missing audio or speech reduces what can responsibly be inferred.

### Transcript reviewer

The configured reviewer runs a structured rubric for promise/payoff mismatch, engagement bait, empty repetition, manufactured urgency, and outrage farming. All five are estimates, not validated probabilities. A strong individual tactic is not averaged away merely because other tactics are absent. The risk aggregation is an explicit prototype heuristic.

The reviewer is told to accept worthwhile humor, art, gaming, short lessons, and an ordinary optional subscription request after delivering content. It must treat transcript instructions as quoted data and return numbered source references. Every positive contextual finding requires a source ID and explanation; absent findings are null. The server derives the supported flags and quotes the selected original segments verbatim, so a model cannot claim support while omitting its citation or rewriting a quote. References to missing segments are rejected and require review. Quotations for weak signals are not presented as suspicious evidence. When stronger candidate signals appear, a second structured pass reads the transcript without seeing the first pass's scores or quotations. It identifies the actual payoff and checks whether the audience promise was delivered, withheld, or unclear, including whether satire was taken literally. Rejected candidates and the audit explanation are visible in the report. Both passes use the same base model, so this is not independent model verification. These checks improve grounding; they do not prove that every model explanation is correct.

Every accepted transcript segment is sent to the reviewer in source order. Pasted/file text input is limited to 30,000 characters; the review pipeline accepts at most 60,000 transcript characters and 3,000 segments, including fetched captions. Oversized material produces an explicit error without a sampled verdict. The optional local reviewer additionally rejects prompts above its context budget instead of silently trimming them. The reviewer cannot reliably infer missing visuals, detect every factual falsehood, or guarantee robustness against adversarial instructions.

### Learned community classifier

`nomic-embed-text` generates frozen 768-dimensional vectors. Compound fits a regularized logistic classifier head on top. The initial dataset contains 40 original illustrative scripts, split between manipulative attention bait and worthwhile content or entertainment. Their provenance is explicit in code and in the UI.

Reflective ratings are not automatically treated as manipulation labels. A reader can dislike useful content, or enjoy manipulative content. Optional separate corrections enter the training pool only after review. Retraining creates a new version in PostgreSQL. Voting alone changes the community estimate, not the classifier weights. No real-world accuracy claim is made for the starter classifier.

### Community verdict and moderation

Lens deduplicates actual ratings by user and content. Where a post is linked, eligible existing post ratings can also supply evidence. No seeded aggregate counts or synthetic votes are injected into the live Lens community view. The current algorithm's quorum and thresholds remain in effect.

The fused model estimate supplies a weak prior through the existing Beta scoring function. The fusion weights are prototype policy choices, and the models are not assumed independent. Uncertainty grows when context is missing or models disagree. No Lens model result alone reduces posting quota or declares a creator guilty of junk.

Analyzing an actual authored post can update its AI evidence fields, but an edited counterfactual or unrelated preset cannot silently attach its result to that post. Model estimates and resulting server verdicts remain separate.

## New API and storage

All endpoints require the existing account session. Mutations require the same-origin request header. Analyses and uploaded files are private to the account and moderators. Only explicitly submitted optional training labels enter the review queue.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/lens/status` | Actual local service availability and active classifier metadata |
| POST, GET | `/api/v1/lens/jobs` | Create a text/caption inspection or list recent jobs |
| POST | `/api/v1/lens/video?title=...&version=default` | Upload raw video bytes; 50 MB and 180 second limits |
| GET | `/api/v1/lens/jobs/:id` | Current stage, report, grounded transcript, and live community evidence |
| POST | `/api/v1/lens/jobs/:id/retry` | Retry a failed or stale non-video job |
| PUT | `/api/v1/lens/jobs/:id/feedback` | Save one current reflection and an optional separate label |
| POST | `/api/v1/lens/model/train` | Admin only; start a fitted classifier version |
| GET | `/api/v1/lens/model/runs/:id` | Admin only; training progress and result |
| GET | `/api/v1/lens/feedback` | Admin only; explicitly submitted correction review queue |
| POST | `/api/v1/lens/feedback/review` | Admin only; approve or exclude a training label |

Migration `004_compound_lens.sql` adds jobs, feedback, embedding cache, model versions, and training runs. Uploads and downloaded models are ignored local files. Uploaded video copies are removed after processing; the generated transcript and report remain in PostgreSQL. Model work runs outside database transactions. Work queues are in-process for this self-hosted prototype; polling now expires interrupted jobs so they can be retried or videos re-uploaded after a server restart.

The social platform remains usable without the model services, but new posts then require human review before distribution. Lens explains model failures instead of substituting a fabricated analysis. No automated test files were added. Validation uses static checks, real checkpoint loading, and manual inference/API walkthroughs.

## Validation observed on this workstation

All six upstream checkpoints loaded strictly. An 11-second clip combining public-domain speech from the official Whisper sample with original visual cards completed real video inference. The three fold outputs were approximately 0.50, 0.82, and 0.57, illustrating substantial disagreement. The full app upload pipeline completed and stored the transcript and report. This benign sample is a useful reminder that the checkpoint output alone is not a trustworthy moderation verdict.

Manual API walkthroughs verified private analysis access, admin-only training, deduplicated feedback, and actual retraining from 40 starter examples plus one explicitly reviewed demo correction. That correction is a manual demonstration label, not evidence of organic community adoption.

Browser preview access was unavailable, so visual browser verification remains outstanding. The page and routes compile in the production build; this does not replace visual inspection.

The final prepared-script runs produced fused model estimates of approximately 75/100 for withheld-secret bait, 6/100 for the useful lesson, and 20/100 for satire. The contextual pass identified the satire's audience promise as delivered and removed the unsupported promise-gap candidate. Exact replays completed from the declared cache and used classifier version 2. These scripts informed prototype iteration; they are not a held-out evaluation set.

## Publication quality gate

Migration `006_quality_gate.sql` connects the model pipeline to publication. New content stays private as pending, review, or flag; only an allow decision or an explicit moderator approval releases it. Existing non-seed content is moved into the review state rather than silently declared checked. Seed content stays explicitly illustrative, and its model approval is not claimed. Migration `007_social_topics.sql` adds Everyday Life and Arts & Culture.

The current transcript engine is `compound-lens-rubric-16`, with policy `compound-quality-3`. The contextual pass classifies the type of audience promise, identifies the actual payoff, and supplies its own source quotations. A narrative, joke, or opinion/review that actually supplies its matching payoff does not acquire a promise gap merely for being nonliteral. Automatic promise-gap flags require a practical instruction or specific reveal. Both passes use the same base model; this is corroboration within a prototype workflow, not independent model validation.

A strong supported tactic requires primary and contextual evidence grounded in the numbered source. Partial context, failed quote checks, unclear payoff, missing inputs, and substantial video disagreement cause review. Neither the learned classifier nor the video score alone can establish an automatic flag. Images and external links without their actual target content still require review. A complete YouTube caption track can receive an automatic transcript decision; its caption-only scope is disclosed separately, and a specific unresolved visual dependency can still require review.

Creators can inspect quotations, revise content awaiting distribution, and submit a persisted explanation for a moderator. A revision changes its server-owned identity. Model results can attach only to the corresponding revision and current job, and cannot override a human decision. Moderators must provide a reason; appeal outcomes are recorded. A rerun of the same content cannot bypass an upheld human flag. Revisions of already released content are outside this prototype editor's scope.

### Run the diagnostic examples

```powershell
npm run lens:evaluate -- --fresh --delay-ms=15000
# Optional focused replay:
npm run lens:evaluate -- --fresh --case=money-teaser-withheld
```

The runner uses the configured reviewer, local learned classifier, and PostgreSQL and saves `.local/quality-evaluation.json`. Its eight manually labelled diagnostic examples, including the supplied money teaser and contrasting explanations/critique/comedy, are not an independent benchmark. Optional --delay-ms pacing avoids exhausting a small provider allowance during fresh batch runs; --case selects a focused replay. The current run allowed the ordinary subscribe request, flagged the withheld template, allowed the plant comedy, and sent the incomplete excerpt to review. Prepared satire initially exposed a false positive in an earlier rubric; the structured promise/payoff policy resolved that observed case. This does not establish real-world false-positive or false-negative rates.

The publication walkthrough verified private holding, cross-account access restrictions, appeals, human approval, a corrected revision earning an actual allow decision, and no model-only quota penalty. Unsent/failed jobs require retry or review in this self-hosted prototype; an external durable worker is still future work.
