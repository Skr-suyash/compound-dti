import { loadEnvConfig } from "@next/env";
import { spawn } from "node:child_process";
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
if (!process.env.LENS_WORKER_TOKEN)
  throw new Error(
    "Run npm run lens:weights to configure the local worker token first.",
  );
const child = spawn(
  python,
  ["-m", "uvicorn", "ml.worker:app", "--host", "127.0.0.1", "--port", "8001"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      HF_HOME: path.join(cache, "huggingface"),
      TORCH_HOME: path.join(cache, "torch"),
      LENS_CACHE_DIR: cache,
      LENS_MODEL_DIR: path.join(process.cwd(), ".local", "lens-models"),
    },
  },
);
child.on("error", () => {
  console.error(
    "Could not start the Lens worker. Install ml/requirements.txt in .local/lens-venv first; see LENS.md.",
  );
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => child.kill(signal));
