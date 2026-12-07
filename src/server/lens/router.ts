import { after, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import {
  currentAccount,
  rateLimit,
  requireAdmin,
  requireOnboarded,
} from "../auth";
import { database, transaction } from "../db";
import { ApiError, requireCondition } from "../errors";
import {
  enqueueAnalysis,
  jobView,
  newAnalysis,
  readRow,
  saveFeedback,
  worker,
  inspectPublishedPost,
} from "./jobs";
import { analysisModel, embeddingModel, ollama } from "./ollama";
import { classifierInfo, trainClassifier } from "./learning";
import {
  analysisProvider,
  analysisConfigured,
  hostedModelStatus,
} from "./provider";
import type { LensStatus } from "@/lib/lens-types";
import {
  coachContext,
  createCoachDraft,
  applyCoachDraft,
} from "../creator-coach";
import {
  createPresentation,
  presentationView,
  presentationStep,
  inspectPresentation,
} from "../presentation";

const json = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const inputSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    transcript: z.string().max(30000).default(""),
    source: z.enum(["text", "youtube", "post"]).default("text"),
    sourceId: z
      .string()
      .regex(/^[\w-]{11}$/)
      .optional(),
    postId: z.string().max(100).optional(),
    complete: z.boolean().default(true),
  })
  .strict();
const feedbackSchema = z
  .object({
    value: z.union([z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]),
    label: z
      .union([z.literal(0), z.literal(1)])
      .nullable()
      .optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

async function readJson(request: Request) {
  requireCondition(
    request.headers.get("content-type")?.includes("application/json"),
    415,
    "INVALID_CONTENT_TYPE",
    "Use JSON for this endpoint.",
  );
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 100000) {
        await reader.cancel();
        throw new ApiError(
          413,
          "BODY_TOO_LARGE",
          "Use a transcript under 30,000 characters.",
        );
      }
      chunks.push(value);
    }
  try {
    return size ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Invalid JSON request.");
  }
}

