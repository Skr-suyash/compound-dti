import { loadEnvConfig } from "@next/env";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { z } from "zod";
import { database } from "../src/server/db";
import type { Account } from "../src/server/auth";
import { newAnalysis, enqueueAnalysis, jobView } from "../src/server/lens/jobs";
loadEnvConfig(process.cwd());
const label = z.enum(["allow", "review", "flag"]),
  labels = label.options;
const sampleSchema = z
  .object({
    id: z.string().min(1).max(100),
    title: z.string().min(3).max(160),
    transcript: z.string().min(30).max(30000),
    complete: z.boolean(),
    humanLabel: label,
    labelReason: z.string().max(1000).optional(),
    source: z.string().max(1000).optional(),
  })
  .strict();
async function main() {
  const file = process.argv.find((arg) => arg.startsWith("--input="))?.slice(8);
  if (!file)
    throw Error(
      "Use --input=.local/my-content-study.json with independently assigned humanLabel values. See /demo/research-kit.md.",
    );
  const parsed = z
    .array(sampleSchema)
    .min(1)
    .max(30)
    .safeParse(JSON.parse(await readFile(file, "utf8")));
  if (!parsed.success)
    throw Error(
      "Fill each example's ID, title, transcript (30+ characters), complete flag, and humanLabel (allow/review/flag). The blank template cannot be evaluated.",
    );
  const samples = parsed.data;
  if (new Set(samples.map((s) => s.id)).size !== samples.length)
    throw Error("Example IDs must be unique.");
  const delay = Number(
    process.argv.find((arg) => arg.startsWith("--delay-ms="))?.slice(11) ??
      15000,
  );
  if (!Number.isFinite(delay) || delay < 0 || delay > 60000)
    throw Error("Use a request delay from 0 to 60000 milliseconds.");
  const user = (
    await database().query<Account>(
      "SELECT * FROM users WHERE role='admin' AND handle IS NOT NULL AND NOT is_seed ORDER BY joined_at LIMIT 1",
    )
  ).rows[0];
  if (!user)
    throw Error("Configure a moderator before running the manual study.");
  const matrix = Object.fromEntries(
    labels.map((expected) => [
      expected,
      Object.fromEntries(labels.map((actual) => [actual, 0])),
    ]),
  ) as Record<z.infer<typeof label>, Record<z.infer<typeof label>, number>>;
  const results = [];
  let failures = 0;
  for (const [index, sample] of samples.entries()) {
    if (index && delay)
      await new Promise((resolve) => setTimeout(resolve, delay));
    const started = Date.now();
    // Human labels and label reasons are never sent to the model.
    const id = await newAnalysis(user, {
      title: sample.title,
      transcript: sample.transcript,
      complete: sample.complete,
      source: "text",
    });
    await enqueueAnalysis(id, { fresh: true });
    const job = await jobView(user, id),
      actual = job.report?.quality?.outcome ?? null;
    if (actual) matrix[sample.humanLabel][actual]++;
    else failures++;
    const result = {
      id: sample.id,
      humanLabel: sample.humanLabel,
      actual,
      error: job.error,
      jobId: id,
      model: job.report?.semantic.model,
      engine: job.report?.semantic.engine,
      ms: Date.now() - started,
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  const completed = samples.length - failures,
    agreement = labels.reduce((n, key) => n + matrix[key][key], 0);
  const report = {
    createdAt: new Date().toISOString(),
    scope:
      "User-provided manual labels. Sampling, collection, and independence are not verified by this runner. This is not a population accuracy claim.",
    total: samples.length,
    completed,
    failures,
    routingAgreement: completed ? agreement / completed : null,
    matrix,
    falseFlagsOnAllowed: matrix.allow.flag,
    clearFlagsAllowed: matrix.flag.allow,
    clearFlagsSentToReview: matrix.flag.review,
    results,
  };
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/user-content-evaluation.json",
    JSON.stringify(report, null, 2),
  );
  console.log("Saved .local/user-content-evaluation.json");
  if (failures) process.exitCode = 1;
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => database().end());
