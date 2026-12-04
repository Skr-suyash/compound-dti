import { Pool, types, type PoolClient } from "pg";
import { ApiError } from "./errors";
import { setTimeout as delay } from "node:timers/promises";

type ConnectCallback = Parameters<Pool["connect"]>[0];

class ConnectionPool extends Pool {
  private async acquire(): Promise<PoolClient> {
    for (let attempt = 0; ; attempt++) {
      try { return await super.connect(); }
      catch (error) {
        const message = error instanceof Error ? error.message : "";
        const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
        const transient = ["ECONNRESET", "ETIMEDOUT", "EPIPE", "57P01"].includes(code) ||
          /connection terminated (due to connection timeout|unexpectedly)/i.test(message);
        // Retry only acquisition, before BEGIN or any application SQL. A full
        // pool queue is not a broken socket and must not amplify its own load.
        if (attempt || !transient || this.ending || this.waitingCount > 0) throw error;
        await delay(200);
      }
    }
  }

  connect(): Promise<PoolClient>;
  connect(callback: ConnectCallback): void;
  connect(callback?: ConnectCallback): Promise<PoolClient> | void {
    const pending = this.acquire();
    if (!callback) return pending;
    void pending.then(
      client => callback(undefined, client, client.release.bind(client)),
      error => callback(error, undefined, () => {}),
    );
  }
}

// A calendar date must not move to the preceding UTC day on IST machines.
types.setTypeParser(1082, (value: string) => value);

const globalDb = globalThis as unknown as {
  compoundPool?: Pool;
  compoundPoolUrl?: string;
  compoundPoolSignature?: string;
};

export function database() {
  if (!process.env.DATABASE_URL)
    throw new Error(
      "DATABASE_URL is not configured. See .env.example and BACKEND.md.",
    );
  const requestedMax = Number(process.env.DATABASE_POOL_SIZE ?? 10);
  const max = Number.isInteger(requestedMax) && requestedMax >= 1 && requestedMax <= 30 ? requestedMax : 10;
  const signature = JSON.stringify([process.env.DATABASE_URL, max, "cloud-pool-3"]);
  if (globalDb.compoundPool && globalDb.compoundPoolSignature !== signature) {
    const previous = globalDb.compoundPool;
    globalDb.compoundPool = undefined;
    void previous.end().catch(() => {});
  }
  if (!globalDb.compoundPool) {
    globalDb.compoundPool = new ConnectionPool({
      connectionString: process.env.DATABASE_URL,
      max,
      connectionTimeoutMillis: 8000,
      enableChannelBinding: true,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      maxLifetimeSeconds: 300,
      idleTimeoutMillis: 60000,
      statement_timeout: 15000,
      application_name: "compound",
    });
    globalDb.compoundPool.on("error", (error) =>
      console.error("PostgreSQL pool:", error.message),
    );
    globalDb.compoundPoolUrl = process.env.DATABASE_URL;
    globalDb.compoundPoolSignature = signature;
  }
  return globalDb.compoundPool;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const pool = database();
  const client = await pool.connect().catch((error: unknown) => {
    console.error("PostgreSQL connection unavailable:", {
      message: error instanceof Error ? error.message : "Connection failed",
      clients: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount,
    });
    throw new ApiError(503, "DATABASE_UNAVAILABLE", "The database is busy or reconnecting. Please try again in a moment.");
  });
  let discard = false;
  try {
    // SET LOCAL stays within this transaction when using Neon's pooler.
    await client.query("BEGIN; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='8s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function lock(client: PoolClient, key: string) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    key,
  ]);
}

export type Db = PoolClient;
