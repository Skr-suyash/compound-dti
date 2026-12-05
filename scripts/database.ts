import { loadEnvConfig } from "@next/env";
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { database, transaction } from "../src/server/db";
import { AUTHORS, CIRCLES, seedPosts } from "../src/lib/seed";
import { DEFAULT_CONFIG } from "../src/lib/scoring";

loadEnvConfig(process.cwd());
// Schema/administrative commands use the continuous direct connection. The
// application can independently use Neon's transaction-pooled endpoint.
if (process.env.DATABASE_URL_UNPOOLED)
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;

async function migrate() {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(725145192)");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const root = path.join(process.cwd(), "db", "migrations");
    for (const name of (await readdir(root))
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      const sql = await readFile(path.join(root, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = (
        await db.query<{ checksum: string }>(
          "SELECT checksum FROM schema_migrations WHERE name=$1",
          [name],
        )
      ).rows[0];
      if (existing) {
        if (existing.checksum !== checksum)
          throw new Error(
            `Migration ${name} changed after application. Add a new migration instead.`,
          );
        continue;
      }
      await db.query(sql);
      await db.query(
        "INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)",
        [name, checksum],
      );
      console.log(`Applied ${name}`);
    }
  });
}

async function seed() {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(725145193)");
    const authors = new Map<string, string>();
    for (const author of AUTHORS) {
      const row = (
        await db.query<{ id: string }>(
          "INSERT INTO users(id,handle,name,bio,tone,is_seed) VALUES($1,$2,$3,$4,$5,true) ON CONFLICT(handle) DO UPDATE SET handle=EXCLUDED.handle RETURNING id",
          [randomUUID(), author.handle, author.name, author.bio, author.tone],
        )
      ).rows[0];
      authors.set(author.handle, row.id);
    }
    let added = 0;
    for (const post of seedPosts()) {
      const result = await db.query(
        `INSERT INTO posts(id,author_id,topic,type,title,body,url,site,media,created_at,read_minutes,status,stage,verdict,ai,counts,stage_ratings,stage_shown,stage_target,impressions,base_saves,base_reports,is_seed,quality_state,quality_policy,quality_reason)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,true,CASE WHEN $12='screened' THEN 'allow' ELSE 'review' END,'illustrative-seed','Illustrative seed content; not a model-verified safety claim.') ON CONFLICT(id) DO NOTHING RETURNING id`,
        [
          post.id,
          authors.get(post.authorHandle),
          post.topic,
          post.type,
          post.title,
          post.body,
          post.url ?? null,
          post.site ?? null,
          post.media ? JSON.stringify(post.media) : null,
          new Date(post.createdAt),
          post.readMinutes,
          post.status,
          post.stage,
          post.verdict,
          JSON.stringify(post.ai),
          JSON.stringify(post.counts),
          post.stageRatings,
          post.stageShown,
          post.stageTarget,
          post.impressions,
          post.saves,
          post.reports,
        ],
      );
      if (!result.rowCount) {
        // Refresh only this owned illustrative fixture; never change member posts.
        if (post.id === "social-making-space" || post.media?.kind === "clip")
          await db.query(
            "UPDATE posts SET body=$2,media=$3 WHERE id=$1 AND is_seed",
            [post.id, post.body, JSON.stringify(post.media)],
          );
        if (!["social-making-space", "social-plant-review"].includes(post.id))
          continue;
      } else added++;
      for (const event of result.rowCount ? post.events : [])
        await db.query(
          "INSERT INTO verdict_events(id,post_id,event,created_at) VALUES($1,$2,$3,$4)",
          [randomUUID(), post.id, JSON.stringify(event), new Date(event.at)],
        );
      for (const reply of post.replies)
        await db.query(
          "INSERT INTO replies(id,post_id,author_id,body,base_helpful,created_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
          [
            reply.id,
            post.id,
            authors.get(reply.authorHandle),
            reply.body,
            reply.helpful,
            new Date(reply.at),
          ],
        );
    }
    for (const circle of CIRCLES)
      await db.query(
        "INSERT INTO circles(id,name,topic,description) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING",
        [
          circle.id,
          circle.name,
          circle.topic,
          `A small community for thoughtful ${circle.topic} content.`,
        ],
      );
    await db.query(
      "INSERT INTO app_config(id,value) VALUES(true,$1) ON CONFLICT DO NOTHING",
      [JSON.stringify(DEFAULT_CONFIG)],
    );
    console.log(
      `Seeded ${added} posts, ${AUTHORS.length} fictional profiles, and ${CIRCLES.length} circles. Existing records were preserved.`,
    );
  });
}

async function main() {
  const command = process.argv[2] ?? "migrate";
  if (command === "migrate") await migrate();
  else if (command === "seed") await seed();
  else if (command === "setup") {
    await migrate();
    await seed();
  } else if (command === "admin") {
    const email = process.argv[3]?.trim().toLowerCase();
    if (!email)
      throw new Error(
        "Supply the email of an account that has already signed in: npm run db:admin -- you@example.com",
      );
    const result = await database().query(
      "UPDATE users SET role='admin' WHERE email=$1 AND NOT is_seed",
      [email],
    );
    if (!result.rowCount)
      throw new Error(
        "No verified account with that email exists. Sign in first.",
      );
    console.log(
      "Administrator role granted. Refresh the app to load the updated role.",
    );
  } else if (command === "cleanup") {
    const db = database();
    await db.query("DELETE FROM sessions WHERE expires_at<now()");
    await db.query(
      "DELETE FROM auth_challenges WHERE expires_at<now()-interval '1 day'",
    );
    await db.query("DELETE FROM oauth_states WHERE expires_at<now()");
    await db.query("DELETE FROM rate_limits WHERE expires_at<now()");
    console.log("Expired auth records cleaned up.");
  } else
    throw new Error(
      "Usage: database.ts migrate|seed|setup|cleanup|admin <email>",
    );
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => database().end());
