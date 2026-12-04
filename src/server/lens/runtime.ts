import { ApiError } from "../errors";

export const embeddingModel = () =>
  process.env.LENS_EMBED_MODEL ?? "nomic-embed-text";
const ollamaUrl = () => process.env.LENS_OLLAMA_URL ?? "http://127.0.0.1:11434";

export async function ollama<T>(
  endpoint: string,
  input?: unknown,
  timeout = 150000,
  signal?: AbortSignal,
): Promise<T> {
  try {
    const response = await fetch(
      `${ollamaUrl().replace(/\/$/, "")}/api/${endpoint}`,
      {
        method: input === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json" },
        ...(input === undefined ? {} : { body: JSON.stringify(input) }),
        signal: signal ?? AbortSignal.timeout(timeout),
      },
    );
    if (!response.ok)
      throw new ApiError(
        503,
        "MODEL_UNAVAILABLE",
        "Ollama could not load the requested local model. See LENS.md.",
      );
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      503,
      "MODEL_UNAVAILABLE",
      signal?.aborted
        ? "The local review exceeded its time limit. Retry or request human review."
        : "The local model did not respond. Start Ollama and check LENS.md.",
    );
  }
}
