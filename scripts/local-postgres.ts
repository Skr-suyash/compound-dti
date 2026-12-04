import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { access, appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const root = path.join(process.cwd(), ".local", "postgres");
  const port = Number(process.env.LOCAL_POSTGRES_PORT ?? 55432);
  await mkdir(root, { recursive: true });
  const pg = new EmbeddedPostgres({
    databaseDir: root,
    user: "compound",
    password: "compound_dev",
    port,
    persistent: true,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: (message: unknown) => {
      if (String(message).includes("FATAL")) console.error(String(message));
    },
  });
  if (!(await exists(path.join(root, "PG_VERSION")))) await pg.initialise();
  await pg.start();
  const client = pg.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  if (
    !(await client.query("SELECT 1 FROM pg_database WHERE datname='compound'"))
      .rowCount
  )
    await client.query(
      "CREATE DATABASE compound TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'",
    );
  await client.end();
  const envPath = path.join(process.cwd(), ".env.local");
  const current = (await exists(envPath))
    ? await readFile(envPath, "utf8")
    : "";
  const values: Record<string, string> = {
    DATABASE_URL: `postgresql://compound:compound_dev@127.0.0.1:${port}/compound`,
    APP_URL: "http://localhost:3000",
    AUTH_SECRET: randomBytes(32).toString("hex"),
    ALLOW_DEV_OTP: "true",
    ENABLE_DEMO_TOOLS: "true",
  };
  const missing = Object.entries(values).filter(
    ([key]) => !new RegExp(`^${key}=`, "m").test(current),
  );
  if (missing.length)
    await appendFile(
      envPath,
      `\n${missing.map(([key, value]) => `${key}=${value}`).join("\n")}\n`,
    );
  console.log(
    `Local PostgreSQL is running on 127.0.0.1:${port}. Data persists in .local/postgres.`,
  );
  console.log(
    "Missing development environment settings were added to .env.local. Existing settings were preserved.",
  );
  console.log(
    "In another terminal: npm run db:setup, then npm run dev. Press Ctrl+C here to stop PostgreSQL.",
  );
  process.send?.("compound:ready");
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  process.on("message", (message) => {
    if (message === "compound:stop") void stop();
  });
  process.on("disconnect", () => void stop());
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
