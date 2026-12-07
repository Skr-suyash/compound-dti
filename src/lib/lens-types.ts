import type { Counts, RatingValue } from "./types";

export const LENS_SIGNALS = [
  "promise_gap",
  "engagement_bait",
  "empty_repetition",
  "manufactured_urgency",
  "outrage_bait",
] as const;
export type LensSignalId = (typeof LENS_SIGNALS)[number];
export interface TranscriptSegment {
  id: number;
  text: string;
  start: number | null;
  end: number | null;
}
export interface LensEvidence {
  segmentId: number;
  quote: string;
  signal: LensSignalId;
  explanation: string;
}
export interface LensSemantic {
  summary: string;
  promise: string;
  payoff: string;
  intent: "inform" | "entertain" | "persuade" | "unclear";
  signals: Record<LensSignalId, number>;
  evidence: LensEvidence[];
  uncertainty: string[];
  risk: number;
  engine: string;
  model: string;
  durationMs: number;
  evidenceRejected: number;
  verification?: {
    claims: {
      segmentId: number;
      claim: string;
      explanation: string;
      status: "supported" | "contradicted" | "misleading" | "unverified";
    }[];
    advertising: {
      status: "none" | "disclosed" | "suspected_undisclosed" | "misleading";
      finding: { segmentId: number; explanation: string };
    } | null;
    sources: { title: string; url: string }[];
    searchIncomplete?: boolean;
  };
  review?: {
    promiseType?:
      | "practical_instruction"
      | "specific_reveal"
      | "story_or_humor"
      | "opinion_or_review"
      | "none"
      | "unclear";
    matchingPayoffPresent?: boolean;
    supported?: Record<LensSignalId, boolean>;
    evidence: LensEvidence[];
    explanation: string;
    rejectedSignals: LensSignalId[];
    promiseDelivery?: "delivered" | "withheld" | "unclear" | "not_applicable";
    actualPayoff?: string;
  };
}
export interface VideoPrediction {
  probability: number;
  folds: number[];
  modalityWeights: number[];
  frameScores: number[];
  modelVersion: string;
  checkpoint: string;
  transcript: string;
  segments: TranscriptSegment[];
  warnings: string[];
  timings: Record<string, number>;
  duration: number;
  frames: number;
}
export interface LensCommunity {
  counts: Counts;
  n: number;
  mean: number;
  lower: number;
  upper: number;
  worthRate: number;
  verdict: "awaiting_readers" | "mixed" | "worthwhile" | "flagged";
  myRating: RatingValue | null;
  quorum: number;
}
export interface LensReport {
  quality?: import("./quality").QualityDecision;
  semantic: LensSemantic;
  video: VideoPrediction | null;
  modelRisk: number;
  classifier: {
    probability: number;
    version: number;
    curatedCount: number;
    reviewedCount: number;
  } | null;
  assessment: "review_suggested" | "likely_worthwhile" | "needs_context";
  coverage: string;
  transcriptCoverage?: {
    reviewedSegments: number;
    totalSegments: number;
    reviewedCharacters: number;
    totalCharacters: number;
    sourceComplete: boolean;
  };
  scopeNote?: string;
  computedAt: string;
  cached: boolean;
  classifierNote?: string;
  cacheSourceAt?: string;
}
export interface LensJob {
  id: string;
  title: string;
  source: "text" | "youtube" | "video" | "post";
  status: "queued" | "running" | "complete" | "failed";
  stage: string;
  createdAt: string;
  updatedAt: string;
  error: string | null;
  transcript: TranscriptSegment[];
  report: LensReport | null;
  community: LensCommunity;
  postId: string | null;
}
export interface LensStatus {
  ollama: boolean;
  analysisProvider: "gemini" | "groq" | "ollama";
  analysisConfigured: boolean;
  analysisReady: boolean;
  analysisError: string | null;
  embeddingReady: boolean;
  analysisModel: string;
  embeddingModel: string;
  availableModels: string[];
  videoWorker: boolean;
  videoReady: boolean;
  checkpointSource: string;
  classifier: {
    version: number;
    curatedCount: number;
    reviewedCount: number;
    embeddingModel: string;
  } | null;
}
export const SIGNAL_NAMES: Record<LensSignalId, string> = {
  promise_gap: "Promise vs payoff",
  engagement_bait: "Engagement bait",
  empty_repetition: "Empty repetition",
  manufactured_urgency: "Manufactured urgency",
  outrage_bait: "Outrage farming",
};
