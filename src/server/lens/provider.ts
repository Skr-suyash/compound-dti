import type { JSONSchema } from "zod/v4/core";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { ApiError } from "../errors";
import { ollama } from "./runtime";

const geminiModels = "https://generativelanguage.googleapis.com/v1beta/models";
export type AnalysisProvider = "gemini" | "groq" | "ollama";
export function analysisProvider(): AnalysisProvider {
  const provider = process.env.LENS_ANALYSIS_PROVIDER ?? "gemini";
  if (provider !== "gemini" && provider !== "groq" && provider !== "ollama")
    throw new ApiError(
      503,
      "MODEL_CONFIGURATION",
      "Set LENS_ANALYSIS_PROVIDER to gemini, groq, or ollama.",
    );
  return provider;
}
export const analysisModel = () =>
  process.env.LENS_ANALYSIS_MODEL ||
  { gemini: "gemini-3.5-flash-lite", groq: "openai/gpt-oss-20b", ollama: "llama3.1:8b" }[analysisProvider()];
export function analysisTimeoutMs() {
  const value = Number(process.env.LENS_ANALYSIS_TIMEOUT_MS);
  return Number.isFinite(value) && value >= 1000
    ? Math.min(value, 300000)
    : { gemini: 120000, groq: 20000, ollama: 150000 }[analysisProvider()];
}
export const analysisIdentity = () =>
  `${analysisProvider()}/${analysisModel()}`;
const geminiKey = () =>
  process.env.LENS_GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
export const analysisKeyName = () =>
  analysisProvider() === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY";
export const analysisConfigured = () =>
  analysisProvider() === "ollama" ||
  Boolean(analysisProvider() === "gemini" ? geminiKey() : process.env.GROQ_API_KEY?.trim());

