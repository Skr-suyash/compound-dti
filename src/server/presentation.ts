import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PRESENTATION_EXAMPLES } from "@/lib/presentation";
import type { Account } from "./auth";
import { database, transaction } from "./db";
import { requireCondition } from "./errors";
import { jobView, newAnalysis } from "./lens/jobs";

interface RunRow {
  id: string;
  current_step: number;
  fun_job_id: string | null;
  original_job_id: string | null;
  revised_job_id: string | null;
  created_at: Date;
}
export async function presentationView(user: Account, id?: string) {
  const row = (
    await database().query<RunRow>(
      `SELECT * FROM presentation_runs WHERE owner_id=$1 ${id ? "AND id=$2" : ""} ORDER BY created_at DESC LIMIT 1`,
      id ? [user.id, id] : [user.id],
    )
  ).rows[0];
  if (id) requireCondition(row, 404, "NOT_FOUND", "Presentation not found.");
  if (!row) return null;
  const [fun, original, revised] = await Promise.all([
    row.fun_job_id ? jobView(user, row.fun_job_id) : null,
    row.original_job_id ? jobView(user, row.original_job_id) : null,
    row.revised_job_id ? jobView(user, row.revised_job_id) : null,
  ]);
  return {
    id: row.id,
    step: row.current_step,
    createdAt: row.created_at.toISOString(),
    fun,
    original,
    revised,
  };
}
export async function createPresentation(user: Account) {
  const id = randomUUID();
  await database().query(
    "INSERT INTO presentation_runs(id,owner_id) VALUES($1,$2)",
    [id, user.id],
  );
  return id;
}
export async function presentationStep(
  user: Account,
  id: string,
  input: unknown,
) {
  const { step } = z
    .object({ step: z.number().int().min(1).max(5) })
    .strict()
    .parse(input);
  const result = await database().query(
    "UPDATE presentation_runs SET current_step=$3,updated_at=now() WHERE id=$1 AND owner_id=$2",
    [id, user.id, step],
  );
  requireCondition(
    result.rowCount,
    404,
    "NOT_FOUND",
    "Presentation not found.",
  );
}
export async function inspectPresentation(
  user: Account,
  id: string,
  input: unknown,
) {
  const { example } = z
    .object({ example: z.enum(["fun", "bait"]) })
    .strict()
    .parse(input);
  return transaction(async (db) => {
    const run = (
      await db.query<RunRow>(
        "SELECT * FROM presentation_runs WHERE id=$1 AND owner_id=$2 FOR UPDATE",
        [id, user.id],
      )
    ).rows[0];
    requireCondition(run, 404, "NOT_FOUND", "Presentation not found.");
    const current = example === "fun" ? run.fun_job_id : run.original_job_id;
    if (current) {
      const job = (
        await db.query<{ status: string }>(
          "SELECT status FROM lens_jobs WHERE id=$1",
          [current],
        )
      ).rows[0];
      if (job && job.status !== "failed") return current;
    }
    const source = PRESENTATION_EXAMPLES[example];
    const job = await newAnalysis(
      user,
      { ...source, source: "text", complete: true },
      db,
    );
    // Column selection is a closed server-side enum, never interpolated user input.
    await db.query(
      `UPDATE presentation_runs SET ${example === "fun" ? "fun_job_id" : "original_job_id"}=$2,updated_at=now() WHERE id=$1`,
      [id, job],
    );
    return job;
  });
}
