import { loadEnvConfig } from "@next/env";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { Client } from "pg";

loadEnvConfig(process.cwd());

type Table = { name: string; rows: string[]; checksum: string };
type Migration = { name: string; sql: string; checksum: string };
type Sequence = { name: string; value: string; called: boolean };
interface Snapshot {
  format: "compound-postgres-1";
  createdAt: string;
  version: number;
  migrations: Migration[];
  tables: Table[];
  sequences: Sequence[];
}
const identifier = (value: string) => `"${value.replace(/"/g, '""')}"`;
const relation = (name: string) => `public.${identifier(name)}`;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const isLocal = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
const schemaTable = "CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())";

function connection(value: string | undefined, label: string) {
  if (!value) throw Error(`Set ${label} in .env.local. Keep credentials out of chat.`);
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw Error(`${label} must be a PostgreSQL connection string.`);
  if (!isLocal(url)) {
    if (url.hostname.includes("-pooler"))
      throw Error(`${label} must use the direct, unpooled database endpoint for migration.`);
    // Verify the cloud server certificate; never disable TLS verification.
    url.searchParams.set("sslmode", "verify-full");
  }
  return url;
}
const client = (url: URL) => new Client({
  connectionString: url.href,
  connectionTimeoutMillis: 20000,
  statement_timeout: 120000,
  application_name: "compound-migration",
  enableChannelBinding: true,
});

async function tableNames(db: Client) {
  return (await db.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )).rows.map((row) => row.name);
}
async function rowsFor(db: Client, name: string) {
  // Keep JSON as database-produced text. Parsing it in JavaScript could round
  // bigint/numeric values; PostgreSQL also preserves bytea and timestamps here.
  return (await db.query<{ data: string }>(
    `SELECT to_jsonb(t)::text AS data FROM ${relation(name)} t ORDER BY to_jsonb(t)::text COLLATE "C"`,
  )).rows.map((row) => row.data);
}

async function snapshot(db: Client, names: string[]): Promise<Snapshot> {
  const version = Number((await db.query("SHOW server_version_num")).rows[0].server_version_num);
  const root = path.join(process.cwd(), "db", "migrations");
  const migrations: Migration[] = [];
  const applied = (await db.query<{ name: string; checksum: string }>(
    "SELECT name,checksum FROM schema_migrations ORDER BY name",
  )).rows;
  for (const name of (await readdir(root)).filter((file) => file.endsWith(".sql")).sort()) {
    const sql = await readFile(path.join(root, name), "utf8");
    const checksum = digest(sql);
    if (!applied.some((entry) => entry.name === name && entry.checksum === checksum))
      throw Error(`Source schema does not match ${name}. Run db:migrate on the source first.`);
    migrations.push({ name, sql, checksum });
  }
  if (applied.length !== migrations.length)
    throw Error("The source contains migrations absent from this checkout. Use the matching project version.");
  const tables: Table[] = [];
  for (const name of names) {
    const rows = await rowsFor(db, name);
    tables.push({ name, rows, checksum: digest(rows.join("\n")) });
  }
  const sequences: Sequence[] = [];
  const sequenceNames = (await db.query<{ name: string }>(
    "SELECT sequencename AS name FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename",
  )).rows;
  for (const { name } of sequenceNames) {
    const row = (await db.query<{ value: string; called: boolean }>(
      `SELECT last_value::text AS value,is_called AS called FROM ${relation(name)}`,
    )).rows[0];
    sequences.push({ name, ...row });
  }
  return { format: "compound-postgres-1", createdAt: new Date().toISOString(), version, migrations, tables, sequences };
}

async function saveBackup(data: Snapshot) {
  const root = path.join(process.cwd(), ".local", "database-backups");
  await mkdir(root, { recursive: true });
  const file = path.join(root, `compound-${data.createdAt.replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.json.gz`);
  await writeFile(file, gzipSync(JSON.stringify(data)), { flag: "wx", mode: 0o600 });
  return file;
}

