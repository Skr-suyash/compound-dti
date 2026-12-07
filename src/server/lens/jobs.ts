import { randomUUID, createHash } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import type { Counts, RatingValue } from "@/lib/types";
import type {
  LensCommunity,
  LensJob,
  LensReport,
  TranscriptSegment,
  VideoPrediction,
} from "@/lib/lens-types";
import { posteriorFor } from "@/lib/scoring";
import { evaluateQuality } from "@/lib/quality";
import { database, transaction, type Db } from "../db";
import { configFor } from "../state";
import { ApiError, requireCondition } from "../errors";
import type { Account } from "../auth";
import { getPost } from "../content";
import { analyzeTranscript, PROMPT_VERSION } from "./ollama";
import {
  analysisIdentity,
  analysisProvider,
  analysisConfigured,
  analysisKeyName,
} from "./provider";
import { expireStalledJob, failJob } from "./job-state";
import { predictClassifier } from "./learning";
import { analysisSegments, parseTranscript } from "./transcript";

interface JobRow {
  id: string;
  owner_id: string;
  post_id: string | null;
  post_revision: string | null;
  title: string;
  source: LensJob["source"];
  source_id: string | null;
  content_hash: string;
  transcript: TranscriptSegment[];
  complete_transcript: boolean;
  video_path: string | null;
  status: LensJob["status"];
  stage: string;
  report: LensReport | null;
  error: string | null;
  created_at: Date;
  updated_at: Date;
  run_token: string | null;
}

export async function worker<T>(
  endpoint: string,
  body?: BodyInit,
  contentType?: string,
  timeout = 300000,
): Promise<T> {
  requireCondition(
    process.env.LENS_WORKER_TOKEN,
    503,
    "WORKER_NOT_CONFIGURED",
    "Set up the local video worker using LENS.md.",
  );
  let response: Response;
  try {
    response = await fetch(
      `${(process.env.LENS_WORKER_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "")}/${endpoint}`,
      {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "X-Lens-Token": process.env.LENS_WORKER_TOKEN,
          ...(contentType ? { "Content-Type": contentType } : {}),
        },
        ...(body === undefined ? {} : { body }),
        signal: AbortSignal.timeout(timeout),
      },
    );
  } catch {
    throw new ApiError(
      503,
      "WORKER_UNAVAILABLE",
      "The local video worker did not respond. Run npm run lens:worker.",
    );
  }
  const result = await response.json();
  requireCondition(
    response.ok,
    422,
    "VIDEO_ANALYSIS_FAILED",
    typeof result.detail === "string"
      ? result.detail
      : "The worker could not analyze this media.",
  );
  return result as T;
}

