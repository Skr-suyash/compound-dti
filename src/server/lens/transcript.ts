import type { TranscriptSegment } from "@/lib/lens-types";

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
  // Handle punctuation-free transcripts too; never silently drop an oversized
  // segment when selecting the model's bounded context.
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
  const selected: TranscriptSegment[] = [];
  let size = 0;
  // Spread a bounded context across beginning, middle, and end of long material.
  const order =
    segments.length > 40
      ? [
          ...segments.slice(0, 12),
          ...segments.slice(
            Math.max(12, Math.floor(segments.length / 2) - 6),
            Math.floor(segments.length / 2) + 6,
          ),
          ...segments.slice(-16),
        ]
      : segments;
  for (const segment of order) {
    if (size + segment.text.length > 11000) continue;
    selected.push(segment);
    size += segment.text.length;
  }
  return selected.sort((a, b) => a.id - b.id);
}