async function restore(db: Client, data: Snapshot) {
  if ((await tableNames(db)).length)
    throw Error("The destination already has public tables. Use an empty database; existing data will not be overwritten.");
  const version = Number((await db.query("SHOW server_version_num")).rows[0].server_version_num);
  // The application's versioned SQL uses PostgreSQL 17-compatible features.
  // This logical row copy is not a newer-version pg_dump archive; exact schema
  // replay and per-table checksums validate compatibility before committing.
  if (Math.floor(version / 10000) < 17)
    throw Error("Use PostgreSQL 17 or newer for the destination.");
  await db.query(schemaTable);
  for (const migration of data.migrations) await db.query(migration.sql);
  const actualNames = await tableNames(db);
  if (JSON.stringify(actualNames) !== JSON.stringify(data.tables.map((table) => table.name)))
    throw Error("The source has tables not recreated by the versioned schema. No data was committed.");
  const foreignKeys = (await db.query<{ table: string; name: string; deferrable: boolean; deferred: boolean }>(
    `SELECT t.relname AS table,c.conname AS name,c.condeferrable AS deferrable,c.condeferred AS deferred
     FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
     WHERE c.contype='f' AND n.nspname='public'`,
  )).rows;
  // Posts and Lens jobs reference each other. Defer FK checks only inside this
  // restore transaction, then validate and reinstate each original definition.
  for (const key of foreignKeys)
    await db.query(`ALTER TABLE ${relation(key.table)} ALTER CONSTRAINT ${identifier(key.name)} DEFERRABLE INITIALLY DEFERRED`);
  for (const table of data.tables) {
    if (table.rows.length)
      await db.query(
        `INSERT INTO ${relation(table.name)} OVERRIDING SYSTEM VALUE SELECT * FROM jsonb_populate_recordset(NULL::${relation(table.name)},$1::jsonb)`,
        [`[${table.rows.join(",")}]`],
      );
    console.log(`Copied ${table.name}: ${table.rows.length} rows`);
  }
  await db.query("SET CONSTRAINTS ALL IMMEDIATE");
  for (const key of foreignKeys)
    await db.query(`ALTER TABLE ${relation(key.table)} ALTER CONSTRAINT ${identifier(key.name)} ${key.deferrable ? `DEFERRABLE INITIALLY ${key.deferred ? "DEFERRED" : "IMMEDIATE"}` : "NOT DEFERRABLE"}`);
  for (const sequence of data.sequences)
    await db.query("SELECT setval($1::regclass,$2::bigint,$3)", [relation(sequence.name), sequence.value, sequence.called]);
  for (const table of data.tables) {
    const rows = await rowsFor(db, table.name);
    if (rows.length !== table.rows.length || digest(rows.join("\n")) !== table.checksum)
      throw Error(`Verification failed for ${table.name}. The destination transaction will be rolled back.`);
  }
  console.log(`Verified exact row contents across ${data.tables.length} tables, foreign keys and sequence counters.`);
}

async function switchEnvironment(source: URL, target: URL) {
  const file = path.join(process.cwd(), ".env.local");
  let content = await readFile(file, "utf8");
  const set = (key: string, value: string) => {
    const pattern = new RegExp(`^${key}=.*$`, "m");
    const line = `${key}=${JSON.stringify(value)}`;
    content = pattern.test(content) ? content.replace(pattern, () => line) : `${content.trimEnd()}\n${line}\n`;
  };
  set("LOCAL_DATABASE_URL", source.href);
  set("CLOUD_DATABASE_URL", target.href);
  set("DATABASE_URL_UNPOOLED", target.href);
  const applicationTarget = new URL(target);
  if (applicationTarget.hostname.endsWith(".neon.tech"))
    applicationTarget.hostname = applicationTarget.hostname.replace(/^([^.]+)(?=\.)/, "$1-pooler");
  set("DATABASE_URL", applicationTarget.href);
  const temporary = `${file}.migration-${randomUUID()}`;
  // Temporary file stays in an ignored private directory even on a failed rename.
  const privateFile = path.join(process.cwd(), ".local", path.basename(temporary));
  await writeFile(privateFile, content, { flag: "wx", mode: 0o600 });
  await rename(privateFile, file);
  console.log("Updated .env.local to the verified cloud database; LOCAL_DATABASE_URL retains the original connection.");
}

