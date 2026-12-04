import { loadEnvConfig } from "@next/env";
import { spawn, type ChildProcess } from "node:child_process";
import { access } from "node:fs/promises";
import { createConnection } from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";

const root = process.cwd();
loadEnvConfig(root, true);
type Service = { name: string; child: ChildProcess; done: Promise<number | null>; ready: boolean };
const owned: Service[] = [];
let stopping: Promise<void> | undefined;
const local = (host: string) => ["localhost", "127.0.0.1", "::1"].includes(host);
const hostname = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");
const log = (message: string) => console.log(`[dev:all] ${message}`);

function listening(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const finish = (up: boolean) => { socket.destroy(); resolve(up); };
    socket.setTimeout(600);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

function start(name: string, command: string, args: string[], ipc = false, persistent = true, env = process.env) {
  if (stopping) throw new Error("Startup cancelled.");
  log(`Starting ${name}...`);
  const child = spawn(command, args, {
    cwd: root, env, windowsHide: true,
    stdio: ipc ? ["ignore", "inherit", "inherit", "ipc"] : ["ignore", "inherit", "inherit"],
  });
  const service: Service = { name, child, ready: false, done: Promise.resolve(null) };
  service.done = new Promise((resolve) => {
    child.once("error", () => {
      console.error(`[dev:all] Could not launch ${name}. Check its installation in LENS.md.`);
      resolve(1);
      void shutdown(1);
    });
    child.once("exit", (code) => {
      resolve(code);
      if (persistent && !stopping) {
        console.error(`[dev:all] ${name} stopped unexpectedly (exit ${code ?? "signal"}).`);
        void shutdown(1);
      }
    });
  });
  child.on("message", (message) => { if (message === "compound:ready") service.ready = true; });
  owned.push(service);
  return service;
}

const script = (name: string, file: string, args: string[] = [], persistent = true) =>
  start(name, process.execPath, ["--import", "tsx", path.join(root, "scripts", file), ...args], true, persistent);

async function waitFor(name: string, check: () => Promise<boolean>, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (stopping) throw new Error("Startup cancelled.");
    if (await check()) return;
    await delay(400);
  }
  throw new Error(`${name} did not become ready. Check its logs above.`);
}

async function httpReady(url: string, token?: string, worker = false) {
  try {
    const response = await fetch(url, {
      headers: token ? { "X-Lens-Token": token } : {},
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return false;
    const body = await response.json();
    return worker ? body.status === "ok" && body.checkpoints === true : Array.isArray(body.models);
  } catch { return false; }
}

async function appReady(port: number) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
    const body = await response.json();
    return response.ok && body.status === "ok" && body.database === "postgresql";
  } catch { return false; }
}

async function stop(service: Service) {
  const child = service.child;
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (child.connected) child.send("compound:stop", () => {});
  else if (process.platform === "win32") {
    // Only terminate trees created by this launcher. PostgreSQL uses graceful IPC above.
    const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    await new Promise<void>((resolve) => { killer.once("exit", () => resolve()); killer.once("error", () => resolve()); });
  } else child.kill("SIGTERM");
  const exited = await Promise.race([service.done.then(() => true), delay(10000).then(() => false)]);
  if (!exited && child.exitCode === null && child.signalCode === null) {
    if (process.platform === "win32") {
      const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      await new Promise<void>((resolve) => { killer.once("exit", () => resolve()); killer.once("error", () => resolve()); });
    } else child.kill("SIGKILL");
  }
}

function shutdown(code: number): Promise<void> {
  if (!stopping) stopping = (async () => {
    log("Stopping services started by this command...");
    for (const service of [...owned].reverse()) await stop(service);
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.exit(code);
  })();
  return stopping;
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void shutdown(0));
// Allows an owning terminal/helper to request the same graceful shutdown.
process.on("message", (message) => { if (message === "compound:stop") void shutdown(0); });
process.on("disconnect", () => void shutdown(0));
if (process.stdin.isTTY) {
  // Read Ctrl+C directly as well as OS signals, including Windows terminal hosts.
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("data", (input: Buffer) => {
    if (input.includes(3)) void shutdown(0);
  });
}

