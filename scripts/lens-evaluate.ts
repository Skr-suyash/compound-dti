import { loadEnvConfig } from "@next/env";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { database } from "../src/server/db";
import type { Account } from "../src/server/auth";
import { newAnalysis, enqueueAnalysis, jobView } from "../src/server/lens/jobs";
import { analysisIdentity } from "../src/server/lens/provider";
loadEnvConfig(process.cwd());
async function main() {
  const cases = JSON.parse(await readFile("ml/quality-cases.json", "utf8")) as {
    id: string;
    label: string;
    complete: boolean;
    title: string;
    transcript: string;
  }[];
  const caseIds = process.argv
    .find((arg) => arg.startsWith("--case="))
    ?.slice(7)
    .split(",");
  const selected = caseIds
    ? cases.filter((sample) => caseIds.includes(sample.id))
    : cases;
  if (
    !selected.length ||
    caseIds?.some((id) => !cases.some((sample) => sample.id === id))
  )
    throw Error("Unknown diagnostic case ID.");
  const delayMs = Number(
    process.argv.find((arg) => arg.startsWith("--delay-ms="))?.slice(11) ?? 0,
  );
  if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 60000)
    throw Error("Use a diagnostic delay between 0 and 60000 milliseconds.");
  const user = (
    await database().query<Account>(
      "SELECT * FROM users WHERE role='admin' AND NOT is_seed AND handle IS NOT NULL ORDER BY joined_at LIMIT 1",
    )
  ).rows[0];
  if (!user) throw Error("Sign in and configure a local moderator first.");
  const results = [];
  for (const [index, sample] of selected.entries()) {
    if (index && delayMs)
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    console.log(`Inspecting ${sample.id} with ${analysisIdentity()}...`);
    const started = Date.now();
    const id = await newAnalysis(user, {
      title: sample.title,
      transcript: sample.transcript,
      complete: sample.complete,
    });
    await enqueueAnalysis(id, { fresh: process.argv.includes("--fresh") });
    const job = await jobView(user, id);
    const result = {
      case: sample.id,
      illustrativeLabel: sample.label,
      jobId: id,
      status: job.status,
      decision: job.report?.quality ?? null,
      error: job.error,
      model: job.report?.semantic.model,
      engine: job.report?.semantic.engine,
      durationMs: Date.now() - started,
      semanticMs: job.report?.semantic.durationMs,
      cached: job.report?.cached,
      classifierVersion: job.report?.classifier?.version,
    };
    results.push(result);
    console.log(JSON.stringify(result));
    if (job.status !== "complete") process.exitCode = 1;
  }
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/quality-evaluation.json",
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        disclaimer:
          "Original diagnostic examples, manually labelled. These are not an independent benchmark or evidence of universal accuracy.",
        results,
      },
      null,
      2,
    ),
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => database().end());
