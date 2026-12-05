import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Account } from "./auth";
import { requireAdmin } from "./auth";
import type { Db } from "./db";
import { getPost, audit } from "./content";
import { requireCondition } from "./errors";
import { draftSchema } from "./validation";
import { expireStalledJob } from "./lens/job-state";

export async function qualityView(db: Db, user: Account, id: string) {
  const record = await getPost(db, user, id);
  let post = record.post;
  const authorId = record.authorId;
  requireCondition(
    authorId === user.id || user.role === "admin",
    403,
    "PRIVATE_REVIEW",
    "The review evidence is visible to the creator and moderators.",
  );
  if (post.quality?.jobId && (await expireStalledJob(db, post.quality.jobId)))
    post = (await getPost(db, user, id)).post;
  const job = post.quality?.jobId
    ? (
        await db.query(
          "SELECT id,status,stage,error,report,transcript FROM lens_jobs WHERE id=$1",
          [post.quality.jobId],
        )
      ).rows[0]
    : null;
  const appeals = (
    await db.query(
      "SELECT id,explanation,status,decision_reason,created_at FROM quality_appeals WHERE post_id=$1 ORDER BY created_at DESC LIMIT 5",
      [id],
    )
  ).rows;
  return { quality: post.quality, job, appeals };
}
export async function appeal(
  db: Db,
  user: Account,
  id: string,
  input: unknown,
) {
  const data = z
    .object({ explanation: z.string().trim().min(10).max(2000) })
    .strict()
    .parse(input);
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    authorId === user.id,
    403,
    "FORBIDDEN",
    "Only the creator can request a review.",
  );
  requireCondition(
    post.quality?.outcome === "review" || post.quality?.outcome === "flag",
    409,
    "NOT_REVIEWABLE",
    "Wait for the model to finish, or review an existing decision.",
  );
  requireCondition(
    !(
      await db.query(
        "SELECT 1 FROM quality_appeals WHERE post_id=$1 AND status='pending'",
        [id],
      )
    ).rowCount,
    409,
    "APPEAL_PENDING",
    "Your review request is already waiting for a moderator.",
  );
  await db.query(
    "INSERT INTO quality_appeals(id,post_id,author_id,revision,explanation) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), id, user.id, post.quality.revision, data.explanation],
  );
  await audit(db, user, "quality.appeal", id, {
    revision: post.quality.revision,
  });
}
export async function revise(
  db: Db,
  user: Account,
  id: string,
  input: unknown,
) {
  const change = z
    .object({
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().min(1).max(30000),
    })
    .strict()
    .parse(input);
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    authorId === user.id,
    403,
    "FORBIDDEN",
    "Only the creator can revise this post.",
  );
  requireCondition(
    post.quality?.outcome !== "allow" && post.status !== "removed",
    409,
    "REVISION_UNAVAILABLE",
    "This editor is for content awaiting distribution. Published revisions need a separate version.",
  );
  const draft = draftSchema.parse({
    type: post.type,
    topic: post.topic,
    title: change.title,
    body: change.body,
    ...(post.url ? { url: post.url } : {}),
    ...(post.media ? { media: post.media } : {}),
  });
  requireCondition(
    draft.title !== post.title || draft.body !== post.body,
    409,
    "NO_CONTENT_CHANGE",
    "Change the actual title or content before requesting a revision.",
  );
  await db.query(
    `UPDATE posts SET title=$2,body=$3,status='screening',quality_state='pending',quality_reason='Revised content is waiting for a fresh review.',quality_revision=$4,quality_job_id=NULL,quality_reviewed_by=NULL,quality_decided_at=NULL WHERE id=$1`,
    [id, draft.title, draft.body, randomUUID()],
  );
  await db.query(
    "UPDATE quality_appeals SET status='superseded',resolved_at=now() WHERE post_id=$1 AND status='pending'",
    [id],
  );
  await audit(db, user, "quality.revise", id);
}
export async function recheck(db: Db, user: Account, id: string) {
  const snapshot = await getPost(db, user, id);
  requireCondition(
    snapshot.authorId === user.id,
    403,
    "FORBIDDEN",
    "Only the creator can request a fresh inspection.",
  );
  if (
    snapshot.post.quality?.outcome === "pending" &&
    snapshot.post.quality.jobId
  )
    await expireStalledJob(db, snapshot.post.quality.jobId);
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    authorId === user.id,
    403,
    "FORBIDDEN",
    "Only the creator can request a fresh inspection.",
  );
  requireCondition(
    post.status !== "removed",
    409,
    "REMOVED",
    "A moderator must review removed content.",
  );
  requireCondition(
    !(post.quality?.humanReviewed && post.quality.outcome === "flag"),
    409,
    "HUMAN_DECISION",
    "A human upheld this flag. Revise the content or request human review; a model rerun cannot override that decision.",
  );
  if (post.quality?.outcome === "pending" && post.quality.jobId) {
    const job = (
      await db.query<{ status: string; updated_at: Date }>(
        "SELECT status,updated_at FROM lens_jobs WHERE id=$1",
        [post.quality.jobId],
      )
    ).rows[0];
    requireCondition(
      !job || job.status === "complete" || job.status === "failed",
      409,
      "ALREADY_RUNNING",
      "The quality review is still running.",
    );
  }
  await db.query(
    "UPDATE posts SET quality_state='pending',quality_reason='Waiting for a fresh quality inspection.',status='held',quality_job_id=NULL,quality_reviewed_by=NULL WHERE id=$1",
    [id],
  );
}
export async function review(
  db: Db,
  user: Account,
  id: string,
  input: unknown,
) {
  requireAdmin(user);
  const data = z
    .object({
      outcome: z.enum(["allow", "review", "flag"]),
      reason: z.string().trim().min(10).max(2000),
      watchedShort: z.boolean().optional(),
    })
    .strict()
    .parse(input);
  const { post } = await getPost(db, user, id, true);
  requireCondition(
    post.status !== "removed",
    409,
    "REMOVED",
    "Use the existing restore action before reviewing removed content.",
  );
  requireCondition(
    data.outcome !== "allow" ||
      (post.media?.kind !== "clip" && !(post.media?.kind === "youtube" && post.media.short)) ||
      data.watchedShort === true,
    400,
    "SHORT_REVIEW_REQUIRED",
    "Confirm you reviewed the full video and audio before approving this Short.",
  );
  await db.query(
    "UPDATE posts SET quality_state=$2,quality_reason=$3,quality_reviewed_by=$4,quality_decided_at=now(),status=CASE WHEN $2='allow' THEN 'screened' ELSE 'held' END WHERE id=$1",
    [id, data.outcome, data.reason, user.id],
  );
  if (data.outcome !== "review")
    await db.query(
      "UPDATE quality_appeals SET status=$2,decision_reason=$3,resolved_at=now() WHERE post_id=$1 AND status='pending' AND revision=$4",
      [
        id,
        data.outcome === "allow" ? "approved" : "rejected",
        data.reason,
        post.quality?.revision,
      ],
    );
  await audit(db, user, "quality.human_review", id, data);
}