const healthCache = globalThis as unknown as {
  compoundHostedHealth?: {
    key: string;
    until: number;
    ready: boolean;
    error: string | null;
  };
};
export async function hostedModelStatus() {
  const gemini = analysisProvider() === "gemini";
  const keyName = analysisKeyName();
  const token = gemini ? geminiKey() : process.env.GROQ_API_KEY?.trim();
  if (!token)
    return {
      ready: false,
      error: `Add ${keyName} to the server's .env.local.`,
    };
  const key = createHash("sha256")
    .update(`${token}:${analysisIdentity()}`)
    .digest("hex");
  const cached = healthCache.compoundHostedHealth;
  if (cached?.key === key && cached.until > Date.now())
    return { ready: cached.ready, error: cached.error };
  let ready = false,
    error: string | null = null;
  try {
    const response = await fetch(gemini ? geminiModelUrl() : "https://api.groq.com/openai/v1/models", {
      headers: gemini ? { "x-goog-api-key": token } : { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok)
      error =
        response.status === 401 || response.status === 403
          ? `The provider rejected ${keyName}.`
          : response.status === 404
            ? "The selected hosted model is unavailable to this API key."
            : "The hosted model service is temporarily unavailable.";
    else {
      const data = (await response.json()) as {
        supportedGenerationMethods?: string[];
        data?: { id: string }[];
      };
      ready = gemini
        ? Boolean(data.supportedGenerationMethods?.includes("generateContent"))
        : Boolean(data.data?.some((m) => m.id === analysisModel()));
      if (!ready)
        error = "The selected hosted model is unavailable to this API key.";
    }
  } catch {
    error = "The hosted model service could not be reached.";
  }
  healthCache.compoundHostedHealth = {
    key,
    until: Date.now() + 60000,
    ready,
    error,
  };
  return { ready, error };
}

type Messages = { role: "system" | "user"; content: string }[];

const geminiModelUrl = () => `${geminiModels}/${encodeURIComponent(analysisModel())}`;

function geminiAttemptSignal(deadline: AbortSignal) {
  return AbortSignal.any([deadline, AbortSignal.timeout(40000)]);
}

async function geminiCompletion(
  schema: JSONSchema.JSONSchema,
  messages: Messages,
  outputTokens: number,
  signal: AbortSignal,
): Promise<string> {
  const key = geminiKey();
  if (!key)
    throw new ApiError(503, "MODEL_NOT_CONFIGURED", "Add GEMINI_API_KEY to the server environment.");
  // Zod's dialect marker is outside Gemini's supported response-schema keywords.
  const responseSchema = { ...schema };
  delete responseSchema.$schema;
  try {
    const url = `${geminiModelUrl()}:generateContent`;
    const systemParts = messages.filter((m) => m.role === "system").map((m) => ({ text: m.content }));
    const contents = messages.filter((m) => m.role === "user").map((m) => ({
      role: m.role, parts: [{ text: m.content }],
    }));
    const generationConfig = {
      maxOutputTokens: Math.max(3072, outputTokens * 3),
      thinkingConfig: { thinkingLevel: "LOW" },
      responseMimeType: "application/json",
    };
    const request: RequestInit = {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: systemParts },
        contents,
        generationConfig: { ...generationConfig, responseJsonSchema: responseSchema },
      }),
    };
    let response: Response;
    try {
      const attemptSignal = geminiAttemptSignal(signal);
      response = await fetch(url, { ...request, signal: attemptSignal });
      if ([502, 503, 504].includes(response.status)) {
        await response.body?.cancel();
        throw new Error("Temporary Gemini response");
      }
      if (response.ok) {
        // Read the whole first response under the same attempt budget.
        return geminiText(await response.json());
      }
    } catch (error) {
      if (signal.aborted || error instanceof ApiError) throw error;
      // A slow structured generation can stall before headers. Retry once in JSON mode
      // and let the caller's existing schema validation enforce the response contract.
      await wait(500, undefined, { signal });
      response = await fetch(url, {
        ...request,
        body: JSON.stringify({
          systemInstruction: { parts: [
            ...systemParts,
            { text: `Return a JSON object matching this schema exactly: ${JSON.stringify(responseSchema)}` },
          ] },
          contents,
          generationConfig,
        }),
        signal: geminiAttemptSignal(signal),
      });
    }
    if (response.status === 401 || response.status === 403)
      throw new ApiError(503, "MODEL_AUTHENTICATION", "Gemini rejected the server credentials. Check GEMINI_API_KEY and model access.");
    if (response.status === 429)
      throw new ApiError(503, "MODEL_RATE_LIMITED", "Gemini reached its provider limit. Retry shortly or request human review.");
    if (response.status === 400 || response.status === 404)
      throw new ApiError(503, "MODEL_CONFIGURATION", "Gemini rejected the model or review configuration. Check LENS_ANALYSIS_MODEL.");
    if (!response.ok)
      throw new ApiError(503, "MODEL_UNAVAILABLE", "Gemini is temporarily unavailable.");
    return geminiText(await response.json());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const timedOut = signal.aborted || (error instanceof Error && error.name === "TimeoutError");
    throw new ApiError(503, timedOut ? "MODEL_TIMEOUT" : "MODEL_UNAVAILABLE",
      timedOut ? "Gemini did not respond in time. The review can be retried." : "The Gemini service could not be reached.");
  }
}

function geminiText(result: {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
}) {
  const candidate = result.candidates?.[0];
  const text = candidate?.content?.parts?.filter((part) => !part.thought)
    .map((part) => part.text ?? "").join("");
  if (candidate?.finishReason !== "STOP" || !text)
    throw new ApiError(502, "INVALID_MODEL_OUTPUT", "Gemini did not return a complete assessment.");
  return text;
}

export async function structuredCompletion(
  name: string,
  schema: JSONSchema.JSONSchema,
  messages: Messages,
  outputTokens: number,
  signal: AbortSignal,
  attempt = 0,
): Promise<string> {
  if (analysisProvider() === "gemini")
    return geminiCompletion(schema, messages, outputTokens, signal);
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