async function main() {
  const python = process.env.LENS_PYTHON ?? path.join(root, ".local", "lens-venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  try { await access(python); }
  catch { throw new Error("Set up the Python environment in LENS.md before running dev:all."); }
  if (!process.env.LENS_WORKER_TOKEN) throw new Error("Run npm run lens:weights first. See LENS.md for one-time model setup.");
  if ((process.env.LENS_ANALYSIS_PROVIDER ?? "groq") === "groq" && !process.env.GROQ_API_KEY?.trim())
    throw new Error("Add GROQ_API_KEY to .env.local for hosted review, then run dev:all again.");

  const dbPort = Number(process.env.LOCAL_POSTGRES_PORT ?? 55432);
  const configured = process.env.DATABASE_URL;
  const target = configured ? new URL(configured) : new URL(`postgresql://127.0.0.1:${dbPort}`);
  const remoteDatabase = !local(hostname(target));
  if (remoteDatabase) {
    // Remote endpoints may need DNS/TLS negotiation or a serverless wake-up.
    // Validate them through PostgreSQL below, not a 600 ms local port probe.
    log("Using the configured online PostgreSQL database.");
  } else if (await listening(hostname(target), Number(target.port || 5432))) {
    if (!configured) throw new Error("PostgreSQL is already running. Set its DATABASE_URL in .env.local.");
    log("Reusing the configured PostgreSQL server.");
  } else {
    if (!local(hostname(target)) || Number(target.port || 5432) !== dbPort)
      throw new Error("The configured PostgreSQL server is unavailable. Start it or configure the local server in BACKEND.md.");
    const postgres = script("PostgreSQL", "local-postgres.ts");
    await waitFor("PostgreSQL", async () => postgres.ready);
    loadEnvConfig(root, true, console, true);
  }
  // Inspect the schema, then choose fresh setup or migrations without reseeding existing data.
  const db = new Client({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, connectionTimeoutMillis: remoteDatabase ? 30000 : 5000, enableChannelBinding: true });
  let fresh: boolean;
  try {
    await db.connect();
    const result = await db.query("SELECT to_regclass('public.users') AS users");
    fresh = result.rows[0].users === null;
  } finally { await db.end(); }
  const setup = script("Database setup", "database.ts", [fresh ? "setup" : "migrate"], false);
  if (await setup.done !== 0) throw new Error("Database setup failed. Check the logs above.");

  const ollama = new URL(process.env.LENS_OLLAMA_URL ?? "http://127.0.0.1:11434");
  if (await httpReady(new URL("/api/tags", ollama).href)) log("Reusing Ollama.");
  else {
    if (!local(hostname(ollama))) throw new Error("Start the configured remote Ollama server before dev:all.");
    start("Ollama", "ollama", ["serve"], false, true, { ...process.env, OLLAMA_HOST: ollama.host });
    await waitFor("Ollama", () => httpReady(new URL("/api/tags", ollama).href));
  }
  const tags = await fetch(new URL("/api/tags", ollama), { signal: AbortSignal.timeout(3000) });
  const models = await tags.json() as { models?: { name: string }[] };
  const embedModel = process.env.LENS_EMBED_MODEL ?? "nomic-embed-text";
  if (!models.models?.some(({ name }) => name === embedModel || name === `${embedModel}:latest`))
    throw new Error(`The embedding model is missing. Run: ollama pull ${embedModel}`);

  const worker = new URL(process.env.LENS_WORKER_URL ?? "http://127.0.0.1:8001");
  const workerReady = () => httpReady(new URL("/health", worker).href, process.env.LENS_WORKER_TOKEN, true);
  if (await workerReady()) log("Reusing the Lens video worker.");
  else {
    if (!local(hostname(worker))) throw new Error("Start the configured remote Lens worker before dev:all.");
    if (await listening(hostname(worker), Number(worker.port || 8001)))
      throw new Error("The Lens worker port is occupied, but health/authentication failed. Check LENS_WORKER_TOKEN and the running worker.");
    try {
      for (const version of ["model1_checkpoints", "model2_checkpoints"])
        for (const fold of [1, 2, 3])
          await access(path.join(root, ".local", "lens-models", version, `BEST_fold${fold}.pt`));
    } catch { throw new Error("Video checkpoints are missing. Run npm run lens:weights first."); }
    script("Lens video worker", "lens-worker.ts");
    // Allow time for Python/model-library startup on slower machines.
    await waitFor("Lens video worker", workerReady, 180000);
  }

  const port = Number(process.env.PORT ?? (new URL(process.env.APP_URL ?? "http://localhost:3000").port || 3000));
  if (await listening("127.0.0.1", port)) {
    if (!(await appReady(port))) throw new Error(`Port ${port} is occupied, but Compound health failed. Stop the other app first.`);
    log("Reusing the running app.");
  } else {
    start("Next.js", process.execPath, ["--import", pathToFileURL(path.join(root, "scripts", "dev-control.mjs")).href, path.join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "--port", String(port)], true);
    await waitFor("Next.js", () => appReady(port), 120000);
  }
  log(`Ready: http://localhost:${port}/demo (or /lens). Press Ctrl+C to stop.`);
  log("Existing services will stay running. Groq runs online; video models load on the first video request.");
}

main().catch((error) => {
  if (!stopping) console.error(`[dev:all] ${error instanceof Error ? error.message : "Startup failed."}`);
  void shutdown(1);
});
