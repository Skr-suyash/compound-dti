import type { Db } from "../db";
import { analysisTimeoutMs } from "./provider";

export async function failJob(
  db: Db,
  id: string,
  message: string,
  runToken: string | null,
  staleBefore: Date | null = null,
) {
  const row = (
    await db.query<{ post_id: string | null; post_revision: string | null }>(
      `UPDATE lens_jobs SET status='failed',stage='Needs attention',error=$2,updated_at=now()
     WHERE id=$1 AND status IN ('queued','running') AND run_token IS NOT DISTINCT FROM $3::uuid
       AND ($4::timestamptz IS NULL OR updated_at<=$4)
     RETURNING post_id,post_revision`,
      [id, message, runToken, staleBefore],
    )
  ).rows[0];
  if (!row) return false;
  if (row.post_id)
    await db.query(
      `UPDATE posts SET quality_state='review',quality_reason=$4,status='held',quality_decided_at=now()
     WHERE id=$1 AND quality_revision=$2 AND quality_job_id=$3 AND quality_reviewed_by IS NULL AND status<>'removed'`,
      [
        row.post_id,
        row.post_revision,
        id,
        "Automatic review could not finish. Retry the check or request a moderator; your post remains private.",
      ],
    );
  return true;
}

/** Polling also recovers jobs orphaned by a server restart. */
export async function expireStalledJob(db: Db, id: string) {
  const row = (
    await db.query<{
      status: string;
      stage: string;
      updated_at: Date;
      run_token: string | null;
    }>("SELECT status,stage,updated_at,run_token FROM lens_jobs WHERE id=$1", [
      id,
    ])
  ).rows[0];
  if (!row || !["queued", "running"].includes(row.status)) return false;
  const budget =
    row.status === "queued"
      ? 120000
      : /captions|trained video/i.test(row.stage)
        ? 360000
        : Math.max(45000, analysisTimeoutMs() + 15000);
  const cutoff = new Date(Date.now() - budget);
  if (row.updated_at > cutoff) return false;
  return failJob(
    db,
    id,
    "This analysis stopped making progress, possibly after a server restart. Retry the check or request human review.",
    row.run_token,
    cutoff,
  );
}
