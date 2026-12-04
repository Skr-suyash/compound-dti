import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import { database } from "../src/server/db";
import type { Account } from "../src/server/auth";
import { trainClassifier, classifierInfo } from "../src/server/lens/learning";
import { newAnalysis, enqueueAnalysis, jobView } from "../src/server/lens/jobs";
import { LENS_DEMOS } from "../src/lib/lens-demos";
import { analysisIdentity } from "../src/server/lens/provider";
loadEnvConfig(process.cwd());

async function main() {
  const user = (
    await database().query<Account>(
      "SELECT * FROM users WHERE role='admin' AND handle IS NOT NULL AND NOT is_seed ORDER BY joined_at LIMIT 1",
    )
  ).rows[0];
  if (!user)
    throw new Error(
      "Sign in and grant a local moderator role before warming the demo.",
    );
  if (!(await classifierInfo())) {
    const id = randomUUID();
    await database().query(
      "INSERT INTO lens_training_runs(id,owner_id) VALUES($1,$2)",
      [id, user.id],
    );
    const result = await trainClassifier(id);
    if (!result)
      throw new Error(
        "Classifier training failed; inspect lens_training_runs.",
      );
    console.log(
      `Trained actual classifier version ${result.version} on ${result.curatedCount} illustrative starter examples.`,
    );
  }
  for (const demo of LENS_DEMOS) {
    console.log(`Computing ${demo.name} using ${analysisIdentity()}...`);
    const id = await newAnalysis(user, {
      title: demo.title,
      transcript: demo.transcript,
      complete: true,
    });
    await enqueueAnalysis(id);
    const result = await jobView(user, id);
    if (result.status !== "complete")
      throw new Error(`${demo.name}: ${result.error}`);
    console.log(
      JSON.stringify({
        case: demo.id,
        job: id,
        signal: result.report?.modelRisk,
        verifiedQuotes: result.report?.semantic.evidence.length,
        assessment: result.report?.assessment,
        cached: result.report?.cached,
      }),
    );
  }
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => database().end());
