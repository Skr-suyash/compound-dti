import type { FeedItem, Post, TopicId } from "./types";
import { posteriorFor } from "./scoring";

export type Intention = "learn" | "relax" | "connect";
export const INTENTIONS = {
  learn: {
    label: "Understand something",
    short: "Learn",
    description: "Explanations, ideas, and useful context.",
  },
  relax: {
    label: "Enjoy a little downtime",
    short: "Relax",
    description: "A lighter selection. Enjoyment counts as value.",
  },
  connect: {
    label: "Connect with people",
    short: "Connect",
    description: "Notes, conversations, and people you chose to follow.",
  },
} as const;
export const BUDGETS = [3, 5, 7, 10, 15] as const;
export interface SessionChoice {
  intention: Intention;
  budgetMinutes: number;
  focusTopic: TopicId | null;
}
export interface PlanItem extends FeedItem {
  estimatedSeconds: number;
  score: number;
  reasons: string[];
}
export interface SessionReceipt {
  sessionId: string;
  day: string;
  intention: Intention;
  budgetMinutes: number;
  activeSeconds: number;
  explored: { id: string; title: string; topic: TopicId }[];
  saved: { id: string; title: string }[];
  reflection: string;
  endedAt: string;
}
export interface IntentionalSession extends SessionChoice {
  id: string;
  status: "active" | "paused" | "ended";
  day: string;
  poolIds: string[];
  plan: PlanItem[];
  activeSeconds: number;
  startedAt: string;
  receipt: SessionReceipt | null;
}
export const estimatedSeconds = (p: Post) =>
  p.media?.kind === "clip" && p.media.duration
    ? Math.ceil(p.media.duration)
    : Math.max(30, Math.ceil(p.readMinutes * 60));

/** Explicit choices only. Duration, views, replies, and repeat plays never affect score. */
export function planSession(
  posts: Post[],
  items: FeedItem[],
  choice: SessionChoice,
  following: string[],
): PlanItem[] {
  const candidates = items
    .flatMap((item) => {
      const p = posts.find((p) => p.id === item.postId);
      if (
        !p ||
        p.status !== "screened" ||
        p.quality?.outcome !== "allow" ||
        p.verdict === "junk" ||
        (choice.focusTopic && p.topic !== choice.focusTopic)
      )
        return [];
      const format =
        choice.intention === "learn"
          ? p.type === "text" || p.type === "link"
            ? 1
            : p.type === "video"
              ? 0.8
              : 0.55
          : choice.intention === "relax"
            ? ["image", "spark", "video"].includes(p.type)
              ? 1
              : p.type === "note"
                ? 0.85
                : 0.4
            : p.type === "note"
              ? 1
              : following.includes(p.authorHandle)
                ? 0.9
                : 0.45;
      const value = posteriorFor(p.counts, 0.5).mean;
      const followed = following.includes(p.authorHandle);
      const reasons = [
        choice.focusTopic
          ? `Matches your chosen ${choice.focusTopic} topic.`
          : `From your chosen topics: ${p.topic}.`,
        choice.intention === "learn"
          ? `${p.type === "text" || p.type === "link" ? "An explanation format" : "A different format"} in your learning selection.`
          : choice.intention === "relax"
            ? `${["image", "spark", "video", "note"].includes(p.type) ? "A lighter format" : "A longer read"} in your relaxed selection.`
            : followed
              ? "From someone you explicitly follow."
              : p.type === "note"
                ? "A note or poll suited to conversation."
                : "A different voice in your connection selection.",
        p.isSeed
          ? "Community evidence here includes illustrative seed data."
          : `${p.counts.worth + p.counts.changed} worthwhile reflections; neutral model prior.`,
      ];
      return [
        {
          ...item,
          estimatedSeconds: estimatedSeconds(p),
          score: Math.round(
            (0.65 * format + 0.25 * value + 0.1 * Number(followed)) * 100,
          ),
          reasons,
        },
      ];
    })
    .sort((a, b) => b.score - a.score || a.postId.localeCompare(b.postId));
  let remaining = choice.budgetMinutes * 60;
  return candidates.filter((item) => {
    if (item.estimatedSeconds > remaining) return false;
    remaining -= item.estimatedSeconds;
    item.reasons.push(
      `Estimated ${Math.round((item.estimatedSeconds / 60) * 10) / 10} minutes; fits the ${choice.budgetMinutes}-minute plan.`,
    );
    return true;
  });
}

export const VALUE_REASONS = {
  understood: "Helped me understand",
  laughed: "Made me laugh",
  connected: "Helped me connect",
  useful: "Useful to me",
  misleading: "Did not deliver its promise",
  repetitive: "Repeated without adding value",
  not_relevant: "Simply not for me",
  other: "Another reason",
} as const;
export type ValueReason = keyof typeof VALUE_REASONS;
export interface PersonalFeedback {
  reason: ValueReason | null;
  note: string;
  eligible: boolean;
  laterValue: number | null;
}
export interface ValueEvidence {
  readers: number;
  reasons: Partial<Record<ValueReason, number>>;
  laterPositive: number;
  laterMixed: number;
  laterNegative: number;
  simulated: number;
}