async function main() {
  const command = process.argv[2] ?? "backup";
  if (!["backup", "migrate", "restore-local"].includes(command))
    throw Error("Usage: npm run db:cloud -- backup|migrate");
  const sourceUrl = connection(
    command === "backup"
      ? process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
      : process.env.LOCAL_DATABASE_URL || process.env.DATABASE_URL,
    "DATABASE_URL",
  );
  let targetUrl: URL | undefined;
  if (command !== "backup") {
    targetUrl = connection(process.env.CLOUD_DATABASE_URL, "CLOUD_DATABASE_URL");
    if (!isLocal(sourceUrl)) throw Error("This command migrates a local source; LOCAL_DATABASE_URL must point to the original local database.");
    if (command === "migrate" && isLocal(targetUrl)) throw Error("CLOUD_DATABASE_URL must point to an online database.");
    if (command === "restore-local" && (!isLocal(targetUrl) || !decodeURIComponent(targetUrl.pathname).startsWith("/compound_migration_check_")))
      throw Error("Local verification requires a newly created compound_migration_check_ database on localhost.");
    if (targetUrl.href === sourceUrl.href) throw Error("Source and destination must be different databases.");
  }
  const source = client(sourceUrl), target = targetUrl ? client(targetUrl) : null;
  let sourceConnected = false, targetConnected = false, sourceOpen = false, targetOpen = false;
  try {
    await source.connect(); sourceConnected = true;
    if (target) { await target.connect(); targetConnected = true; }
    // Compare timestamp/bytea values canonically across servers with different
    // timezone defaults (the local cluster and Neon need not share a timezone).
    await source.query("SET TIME ZONE 'UTC'; SET DateStyle TO 'ISO, YMD'; SET bytea_output TO 'hex'");
    if (target)
      await target.query("SET TIME ZONE 'UTC'; SET DateStyle TO 'ISO, YMD'; SET bytea_output TO 'hex'");
    // A backup uses one MVCC snapshot. During cutover, SHARE locks freeze every
    // table before row reads; READ COMMITTED includes writers that just finished
    // while those locks were being acquired.
    await source.query(command === "backup" ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN");
    sourceOpen = true;
    const names = await tableNames(source);
    if (!names.includes("schema_migrations")) throw Error("The source is not an initialized Compound database.");
    if (target) {
      if ((await tableNames(target)).length) throw Error("The destination must be empty. Existing cloud data was preserved.");
      await source.query("SET LOCAL lock_timeout='5s'");
      await source.query(`LOCK TABLE ${names.map(relation).join(",")} IN SHARE MODE`);
      const busy = (await source.query("SELECT 1 FROM lens_jobs WHERE status IN ('queued','running') UNION ALL SELECT 1 FROM lens_training_runs WHERE status IN ('queued','running') LIMIT 1")).rowCount;
      if (busy) throw Error("Let active Lens jobs finish before the final database migration.");
    }
    const data = await snapshot(source, names);
    const backup = await saveBackup(data);
    console.log(`Private snapshot saved to ${path.relative(process.cwd(), backup)} (${names.length} tables).`);
    if (!target) { await source.query("COMMIT"); sourceOpen = false; return; }
    await target.query("BEGIN"); targetOpen = true;
    await restore(target, data);
    await target.query("COMMIT"); targetOpen = false;
    if (command === "migrate") await switchEnvironment(sourceUrl, targetUrl!);
    await source.query("COMMIT"); sourceOpen = false;
    console.log(command === "migrate" ? "Cloud copy verified and app configuration switched. Refresh the app; restart dev:all if your server does not reload .env.local." : "Local migration rehearsal verified. App configuration was not changed.");
  } catch (error) {
    if (targetOpen) await target!.query("ROLLBACK").catch(() => {});
    if (sourceOpen) await source.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    if (targetConnected) await target!.end();
    if (sourceConnected) await source.end();
  }
}

main().catch((error) => {
  // Never print connection strings or provider credentials, including in errors.
  let message = error instanceof Error ? error.message : "Database migration could not finish.";
  for (const name of ["DATABASE_URL", "LOCAL_DATABASE_URL", "CLOUD_DATABASE_URL"]) {
    const value = process.env[name];
    if (value) {
      message = message.split(value).join("[private database connection]");
      try { const password = decodeURIComponent(new URL(value).password); if (password) message = message.split(password).join("[redacted]"); } catch {}
    }
  }
  console.error(message);
  process.exitCode = 1;
});
