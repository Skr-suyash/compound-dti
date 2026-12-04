import type { JSONSchema } from "zod/v4/core";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { ApiError } from "../errors";
import { ollama } from "./runtime";

export type AnalysisProvider = "groq" | "ollama";
export function analysisProvider(): AnalysisProvider {
  const provider = process.env.LENS_ANALYSIS_PROVIDER ?? "groq";
  if (provider !== "groq" && provider !== "ollama")
    throw new ApiError(
      503,
      "MODEL_CONFIGURATION",
      "Set LENS_ANALYSIS_PROVIDER to groq or ollama.",
    );
  return provider;
}
export const analysisModel = () =>
  process.env.LENS_ANALYSIS_MODEL ||
  (analysisProvider() === "groq" ? "openai/gpt-oss-20b" : "llama3.1:8b");
export function analysisTimeoutMs() {
  const value = Number(process.env.LENS_ANALYSIS_TIMEOUT_MS);
  return Number.isFinite(value) && value >= 1000
    ? Math.min(value, 300000)
    : analysisProvider() === "groq"
      ? 20000
      : 150000;
}
export const analysisIdentity = () =>
  `${analysisProvider()}/${analysisModel()}`;
export const analysisConfigured = () =>
  analysisProvider() === "ollama" || Boolean(process.env.GROQ_API_KEY?.trim());

const healthCache = globalThis as unknown as {
  compoundGroqHealth?: {
    key: string;
    until: number;
    ready: boolean;
    error: string | null;
  };
};
export async function hostedModelStatus() {
  const token = process.env.GROQ_API_KEY?.trim();
  if (!token)
    return {
      ready: false,
      error: "Add GROQ_API_KEY to the server's .env.local.",
    };
  const key = createHash("sha256")
    .update(`${token}:${analysisModel()}`)
    .digest("hex");
  const cached = healthCache.compoundGroqHealth;
  if (cached?.key === key && cached.until > Date.now())
    return { ready: cached.ready, error: cached.error };
  let ready = false,
    error: string | null = null;
  try {
    const response = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok)
      error =
        response.status === 401 || response.status === 403
          ? "Groq rejected the API credentials."
          : "Groq is temporarily unavailable.";
    else {
      const data = (await response.json()) as { data?: { id: string }[] };
      ready = Boolean(data.data?.some((m) => m.id === analysisModel()));
      if (!ready)
        error = "The selected hosted model is unavailable to this API key.";
    }
  } catch {
    error = "The hosted model service could not be reached.";
  }
  healthCache.compoundGroqHealth = {
    key,
    until: Date.now() + 60000,
    ready,
    error,
  };
  return { ready, error };
}

type Messages = { role: "system" | "user"; content: string }[];
export async function structuredCompletion(
  name: string,
  schema: JSONSchema.JSONSchema,
  messages: Messages,
  outputTokens: number,
  signal: AbortSignal,
  attempt = 0,
): Promise<string> {
  if (analysisProvider() === "ollama") {
    const result = await ollama<{ message: { content: string } }>(
      "chat",
      {
        model: analysisModel(),
        stream: false,
        format: schema,
        keep_alive: "10m",
        messages,
        options: {
          temperature: 0,
          seed: 42,
          num_ctx: 8192,
          num_predict: outputTokens,
        },
      },
      analysisTimeoutMs(),
      signal,
    );
    return result.message.content;
  }
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key)
    throw new ApiError(
      503,
      "MODEL_NOT_CONFIGURED",
      "Hosted review is not configured. Add GROQ_API_KEY to the server's .env.local, then retry. Your post remains private.",
    );
  let response: Response;
  try {
    response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: analysisModel(),
        stream: false,
        temperature: 0,
        // Leave room for low-effort reasoning as well as the concise JSON answer.
        max_completion_tokens: Math.max(2400, outputTokens * 3),
        reasoning_effort: "low",
        messages,
        response_format: {
          type: "json_schema",
          json_schema: { name, strict: true, schema },
        },
      }),
      signal,
    });
    if (!response.ok) {
      // Never echo upstream bodies: they may contain supplied content or account details.
      if (response.status === 400) {
        const failure = (await response.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        if (failure?.error?.code === "json_validate_failed") {
          if (attempt === 0 && !signal.aborted)
            return structuredCompletion(
              name,
              schema,
              messages.map((message) =>
                message.role === "system"
                  ? {
                      ...message,
                      content: `${message.content}\nThe previous generation exceeded a schema limit. Obey every string/array length and numeric range. Use the required numbered source references and concise explanations; do not add fields outside the schema. Return only the schema's fields.`,
                    }
                  : message,
              ),
              outputTokens,
              signal,
              1,
            );
          throw new ApiError(
            502,
            "INVALID_MODEL_OUTPUT",
            "The hosted model could not produce a valid structured assessment. Retry or request human review.",
          );
        }
      }
      if (response.status === 401 || response.status === 403)
        throw new ApiError(
          503,
          "MODEL_AUTHENTICATION",
          "Groq rejected the server's API credentials. Check GROQ_API_KEY and model access, then retry.",
        );
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("retry-after"));
        if (
          attempt === 0 &&
          Number.isFinite(retryAfter) &&
          retryAfter > 0 &&
          retryAfter <= 5 &&
          !signal.aborted
        ) {
          await wait(Math.ceil(retryAfter * 1000), undefined, { signal });
          return structuredCompletion(
            name,
            schema,
            messages,
            outputTokens,
            signal,
            1,
          );
        }
        throw new ApiError(
          503,
          "MODEL_RATE_LIMITED",
          "Hosted review reached its provider limit. Retry shortly or request human review; the post remains private.",
        );
      }
      if (response.status === 400 || response.status === 404)
        throw new ApiError(
          503,
          "MODEL_CONFIGURATION",
          "Groq rejected the selected model or structured-output configuration. Check LENS_ANALYSIS_MODEL in LENS.md.",
        );
      throw new ApiError(
        503,
        "MODEL_UNAVAILABLE",
        "Hosted review is temporarily unavailable. Retry or request human review.",
      );
    }
    const result = (await response.json()) as {
      choices?: {
        finish_reason?: string;
        message?: { content?: string | null; refusal?: string | null };
      }[];
    };
    const choice = result.choices?.[0];
    if (
      choice?.finish_reason !== "stop" ||
      choice.message?.refusal ||
      !choice.message?.content
    )
      throw new ApiError(
        502,
        "INVALID_MODEL_OUTPUT",
        "Hosted review did not return a complete assessment. Retry or request human review.",
      );
    return choice.message.content;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      503,
      signal.aborted ? "MODEL_TIMEOUT" : "MODEL_UNAVAILABLE",
      signal.aborted
        ? `Hosted review exceeded its ${Math.round(analysisTimeoutMs() / 1000)}-second limit. Retry or request human review; your post remains private.`
        : "The hosted model could not be reached. Check the server's connection and retry.",
    );
  }
}
