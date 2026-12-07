import { z } from "zod";
import { ApiError } from "../errors";

const responseSchema = z.object({
  results: z.array(z.object({
    title: z.string(),
    url: z.string(),
    content: z.string(),
  })),
});

export async function searchTavily(query: string, signal: AbortSignal) {
  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key)
    throw new ApiError(503, "SEARCH_NOT_CONFIGURED", "Add TAVILY_API_KEY to the server environment.");
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      search_depth: "basic",
      auto_parameters: false,
      max_results: 4,
      include_answer: false,
      include_raw_content: false,
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (response.status === 429 || response.status === 432 || response.status === 433)
    throw new ApiError(503, "SEARCH_LIMIT", "Tavily reached its search limit.");
  if (response.status === 401 || response.status === 403)
    throw new ApiError(503, "SEARCH_AUTHENTICATION", "Tavily rejected the search credentials.");
  if (!response.ok)
    throw new ApiError(503, "SEARCH_UNAVAILABLE", "Tavily search is temporarily unavailable.");
  const { results } = responseSchema.parse(await response.json());
  return results
    .filter(({ url, content }) => /^https?:\/\/[^\s]+$/i.test(url) && content.trim())
    .slice(0, 4)
    .map(({ title, url, content }) => ({
      title: title.trim().slice(0, 160) || "Search source",
      url,
      excerpt: content.trim().slice(0, 1500),
    }));
}
