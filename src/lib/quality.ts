import type { LensReport, LensSignalId } from "./lens-types";
export const QUALITY_POLICY = "compound-quality-3";
export interface QualityDecision {
  outcome: "allow" | "review" | "flag";
  policy: string;
  reasons: string[];
  supportedSignals: LensSignalId[];
  limitations: string[];
}
export interface PostQuality {
  outcome: "pending" | "allow" | "review" | "flag";
  reason: string;
  policy: string;
  revision: string;
  jobId: string | null;
  humanReviewed: boolean;
}
/** Conservative prototype policy; scores are not calibrated harm probabilities. */
export function evaluateQuality(
  report: LensReport,
  complete = true,
): QualityDecision {
  const s = report.semantic,
    limitations: string[] = [];
  const coverage = report.transcriptCoverage;
  if (
    !complete ||
    report.coverage.includes("partial context") ||
    (coverage &&
      (!coverage.sourceComplete ||
        coverage.reviewedSegments < coverage.totalSegments ||
        coverage.reviewedCharacters < coverage.totalCharacters))
  )
    limitations.push("Only part of the content was reviewed.");
  if (s.evidenceRejected)
    limitations.push(
      "Some proposed quotations could not be grounded in the source.",
    );
  if (s.uncertainty.length) limitations.push(...s.uncertainty);
  for (const check of s.verification?.claims ?? []) {
    if (check.status !== "supported")
      limitations.push(`Fact check (${check.status}): ${check.claim}`);
  }
  const advertising = s.verification?.advertising;
  if (advertising?.status === "misleading" || advertising?.status === "suspected_undisclosed")
    limitations.push(`Advertising needs review: ${advertising.finding.explanation}`);
  if (s.review?.promiseDelivery === "unclear")
    limitations.push("The audience payoff is unclear.");
  if (report.video) {
    if (
      Math.max(...report.video.folds) - Math.min(...report.video.folds) >
      0.25
    )
      limitations.push("The trained video folds disagree substantially.");
    if (Math.abs(report.video.probability - s.risk) > 0.4)
      limitations.push("Video and transcript assessments disagree.");
    if (
      report.video.warnings.some((w) =>
        /no reliable|missing|no readable/i.test(w),
      )
    )
      limitations.push("A media input is missing.");
  }
  const supportedSignals = Object.entries(s.signals)
    .filter(([key, score]) => {
      const signal = key as LensSignalId;
      if (
        signal === "promise_gap" &&
        !["practical_instruction", "specific_reveal"].includes(
          s.review?.promiseType ?? "",
        )
      )
        return false;
      return (
        score >= 0.75 &&
        s.evidence.some((e) => e.signal === signal) &&
        s.review?.supported?.[signal] === true &&
        s.review.evidence.some((e) => e.signal === signal)
      );
    })
    .map(([key]) => key as LensSignalId);
  if (limitations.length)
    return {
      outcome: "review",
      policy: QUALITY_POLICY,
      reasons: [
        "Human review is needed because the evidence has unresolved limits.",
      ],
      supportedSignals,
      limitations: [...new Set(limitations)],
    };
  if (supportedSignals.length)
    return {
      outcome: "flag",
      policy: QUALITY_POLICY,
      reasons: [
        "Strong attention-manipulation signals have source quotations supported by both review passes.",
      ],
      supportedSignals,
      limitations: [],
    };
  if (
    Object.values(s.signals).some((n) => n >= 0.35) ||
    (report.video?.probability ?? 0) > 0.65
  )
    return {
      outcome: "review",
      policy: QUALITY_POLICY,
      reasons: [
        "A signal needs more context or stronger corroborating evidence.",
      ],
      supportedSignals: [],
      limitations: [],
    };
  return {
    outcome: "allow",
    policy: QUALITY_POLICY,
    reasons: [
      "No supported attention-manipulation tactic was found in the supplied content.",
    ],
    supportedSignals: [],
    limitations: [
      "A prototype review cannot guarantee safety, truth, or freedom from addiction.",
    ],
  };
}
