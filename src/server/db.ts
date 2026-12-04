import { Pool, types, type PoolClient } from "pg";

// A calendar date must not move to the preceding UTC day on IST machines.
types.setTypeParser(1082, (value: string) => value);

const globalDb = globalThis as unknown as { compoundPool?: Pool };

export function database() {
  if (!process.env.DATABASE_URL)
    throw new Error(
      "DATABASE_URL is not configured. See .env.example and BACKEND.md.",
    );
  if (!globalDb.compoundPool) {
    globalDb.compoundPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      statement_timeout: 15000,
      application_name: "compound",
    });
    globalDb.compoundPool.on("error", (error) =>
      console.error("PostgreSQL pool:", error.message),
    );
  }
  return globalDb.compoundPool;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function lock(client: PoolClient, key: string) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    key,
  ]);
}

export type Db = PoolClient;
