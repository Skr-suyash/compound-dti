import { loadEnvConfig } from "@next/env";
import { database } from "../src/server/db";
import type { Account } from "../src/server/auth";
import { newAnalysis, enqueueAnalysis, jobView } from "../src/server/lens/jobs";
import { PRESENTATION_EXAMPLES } from "../src/lib/presentation";
loadEnvConfig(process.cwd());
async function main() {
  const user = (
    await database().query<Account>(
      "SELECT * FROM users WHERE role='admin' AND handle IS NOT NULL AND NOT is_seed ORDER BY joined_at LIMIT 1",
    )
  ).rows[0];
  if (!user)
    throw Error("Sign in and configure a presentation moderator first.");
  const examples = [
    PRESENTATION_EXAMPLES.fun,
    PRESENTATION_EXAMPLES.bait,
    {
      title: PRESENTATION_EXAMPLES.improved.title,
      transcript: PRESENTATION_EXAMPLES.improved.facts.join("\n\n"),
    },
  ];
  for (const [index, example] of examples.entries()) {
    if (index) await new Promise((resolve) => setTimeout(resolve, 15000));
    const id = await newAnalysis(user, {
      ...example,
      source: "text",
      complete: true,
    });
    await enqueueAnalysis(id);
    const job = await jobView(user, id);
    console.log(
      JSON.stringify({
        title: example.title,
        status: job.status,
        decision: job.report?.quality?.outcome,
        model: job.report?.semantic.model,
        cached: job.report?.cached,
        error: job.error,
      }),
    );
    if (job.status !== "complete") process.exitCode = 1;
  }
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => database().end());
