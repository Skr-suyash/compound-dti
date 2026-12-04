import { loadEnvConfig } from "@next/env";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
loadEnvConfig(process.cwd());
const python =
  process.env.LENS_PYTHON ??
  path.join(
    process.cwd(),
    ".local",
    "lens-venv",
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
const cache = path.join(process.cwd(), ".local", "lens-cache");
mkdirSync(cache, { recursive: true });
const stopFile = path.join(cache, `worker-${randomUUID()}.stop`);
const worker = new URL(process.env.LENS_WORKER_URL ?? "http://127.0.0.1:8001");
const host = worker.hostname.replace(/^\[|\]$/g, "");
if (!["127.0.0.1", "localhost", "::1"].includes(host))
  throw new Error("The local Lens worker must bind to a loopback address.");
if (!process.env.LENS_WORKER_TOKEN)
  throw new Error(
    "Run npm run lens:weights to configure the local worker token first.",
  );
const child = spawn(
  python,
  ["-m", "ml.serve", "--host", host, "--port", worker.port || "8001"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      HF_HOME: path.join(cache, "huggingface"),
      TORCH_HOME: path.join(cache, "torch"),
      LENS_CACHE_DIR: cache,
      LENS_MODEL_DIR: path.join(process.cwd(), ".local", "lens-models"),
      LENS_STOP_FILE: stopFile,
    },
  },
);
child.on("error", () => {
  console.error(
    "Could not start the Lens worker. Install ml/requirements.txt in .local/lens-venv first; see LENS.md.",
  );
  process.exitCode = 1;
});
let stopping = false;
child.on("exit", (code) => {
  process.exitCode = stopping ? 0 : code ?? 1;
});
function stop() {
  if (stopping) return;
  stopping = true;
  // Let Uvicorn close itself; terminating a Windows virtualenv shim can orphan Python.
  if (child.exitCode === null && child.signalCode === null)
    writeFileSync(stopFile, "stop");
  if (process.connected) process.disconnect?.();
}
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, stop);
process.on("message", (message) => {
  if (message === "compound:stop") stop();
});
process.on("disconnect", stop);