export async function lensApi(request: Request, segments: string[]) {
  try {
    const method = request.method;
    const endpoint = segments.join("/");
    if (method !== "GET") {
      const origin = request.headers.get("origin");
      requireCondition(
        !origin ||
          origin === new URL(process.env.APP_URL ?? request.url).origin,
        403,
        "INVALID_ORIGIN",
        "Cross-origin requests are not allowed.",
      );
      requireCondition(
        request.headers.get("x-compound-request") === "1",
        403,
        "INVALID_REQUEST",
        "Missing same-origin request header.",
      );
    }
    const user = await transaction(async (db) => {
      const account = await currentAccount(db);
      requireOnboarded(account!);
      return account!;
    });
    if (method !== "GET") await rateLimit(`lens-write:${user.id}`, 60, 60);
    if (endpoint === "coach" && method === "GET") {
      const url = new URL(request.url);
      return json(
        await coachContext(user, {
          ...(url.searchParams.get("postId")
            ? { postId: url.searchParams.get("postId") }
            : { presentationId: url.searchParams.get("presentationId") }),
        }),
      );
    }
    if (endpoint === "coach" && method === "POST") {
      await rateLimit(`creator-coach:${user.id}`, 8, 600);
      return json({
        draft: await createCoachDraft(user, await readJson(request)),
      });
    }
    if (
      segments[0] === "coach" &&
      segments.length === 3 &&
      segments[2] === "apply" &&
      method === "POST"
    ) {
      const result = await applyCoachDraft(user, z.uuid().parse(segments[1]));
      after(() =>
        result.jobId
          ? enqueueAnalysis(result.jobId)
          : result.postId
            ? inspectPublishedPost(user, result.postId)
            : Promise.resolve(),
      );
      return json(result, 202);
    }
    if (endpoint === "presentations" && method === "GET")
      return json({ run: await presentationView(user) });
    if (endpoint === "presentations" && method === "POST") {
      await rateLimit(`presentation-start:${user.id}`, 6, 600);
      const id = await createPresentation(user);
      return json({ run: await presentationView(user, id) }, 201);
    }
    if (segments[0] === "presentations" && segments[1]) {
      const id = z.uuid().parse(segments[1]);
      if (segments.length === 2 && method === "GET")
        return json({ run: await presentationView(user, id) });
      if (segments.length === 2 && method === "PATCH") {
        await presentationStep(user, id, await readJson(request));
        return json({ run: await presentationView(user, id) });
      }
      if (
        segments.length === 3 &&
        segments[2] === "inspect" &&
        method === "POST"
      ) {
        await rateLimit(`presentation-inspect:${user.id}`, 12, 600);
        const jobId = await inspectPresentation(
          user,
          id,
          await readJson(request),
        );
        after(() => enqueueAnalysis(jobId));
        return json({ run: await presentationView(user, id) }, 202);
      }
    }
    if (endpoint === "status" && method === "GET") {
      const [models, video, info, hosted] = await Promise.allSettled([
        ollama<{ models: { name: string }[] }>("tags", undefined, 3000),
        worker<{ checkpoints: boolean }>("health", undefined, undefined, 2000),
        classifierInfo(),
        analysisProvider() !== "ollama"
          ? hostedModelStatus()
          : Promise.resolve(null),
      ]);
      const names =
        models.status === "fulfilled"
          ? models.value.models.map((m) => m.name)
          : [];
      const model = info.status === "fulfilled" ? info.value : null;
      return json({
        ollama: models.status === "fulfilled",
        analysisProvider: analysisProvider(),
        analysisConfigured: analysisConfigured(),
        analysisReady:
          analysisProvider() !== "ollama"
            ? hosted.status === "fulfilled" && Boolean(hosted.value?.ready)
            : names.some(
                (name) =>
                  name === analysisModel() ||
                  name === `${analysisModel()}:latest`,
              ),
        analysisError:
          analysisProvider() !== "ollama"
            ? hosted.status === "fulfilled"
              ? (hosted.value?.error ?? null)
              : "Hosted service status unavailable."
            : null,
        embeddingReady: names.some(
          (name) =>
            name === embeddingModel() || name === `${embeddingModel()}:latest`,
        ),
        analysisModel: analysisModel(),
        embeddingModel: embeddingModel(),
        availableModels: names,
        videoWorker: video.status === "fulfilled",
        videoReady: video.status === "fulfilled" && video.value.checkpoints,
        checkpointSource: "Normalcable/Brainrot-Classifier-Fullstack",
        classifier: model
          ? {
              version: model.version,
              curatedCount: model.curated_count,
              reviewedCount: model.reviewed_count,
              embeddingModel: model.embedding_model,
            }
          : null,
      } satisfies LensStatus);
    }
    if (endpoint === "jobs" && method === "POST") {
      await rateLimit(`lens-analysis:${user.id}`, 12, 600);
      const input = inputSchema.parse(await readJson(request));
      requireCondition(
        input.source !== "youtube" || input.sourceId,
        400,
        "VIDEO_ID_REQUIRED",
        "Enter a valid YouTube video URL.",
      );
      const id = await newAnalysis(user, input);
      after(() => enqueueAnalysis(id));
      return json({ job: await jobView(user, id) }, 202);
    }
    if (endpoint === "jobs" && method === "GET")
      return json({
        items: (
          await database().query(
            "SELECT id,title,source,status,stage,created_at FROM lens_jobs WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 12",
            [user.id],
          )
        ).rows,
      });
    if (endpoint === "video" && method === "POST") {
      await rateLimit(`lens-video:${user.id}`, 4, 600);
      requireCondition(
        request.headers.get("content-type")?.startsWith("video/"),
        415,
        "INVALID_VIDEO",
        "Upload an MP4, WebM, or MOV video.",
      );
      const url = new URL(request.url);
      const title = z
        .string()
        .trim()
        .min(3)
        .max(160)
        .parse(url.searchParams.get("title"));
      const version = z
        .enum(["default", "no_yt"])
        .parse(url.searchParams.get("version") ?? "default");
      const root = path.resolve(process.cwd(), ".local", "lens-uploads");
      await mkdir(root, { recursive: true });
      const file = path.join(root, `${randomUUID()}.mp4`);
      const output = await open(file, "wx");
      let size = 0;
      const hash = createHash("sha256");
      try {
        requireCondition(
          request.body,
          400,
          "VIDEO_REQUIRED",
          "No video was uploaded.",
        );
        const reader = request.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 50 * 1024 * 1024) {
            await reader.cancel();
            throw new ApiError(
              413,
              "VIDEO_TOO_LARGE",
              "Videos must be under 50 MB and 3 minutes.",
            );
          }
          hash.update(value);
          await output.write(value);
        }
        requireCondition(
          size > 0,
          400,
          "VIDEO_REQUIRED",
          "The video file is empty.",
        );
      } catch (error) {
        await output.close();
        await unlink(file).catch(() => {});
        throw error;
      }
      await output.close();
      let id: string;
      try {
        id = await newAnalysis(user, {
          title,
          transcript: "",
          videoPath: file,
          videoHash: hash.digest("hex"),
          videoVersion: version,
        });
      } catch (error) {
        await unlink(file).catch(() => {});
        throw error;
      }
      after(() => enqueueAnalysis(id));
      return json({ job: await jobView(user, id) }, 202);
    }
    if (segments[0] === "jobs" && z.uuid().safeParse(segments[1]).success) {
      const id = segments[1];
      if (segments.length === 2 && method === "GET")
        return json({ job: await jobView(user, id) });
      if (
        segments.length === 3 &&
        segments[2] === "feedback" &&
        method === "PUT"
      )
        return json({
          job: await saveFeedback(
            user,
            id,
            feedbackSchema.parse(await readJson(request)),
          ),
        });
      if (
        segments.length === 3 &&
        segments[2] === "retry" &&
        method === "POST"
      ) {
        const job = await readRow(user, id);
        requireCondition(
          job.source !== "video",
          409,
          "UPLOAD_AGAIN",
          "Upload the video again to run a fresh analysis.",
        );
        requireCondition(
          job.status === "failed",
          409,
          "ALREADY_RUNNING",
          "This analysis is still running.",
        );
        await database().query(
          "UPDATE lens_jobs SET status='queued',stage='Queued for retry',error=NULL,run_token=NULL,updated_at=now() WHERE id=$1 AND status='failed'",
          [id],
        );
        after(() => enqueueAnalysis(id));
        return json({ job: await jobView(user, id) }, 202);
      }
    }
    if (endpoint === "model/train" && method === "POST") {
      requireAdmin(user);
      await rateLimit("lens-training", 2, 600);
      const id = randomUUID();
      await database().query(
        "INSERT INTO lens_training_runs(id,owner_id) VALUES($1,$2)",
        [id, user.id],
      );
      after(() => trainClassifier(id));
      return json({ id }, 202);
    }
    if (segments[0] === "model" && segments[1] === "runs" && method === "GET") {
      requireAdmin(user);
      const id = z.uuid().parse(segments[2]);
      const row = (
        await database().query(
          "SELECT id,status,stage,result,error FROM lens_training_runs WHERE id=$1",
          [id],
        )
      ).rows[0];
      requireCondition(row, 404, "NOT_FOUND", "Training run not found.");
      return json(row);
    }
    if (endpoint === "feedback" && method === "GET") {
      requireAdmin(user);
      return json({
        items: (
          await database().query(
            `SELECT f.user_id,f.content_hash,f.label,f.note,f.reviewed,j.title,j.id job_id,u.handle FROM lens_feedback f JOIN lens_jobs j ON j.id=f.job_id JOIN users u ON u.id=f.user_id WHERE f.label IS NOT NULL ORDER BY f.updated_at DESC LIMIT 30`,
          )
        ).rows,
      });
    }
    if (endpoint === "feedback/review" && method === "POST") {
      requireAdmin(user);
      const input = z
        .object({
          userId: z.uuid(),
          contentHash: z.string().regex(/^[a-f0-9]{64}$/),
          approved: z.boolean(),
        })
        .strict()
        .parse(await readJson(request));
      await database().query(
        "UPDATE lens_feedback SET reviewed=$3 WHERE user_id=$1 AND content_hash=$2",
        [input.userId, input.contentHash, input.approved],
      );
      return json({ ok: true });
    }
    throw new ApiError(404, "NOT_FOUND", "Lens endpoint not found.");
  } catch (error) {
    if (error instanceof ZodError)
      return json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.issues.map((e) => e.message).join(" "),
          },
        },
        400,
      );
    if (error instanceof ApiError)
      return json(
        { error: { code: error.code, message: error.message } },
        error.status,
      );
    console.error(
      "Lens API:",
      error instanceof Error ? error.message : "Unknown failure",
    );
    return json(
      {
        error: {
          code: "LENS_UNAVAILABLE",
          message:
            "Lens could not complete this request. Check PostgreSQL, migrations, and the configured model services.",
        },
      },
      503,
    );
  }
}
