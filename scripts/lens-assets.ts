import { createHash, randomBytes } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  appendFile,
  access,
} from "node:fs/promises";
import path from "node:path";

const revision = "2bd00529e2a8fc5322b0f0a85deda329c0c1723b";
const repository = "Normalcable/Brainrot-Classifier-Fullstack";
async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const root = path.join(process.cwd(), ".local", "lens-models");
  await mkdir(root, { recursive: true });
  const manifest: {
    repository: string;
    revision: string;
    files: { path: string; sha256: string; bytes: number }[];
  } = { repository, revision, files: [] };
  for (const version of ["model1_checkpoints", "model2_checkpoints"]) {
    await mkdir(path.join(root, version), { recursive: true });
    for (const fold of [1, 2, 3]) {
      const relative = `${version}/BEST_fold${fold}.pt`;
      const local = path.join(root, relative);
      let data: Buffer;
      if (await exists(local)) data = await readFile(local);
      else {
        console.log(
          `Downloading ${relative} from the pinned upstream revision…`,
        );
        const response = await fetch(
          `https://raw.githubusercontent.com/${repository}/${revision}/${relative}`,
          { signal: AbortSignal.timeout(120000) },
        );
        if (!response.ok)
          throw new Error(`Checkpoint download failed (${response.status}).`);
        data = Buffer.from(await response.arrayBuffer());
        if (data.length !== 13060203 || data.subarray(0, 2).toString() !== "PK")
          throw new Error(
            "Checkpoint is not the expected complete PyTorch archive.",
          );
        await writeFile(local, data);
      }
      if (data.length !== 13060203)
        throw new Error(`Unexpected checkpoint size for ${relative}.`);
      manifest.files.push({
        path: relative,
        sha256: createHash("sha256").update(data).digest("hex"),
        bytes: data.length,
      });
    }
  }
  await writeFile(
    path.join(root, "provenance.json"),
    JSON.stringify(manifest, null, 2),
  );
  const envPath = path.join(process.cwd(), ".env.local");
  const current = (await exists(envPath))
    ? await readFile(envPath, "utf8")
    : "";
  const config = {
    LENS_OLLAMA_URL: "http://127.0.0.1:11434",
    LENS_ANALYSIS_MODEL: "llama3.1:8b",
    LENS_EMBED_MODEL: "nomic-embed-text",
    LENS_WORKER_URL: "http://127.0.0.1:8001",
    LENS_WORKER_TOKEN: randomBytes(32).toString("hex"),
  };
  const missing = Object.entries(config).filter(
    ([key]) => !new RegExp(`^${key}=`, "m").test(current),
  );
  if (missing.length)
    await appendFile(
      envPath,
      `\n${missing.map(([key, value]) => `${key}=${value}`).join("\n")}\n`,
    );
  console.log(
    "Six actual upstream checkpoints are ready. Provenance is recorded in .local/lens-models/provenance.json.",
  );
  console.log(
    "See ml/UPSTREAM.md for model scope and upstream licensing status. Existing environment values were preserved.",
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
