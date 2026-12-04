import type { TranscriptSegment } from "@/lib/lens-types";
import { ApiError } from "../errors";

export const MAX_TRANSCRIPT_CHARACTERS = 60000;
export const MAX_TRANSCRIPT_SEGMENTS = 3000;

function seconds(value: string) {
  const parts = value.replace(",", ".").split(":").map(Number);
  if (parts.some((p) => !Number.isFinite(p))) return null;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

/** Preserve exact text for evidence checks; timestamps are never invented. */
export function parseTranscript(input: string): TranscriptSegment[] {
  const normalized = input
    .replace(/\r/g, "")
    .replace(/^WEBVTT[^\n]*\n/, "")
    .trim();
  const blocks = normalized.split(/\n\s*\n/);
  const segments: TranscriptSegment[] = [];
  for (const block of blocks) {
    const rows = block.split("\n");
    const timing = rows.findIndex((line) => line.includes("-->"));
    if (timing >= 0) {
      const match = rows[timing].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
      const text = rows
        .slice(timing + 1)
        .join(" ")
        .replace(/<[^>]*>/g, "")
        .trim();
      if (text)
        segments.push({
          id: segments.length,
          text,
          start: match ? seconds(match[1]) : null,
          end: match ? seconds(match[2]) : null,
        });
    } else {
      for (const line of rows.filter((r) => r.trim())) {
        const match = line.match(
          /^\s*\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–:]?\s*(.*)$/,
        );
        const text = (match?.[2] ?? line).trim();
        if (text)
          segments.push({
            id: segments.length,
            text,
            start: match ? seconds(match[1]) : null,
            end: null,
          });
      }
    }
  }
  const split: TranscriptSegment[] = [];
  for (const segment of segments) {
    if (segment.text.length <= 800)
      split.push({ ...segment, id: split.length });
    else {
      const sentences = segment.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [
        segment.text,
      ];
      let chunk = "";
      for (const sentence of sentences) {
        if (chunk.length + sentence.length > 600 && chunk) {
          split.push({
            id: split.length,
            text: chunk.trim(),
            start: segment.start,
            end: segment.end,
          });
          chunk = "";
        }
        chunk += sentence;
      }
      if (chunk.trim())
        split.push({
          id: split.length,
          text: chunk.trim(),
          start: segment.start,
          end: segment.end,
        });
    }
  }
  // Handle punctuation-free transcripts without losing any source text.
  return split
    .flatMap((segment) => {
      if (segment.text.length <= 800) return [segment];
      const chunks: TranscriptSegment[] = [];
      let start = 0;
      while (start < segment.text.length) {
        let end = Math.min(start + 700, segment.text.length);
        if (end < segment.text.length) {
          const boundary = segment.text.lastIndexOf(" ", end);
          if (boundary > start + 350) end = boundary;
        }
        const text = segment.text.slice(start, end).trim();
        if (text) chunks.push({ ...segment, text });
        start = end;
      }
      return chunks;
    })
    .map((segment, id) => ({ ...segment, id }));
}

export function analysisSegments(segments: TranscriptSegment[]) {
  const characters = segments.reduce(
    (total, segment) => total + segment.text.length,
    0,
  );
  if (
    characters > MAX_TRANSCRIPT_CHARACTERS ||
    segments.length > MAX_TRANSCRIPT_SEGMENTS
  )
    throw new ApiError(
      422,
      "TRANSCRIPT_TOO_LONG",
      `The complete transcript exceeds this prototype's ${MAX_TRANSCRIPT_CHARACTERS.toLocaleString("en-IN")}-character or ${MAX_TRANSCRIPT_SEGMENTS.toLocaleString("en-IN")}-segment limit. No excerpt was substituted and no content verdict was produced. Use a shorter complete video or text.`,
    );
  // Every accepted segment goes to the reviewer, in source order. A sampled
  // beginning/middle/end cannot establish whether the actual payoff is missing.
  return [...segments].sort((a, b) => a.id - b.id);
}