export async function newAnalysis(
  user: Account,
  input: {
    title: string;
    transcript: string;
    source?: "text" | "youtube" | "post";
    sourceId?: string;
    postId?: string;
    complete?: boolean;
    videoPath?: string;
    videoAsset?: boolean;
    videoHash?: string;
    videoVersion?: string;
  },
  db?: Db,
): Promise<string> {
  if(!db)return transaction(client=>newAnalysis(user,input,client));
  let postRevision: string | null = null;
  if (input.postId) {
    const { post } = await getPost(db, user, input.postId!);
    postRevision = post.quality?.revision ?? null;
    if (input.source === "post")
      input = {
        ...input,
        title: post.title,
        transcript:
          post.media?.kind === "spark"
            ? [
                post.body,
                ...post.media.scenes.map((s) =>
                  [s.kicker, s.text, s.sub].filter(Boolean).join(". "),
                ),
              ].join("\n")
            : post.body,
        complete:
          !["image", "link", "video"].includes(post.type) &&
          post.media?.kind !== "image",
      };
    else
      requireCondition(
        input.title === post.title &&
          ((input.source === "youtube" && post.media?.kind === "youtube" && post.media.id === input.sourceId) ||
            (input.videoAsset && post.media?.kind === "clip")),
        400,
        "CONTENT_MISMATCH",
        "This analysis does not match the linked post. Inspect it as separate content instead.",
      );
  }
  const segments = parseTranscript(input.transcript);
  analysisSegments(segments);
  if (!input.videoPath && !input.videoAsset && input.source !== "youtube")
    requireCondition(
      segments.length && segments.some((s) => s.text.trim()),
      400,
      "TRANSCRIPT_REQUIRED",
      "Paste a transcript or choose an uploaded video.",
    );
  const id = randomUUID();
  const source = input.videoPath || input.videoAsset ? "video" : (input.source ?? "text");
  const contentHash = createHash("sha256")
    .update(
      JSON.stringify({
        title: input.title,
        segments,
        video: input.videoHash,
        sourceId: input.sourceId,
      }),
    )
    .digest("hex");
  await db.query(
    `INSERT INTO lens_jobs(id,owner_id,post_id,title,source,source_id,content_hash,transcript,complete_transcript,video_path,post_revision)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id,
      user.id,
      input.postId ?? null,
      input.title,
      source,
      source === "video"
        ? (input.videoVersion ?? "default")
        : (input.sourceId ?? null),
      contentHash,
      JSON.stringify(segments),
      source === "youtube" ? true : (input.complete ?? true),
      input.videoPath ?? null,
      postRevision,
    ],
  );
  if (input.postId)
    await db.query(
      `UPDATE posts SET quality_job_id=$3 WHERE id=$1 AND author_id=$2 AND quality_revision=$4 AND quality_state='pending' AND quality_job_id IS NULL`,
      [input.postId, user.id, id, postRevision],
    );
  return id;
}

export async function readRow(user: Account, id: string) {
  let row = (
    await database().query<JobRow>(
      "SELECT * FROM lens_jobs WHERE id=$1 AND (owner_id=$2 OR $3)",
      [id, user.id, user.role === "admin"],
    )
  ).rows[0];
  requireCondition(row, 404, "NOT_FOUND", "Analysis not found.");
  if (await transaction((db) => expireStalledJob(db, id)))
    row = (
      await database().query<JobRow>("SELECT * FROM lens_jobs WHERE id=$1", [
        id,
      ])
    ).rows[0];
  return row;
}

export async function communityFor(
  row: JobRow,
  user: Account,
): Promise<LensCommunity> {
  const feedback = (
    await database().query<{ user_id: string; value: RatingValue }>(
      `SELECT DISTINCT ON(user_id) user_id,value FROM (
    SELECT user_id,value,updated_at FROM lens_feedback WHERE content_hash=$1
    UNION ALL SELECT user_id,value,updated_at FROM ratings WHERE post_id=$2::text AND eligible
    ) evidence ORDER BY user_id,updated_at DESC`,
      [row.content_hash, row.post_id],
    )
  ).rows;
  const counts: Counts = { wasted: 0, meh: 0, worth: 0, changed: 0 };
  for (const f of feedback)
    counts[
      f.value === -1
        ? "wasted"
        : f.value === 0
          ? "meh"
          : f.value === 1
            ? "worth"
            : "changed"
    ]++;
  const p = posteriorFor(counts, 1 - (row.report?.modelRisk ?? 0.5));
  const config = await transaction((db) => configFor(db));
  return {
    counts,
    n: p.n,
    mean: p.mean,
    lower: p.lower,
    upper: p.upper,
    worthRate: p.worthPct,
    quorum: config.quorum,
    verdict:
      p.n < config.quorum
        ? "awaiting_readers"
        : p.upper < config.junkBar
          ? "flagged"
          : p.lower >= config.promoteBar
            ? "worthwhile"
            : "mixed",
    myRating: feedback.find((f) => f.user_id === user.id)?.value ?? null,
  };
}

export async function jobView(user: Account, id: string): Promise<LensJob> {
  const row = await readRow(user, id);
  return {
    id: row.id,
    title: row.title,
    source: row.source,
    status: row.status,
    stage: row.stage,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    error: row.error,
    transcript: row.transcript,
    report: row.report,
    postId: row.post_id,
    community: await communityFor(row, user),
  };
}

async function stage(id: string, runToken: string, value: string) {
  const updated = await database().query(
    "UPDATE lens_jobs SET stage=$2,updated_at=now() WHERE id=$1 AND run_token=$3 AND status='running'",
    [id, value, runToken],
  );
  requireCondition(
    updated.rowCount,
    409,
    "JOB_SUPERSEDED",
    "This analysis attempt expired or was replaced by a newer check.",
  );
}

async function learnedClassifier(text: string) {
  try {
    return {
      classifier: await predictClassifier(text, 5000),
      classifierNote: undefined,
    };
  } catch {
    return {
      classifier: null,
      classifierNote:
        "The local learned classifier was unavailable within five seconds. This report uses the other available evidence.",
    };
  }
}

function fusedRisk(
  report: Pick<LensReport, "semantic" | "video" | "classifier">,
) {
  const parts = [
    { score: report.semantic.risk, weight: 0.65 },
    ...(report.video
      ? [{ score: report.video.probability, weight: 0.25 }]
      : []),
    ...(report.classifier
      ? [{ score: report.classifier.probability, weight: 0.1 }]
      : []),
  ];
  return (
    parts.reduce((n, p) => n + p.score * p.weight, 0) /
    parts.reduce((n, p) => n + p.weight, 0)
  );
}

function assessmentFor(
  report: Pick<LensReport, "semantic" | "video" | "modelRisk" | "coverage" | "quality">,
): LensReport["assessment"] {
  const disagreement =
    report.video &&
    Math.abs(report.video.probability - report.semantic.risk) > 0.45;
  return report.coverage.includes("partial context") ||
    disagreement ||
    report.semantic.uncertainty.length > 2 ||
    report.semantic.review?.promiseDelivery === "unclear"
    ? "needs_context"
    : report.modelRisk >= 0.58
      ? "review_suggested"
      : report.modelRisk < 0.34 && report.quality?.outcome !== "review"
        ? "likely_worthwhile"
        : "needs_context";
}

async function attachPost(db: Db, row: JobRow, report: LensReport) {
  if (!row.post_id) return;
  const flags = Object.entries(report.semantic.signals)
    .filter(([, score]) => score >= 0.65)
    .map(
      ([key]) =>
        ({
          promise_gap: "clickbait_mismatch",
          engagement_bait: "engagement_bait",
          empty_repetition: "hollow_motivation",
          manufactured_urgency: "fake_urgency",
          outrage_bait: "rage_bait",
        })[key],
    );
  await db.query(
    `UPDATE posts SET ai=ai||$3::jsonb,
      quality_state=CASE WHEN $4='allow' AND (media @> '{"kind":"youtube","short":true}' OR media->>'kind'='clip') THEN 'review' ELSE $4 END,
      quality_reason=CASE WHEN $4='allow' AND (media @> '{"kind":"youtube","short":true}' OR media->>'kind'='clip') THEN
        'The model check cleared. A moderator must review the full video and audio before distribution in Clips.' ELSE $5 END,
      quality_policy=$6,quality_decided_at=now(),
      status=CASE WHEN $4='allow' AND NOT coalesce(media @> '{"kind":"youtube","short":true}' OR media->>'kind'='clip',false) THEN 'screened' ELSE 'held' END
      WHERE id=$1 AND author_id=$2 AND quality_revision=$7 AND quality_job_id=$8 AND quality_reviewed_by IS NULL AND status<>'removed'`,
    [
      row.post_id,
      row.owner_id,
      JSON.stringify({
        promiseDelivery: 1 - report.semantic.signals.promise_gap,
        infoDensity: 1 - report.semantic.signals.empty_repetition,
        baitPatterns: flags,
        aiQuality: 1 - report.modelRisk,
        explanation: report.semantic.summary,
        engine: `Compound Lens · ${report.semantic.model}`,
      }),
      report.quality!.outcome,
      [
        ...report.quality!.reasons,
        ...report.quality!.limitations.filter(
          () => report.quality!.outcome === "review",
        ),
      ].join(" "),
      report.quality!.policy,
      row.post_revision,
      row.id,
    ],
  );
}

async function executeAnalysis(id: string, fresh = false) {
  const runToken = randomUUID();
  let row = (
    await database().query<JobRow>(
      "UPDATE lens_jobs SET status='running',stage='Checking existing analysis',run_token=$2,updated_at=now() WHERE id=$1 AND status='queued' RETURNING *",
      [id, runToken],
    )
  ).rows[0];
  if (!row) return;
  try {
    const cached = fresh
      ? undefined
      : (
          await database().query<JobRow>(
            `SELECT * FROM lens_jobs WHERE content_hash=$1 AND status='complete' AND id<>$2
         AND complete_transcript=$3 AND report->'semantic'->>'engine'=$4
         AND report->'semantic'->>'model'=$5
         AND report #>> '{semantic,verification,searchIncomplete}' IS DISTINCT FROM 'true'
         AND (source<>'video' OR source_id IS NOT DISTINCT FROM $6)
         ORDER BY created_at DESC LIMIT 1`,
            [
              row.content_hash,
              id,
              row.complete_transcript,
              PROMPT_VERSION,
              analysisIdentity(),
              row.source_id,
            ],
          )
        ).rows[0];
    if (cached?.report) {
      const report: LensReport = {
        ...cached.report,
        cached: true,
        cacheSourceAt: cached.report.computedAt,
        ...(await learnedClassifier(
          `${row.title}\n${cached.transcript.map((s) => s.text).join(" ")}`,
        )),
      };
      report.modelRisk = fusedRisk(report);
      report.quality = evaluateQuality(report, row.complete_transcript);
      report.assessment = assessmentFor(report);
      await transaction(async (db) => {
        const saved = await db.query(
          "UPDATE lens_jobs SET status='complete',stage='Ready from an earlier model run',report=$2,transcript=$3,updated_at=now() WHERE id=$1 AND run_token=$4 AND status='running'",
          [
            id,
            JSON.stringify(report),
            JSON.stringify(cached.transcript),
            runToken,
          ],
        );
        if (saved.rowCount) await attachPost(db, row, report);
      });
      return;
    }
    requireCondition(
      analysisConfigured(),
      503,
      "MODEL_NOT_CONFIGURED",
      `Hosted review is not configured. Add ${analysisKeyName()} to .env.local, then retry. Your post remains private.`,
    );
    let video: VideoPrediction | null = null;
    if (row.source === "youtube") {
      await stage(id, runToken, "Fetching English captions");
      const captions = await worker<{ segments: TranscriptSegment[] }>(
        "captions",
        JSON.stringify({ videoId: row.source_id }),
        "application/json",
        30000,
      );
      // The caption endpoint fetches the complete available English track.
      // Caption-only modality is disclosed separately, not treated as a missing
      // section of that transcript.
      row = { ...row, transcript: captions.segments, complete_transcript: true };
    }
    if (row.source === "video") {
      await stage(
        id,
        runToken,
        "Running the trained video, audio, and transcript model",
      );
      let data: Buffer;
      if (row.video_path) {
        const root = path.resolve(process.cwd(), ".local", "lens-uploads");
        const file = path.resolve(row.video_path);
        requireCondition(file.startsWith(root + path.sep), 400, "INVALID_VIDEO_PATH", "Invalid video location.");
        data = await readFile(file);
      } else {
        data = await postClipData(row.owner_id, row.post_id, row.post_revision);
      }
      const form = new FormData();
      form.set(
        "video",
        new Blob([new Uint8Array(data)], { type: "video/mp4" }),
        "video.mp4",
      );
      video = await worker<VideoPrediction>(
        `predict?version=${row.source_id === "no_yt" ? "no_yt" : "default"}`,
        form,
      );
      requireCondition(
        Number.isFinite(video.probability) &&
          video.probability >= 0 &&
          video.probability <= 1,
        502,
        "INVALID_VIDEO_OUTPUT",
        "The video model returned an invalid score.",
      );
      row = { ...row, transcript: video.segments };
    }
    await database().query(
      "UPDATE lens_jobs SET transcript=$2,complete_transcript=$4,updated_at=now() WHERE id=$1 AND run_token=$3 AND status='running'",
      [id, JSON.stringify(row.transcript), runToken, row.complete_transcript],
    );
    requireCondition(
      row.transcript.map((s) => s.text).join(" ").length >= 30,
      422,
      "INSUFFICIENT_TRANSCRIPT",
      "There is too little speech to assess textual manipulation. Try a clip with speech or paste its context.",
    );
    await stage(
      id,
      runToken,
      analysisProvider() !== "ollama"
        ? `Reading all ${row.transcript.length} transcript segments with hosted AI`
        : `Reading all ${row.transcript.length} transcript segments locally`,
    );
    const semantic = await analyzeTranscript(row.title, row.transcript);
    await stage(
      id,
      runToken,
      "Verifying source quotations and consulting the learned classifier",
    );
    const { classifier, classifierNote } = await learnedClassifier(
      `${row.title}\n${row.transcript.map((s) => s.text).join(" ")}`,
    );
    const modelRisk = fusedRisk({ semantic, video, classifier });
    const selected = analysisSegments(row.transcript);
    const totalCharacters = row.transcript.reduce(
      (n, segment) => n + segment.text.length,
      0,
    );
    const reviewedCharacters = selected.reduce(
      (n, segment) => n + segment.text.length,
      0,
    );
    const partial =
      selected.length < row.transcript.length || !row.complete_transcript;
    const disagreement =
      video && Math.abs(video.probability - semantic.risk) > 0.45;
    if (disagreement)
      semantic.uncertainty.push(
        "The video checkpoint and transcript reviewer disagree; human review is useful.",
      );
    if (partial)
      semantic.uncertainty.push(
        "The supplied text was marked as an excerpt, so the original content may contain additional context.",
      );
    const report: LensReport = {
      semantic,
      video,
      classifier,
      ...(classifierNote ? { classifierNote } : {}),
      modelRisk,
      assessment: "needs_context",
      coverage: `${selected.length} of ${row.transcript.length} transcript segments reviewed${partial ? " · partial context" : ""}`,
      transcriptCoverage: {
        reviewedSegments: selected.length,
        totalSegments: row.transcript.length,
        reviewedCharacters,
        totalCharacters,
        sourceComplete: row.complete_transcript,
      },
      ...(row.source === "youtube"
        ? {
            scopeNote: "All retrieved English captions were reviewed. This assessment covers the transcript; video frames and non-speech audio were not inspected.",
          }
        : {}),
      computedAt: new Date().toISOString(),
      cached: false,
    };
    report.quality = evaluateQuality(report, row.complete_transcript);
    report.assessment = assessmentFor(report);
    await transaction(async (db) => {
      const saved = await db.query(
        "UPDATE lens_jobs SET status='complete',stage='Evidence ready',report=$2,updated_at=now() WHERE id=$1 AND run_token=$3 AND status='running'",
        [id, JSON.stringify(report), runToken],
      );
      if (saved.rowCount) await attachPost(db, row, report);
    });
  } catch (error) {
    await transaction((db) =>
      failJob(
        db,
        id,
        error instanceof ApiError
          ? error.message
          : "Analysis could not complete. Check the configured model services and retry.",
        runToken,
      ),
    );
    console.error(
      "Lens analysis:",
      error instanceof Error ? error.message : "Unknown failure",
    );
  } finally {
    if (row?.video_path) {
      const root = path.resolve(process.cwd(), ".local", "lens-uploads");
      const file = path.resolve(row.video_path);
      if (file.startsWith(root + path.sep)) await unlink(file).catch(() => {});
    }
  }
}

type QueueLane = { tail: Promise<void>; pending: number };
const globalQueue = globalThis as unknown as {
  compoundLensLanes?: Map<string, QueueLane[]>;
};
export async function enqueueAnalysis(
  id: string,
  options?: { fresh?: boolean },
) {
  const job = (
    await database().query<{ source: string }>(
      "SELECT source FROM lens_jobs WHERE id=$1 AND status='queued'",
      [id],
    )
  ).rows[0];
  if (!job) return;
  // CPU video inference gets its own serial lane; it cannot block hosted text review.
  const group = job.source === "video" ? "video" : analysisProvider();
  const queues = (globalQueue.compoundLensLanes ??= new Map<
    string,
    QueueLane[]
  >());
  let lanes = queues.get(group);
  if (!lanes) {
    lanes = Array.from({ length: group === "groq" || group === "gemini" ? 2 : 1 }, () => ({
      tail: Promise.resolve(),
      pending: 0,
    }));
    queues.set(group, lanes);
  }
  const lane = lanes.reduce((best, item) =>
    item.pending < best.pending ? item : best,
  );
  lane.pending++;
  const task = lane.tail
    .catch(() => {})
    .then(() => executeAnalysis(id, options?.fresh));
  lane.tail = task.finally(() => {
    lane.pending--;
  });
  return lane.tail;
}

async function postClipData(owner: string, postId: string | null, revision: string | null) {
  const result = await database().query<{ data: Buffer }>(
    `SELECT a.data FROM posts p JOIN media_assets a ON '/api/v1/media/' || a.id = p.media->>'src'
     WHERE p.id=$1 AND p.author_id=$2 AND p.quality_revision=$3 AND p.media->>'kind'='clip'
     AND a.owner_id=p.author_id AND a.content_type='video/mp4'`,
    [postId, owner, revision],
  );
  requireCondition(result.rows[0], 400, "VIDEO_MISSING", "The uploaded video is missing.");
  return result.rows[0].data;
}

/** Called only after the publishing transaction commits. */
export async function inspectPublishedPost(user: Account, id: string) {
  const row = (
    await database().query<{
      quality_revision: string;
      quality_state: string;
      quality_job_id: string | null;
      status: string;
      media: { kind: string; id: string } | null;
      title: string;
    }>(
      "SELECT quality_revision,quality_state,quality_job_id,status,media,title FROM posts WHERE id=$1 AND author_id=$2",
      [id, user.id],
    )
  ).rows[0];
  if (
    !row ||
    row.quality_state !== "pending" ||
    row.quality_job_id ||
    row.status === "removed"
  )
    return;
  try {
    const videoAsset = row.media?.kind === "clip";
    const videoHash = videoAsset
      ? createHash("sha256").update(await postClipData(user.id, id, row.quality_revision)).digest("hex")
      : undefined;
    const job = await newAnalysis(user, {
      postId: id,
      title: row.title,
      transcript: "",
      source: videoAsset ? undefined : row.media?.kind === "youtube" ? "youtube" : "post",
      ...(row.media?.kind === "youtube" ? { sourceId: row.media.id } : {}),
      ...(videoAsset ? { videoAsset, videoHash } : {}),
      complete: true,
    });
    await enqueueAnalysis(job);
  } catch {
    await database().query(
      "UPDATE posts SET quality_state='review',quality_reason='Quality review could not start. Distribution is paused until human review.',status='held' WHERE id=$1 AND quality_revision=$2 AND quality_state='pending'",
      [id, row.quality_revision],
    );
  }
}

export async function saveFeedback(
  user: Account,
  id: string,
  input: { value: RatingValue; label?: 0 | 1 | null; note?: string },
) {
  const row = await readRow(user, id);
  requireCondition(
    row.status === "complete",
    409,
    "ANALYSIS_PENDING",
    "Wait for analysis to finish before adding feedback.",
  );
  if (row.post_id) {
    const author = (
      await database().query<{ author_id: string }>(
        "SELECT author_id FROM posts WHERE id=$1",
        [row.post_id],
      )
    ).rows[0];
    requireCondition(
      author?.author_id !== user.id,
      403,
      "SELF_RATING",
      "Your own published post cannot receive your community vote.",
    );
  }
  await database().query(
    `INSERT INTO lens_feedback(user_id,content_hash,job_id,value,label,note,reviewed) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(user_id,content_hash) DO UPDATE SET value=EXCLUDED.value,label=EXCLUDED.label,note=EXCLUDED.note,reviewed=EXCLUDED.reviewed,updated_at=now()`,
    [
      user.id,
      row.content_hash,
      row.id,
      input.value,
      input.label ?? null,
      input.note ?? "",
      user.role === "admin" &&
        input.label !== null &&
        input.label !== undefined,
    ],
  );
  return jobView(user, id);
}
