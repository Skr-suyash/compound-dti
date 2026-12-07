"use client";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import type { Post } from "@/lib/types";
import type { LensReport, TranscriptSegment } from "@/lib/lens-types";
import { SIGNAL_NAMES } from "@/lib/lens-types";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "./ui";
import { CreatorCoach } from "./creator-coach";
import { LocalClipPlayer, YouTubePlayer } from "./media";
import { LensVerification } from "./lens-verification";

export function QualityBadge({ post }: { post: Post }) {
  if (post.isSeed) return null;
  const q = post.quality;
  return (
    <span
      title={q?.reason}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium",
        q?.outcome === "allow"
          ? "bg-value-soft text-value"
          : "bg-ochre-soft text-ochre",
      )}
    >
      <ShieldCheck className="h-3 w-3" />
      {q?.humanReviewed
        ? "Human review"
        : q?.outcome === "allow"
          ? "Lens reviewed"
          : q?.outcome === "flag"
            ? "Attention tactic flagged"
            : q?.outcome === "review"
              ? "Needs context"
              : "Quality check pending"}
    </span>
  );
}
interface Detail {
  quality: Post["quality"];
  job: {
    id: string;
    status: string;
    stage: string;
    error: string | null;
    report: LensReport | null;
    transcript: TranscriptSegment[];
  } | null;
  appeals: {
    id: string;
    explanation: string;
    status: string;
    decision_reason: string | null;
  }[];
}
export function QualityReview({ post }: { post: Post }) {
  const user = useStore((s) => s.user);
  const [detail, setDetail] = useState<Detail | null>(null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [explanation, setExplanation] = useState(""),
    [moderatorReason, setModeratorReason] = useState(""),
    [watchedShort, setWatchedShort] = useState(false);
  const [editing, setEditing] = useState(false),
    [title, setTitle] = useState(post.title),
    [body, setBody] = useState(post.body);
  const q = post.quality,
    own = user?.handle === post.authorHandle,
    admin = user?.role === "admin";
  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const d = await api<Detail>(`posts/${post.id}/quality`);
        if (!stopped) {
          setDetail(d);
          if (d.quality?.outcome !== q?.outcome)
            void useStore.getState().refresh();
        }
      } catch (e) {
        if (!stopped)
          setError(e instanceof Error ? e.message : "Review unavailable.");
      }
    }
    void load();
    const timer =
      q?.outcome === "pending" ? setInterval(() => void load(), 2500) : null;
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
    };
  }, [post.id, q?.outcome, q?.jobId, q?.revision]);
  async function change(path: string, method: string, input: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(path, method, input);
      await useStore.getState().refresh();
      setDetail(await api<Detail>(`posts/${post.id}/quality`));
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  if (!own && !admin) return null;
  const report = detail?.job?.report,
    decision = report?.quality;
  const short = post.media?.kind === "clip" || (post.media?.kind === "youtube" && post.media.short) ? post.media : null;
  return (
    <section className="rounded-[24px] border border-value/20 bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] tracking-widest text-value uppercase">
            Quality before distribution
          </p>
          <h2 className="mt-2 font-display text-[23px] font-semibold text-ink">
            {q?.outcome === "allow"
              ? "Ready for a first audience"
              : q?.outcome === "flag"
                ? "A promise needs attention"
                : q?.outcome === "review"
                  ? "Let a person review the context"
                  : "Inspecting the content"}
          </h2>
        </div>
        <QualityBadge post={post} />
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-body">{q?.reason}</p>
      {q?.outcome === "pending" && detail?.job?.status !== "failed" && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-paper-2 p-3 text-[12px] text-body">
          <Loader2 className="h-4 w-4 animate-spin" />
          {detail?.job?.stage ?? "Queued for quality review"}. You can leave
          this screen; the job continues.
        </p>
      )}
      {detail?.job?.error && (
        <p className="mt-3 rounded-xl bg-ochre-soft p-3 text-[12px] text-ochre">
          {detail.job.error}
        </p>
      )}
      {decision && (
        <div className="mt-4 rounded-xl bg-paper-2 p-4">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-ink">
            {decision.outcome === "allow" ? (
              <CheckCircle2 className="h-4 w-4 text-value" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-ochre" />
            )}
            Model recommendation:{" "}
            {decision.outcome === "review" ? "human review" : decision.outcome}
          </p>
          {decision.reasons.map((r) => (
            <p key={r} className="mt-2 text-[12px] leading-relaxed text-body">
              {r}
            </p>
          ))}
          {decision.limitations.map((r) => (
            <p key={r} className="mt-2 text-[11px] text-muted">
              {r}
            </p>
          ))}
          {report?.scopeNote && (
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              {report.coverage}. {report.scopeNote}
            </p>
          )}
        </div>
      )}
      <LensVerification verification={report?.semantic.verification} />
      {report && (
        <details className="mt-5">
          <summary className="cursor-pointer text-[12px] font-medium text-value">
            Inspect source evidence and model provenance
          </summary>
          <p className="mt-3 text-[11px] text-muted">
            {report.semantic.model} · {report.semantic.engine} ·{" "}
            {report.coverage}. Two passes use the same base model; this is not
            independent validation.
          </p>
          <div className="mt-3 space-y-3">
            {report.semantic.evidence.map((e, i) => (
              <blockquote key={i} className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-medium text-ember">
                  {SIGNAL_NAMES[e.signal]}
                </p>
                <p className="mt-2 text-[13px] text-ink">“{e.quote}”</p>
                <p className="mt-2 text-[11px] text-muted">{e.explanation}</p>
              </blockquote>
            ))}
          </div>
          {report.semantic.review && (
            <p className="mt-3 text-[12px] text-body">
              Context pass: {report.semantic.review.explanation}
            </p>
          )}
          <div className="mt-3 max-h-56 overflow-auto rounded-xl bg-paper-2 p-3">
            {detail?.job?.transcript.map((s) => (
              <p
                key={s.id}
                className="mb-2 text-[12px] leading-relaxed text-body"
              >
                {s.start !== null
                  ? `${Math.floor(s.start / 60)}:${String(Math.floor(s.start % 60)).padStart(2, "0")} · `
                  : ""}
                {s.text}
              </p>
            ))}
          </div>
        </details>
      )}
      {own && post.status !== "removed" && (
        <CreatorCoach
          postId={post.id}
          outcome={q?.outcome}
          resultRevision={q?.revision}
          onApplied={() => useStore.getState().refresh()}
        />
      )}
      {own && q?.outcome !== "allow" && post.status !== "removed" && (
        <div className="mt-5 border-t border-line pt-5">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy || q?.outcome === "pending"}
              onClick={() => setEditing(!editing)}
            >
              Revise title or content
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || q?.outcome === "pending"}
              onClick={() =>
                void change(`posts/${post.id}/quality-check`, "POST", {})
              }
            >
              Run a fresh inspection
            </Button>
          </div>
          {editing && (
            <div className="mt-4 space-y-3">
              <input
                aria-label="Revised title"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-line-2 bg-card p-3 text-[13px] text-ink"
              />
              <textarea
                aria-label="Revised content"
                rows={7}
                maxLength={30000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full rounded-xl border border-line-2 bg-card p-3 text-[13px] text-ink"
              />
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  void change(`posts/${post.id}`, "PATCH", { title, body })
                }
              >
                Save revision and recheck
              </Button>
            </div>
          )}
          {q?.outcome !== "pending" && (
            <details className="mt-4">
              <summary className="cursor-pointer text-[12px] text-body">
                Missing context or an incorrect flag?
              </summary>
              <p className="mt-3 text-[11px] text-muted">
                Explain the actual payoff, humor, or context. A moderator can
                review the original evidence. No model flag alone reduces your
                posting allowance.
              </p>
              <textarea
                maxLength={2000}
                rows={3}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="What should a human reviewer know?"
                className="mt-3 w-full rounded-xl border border-line-2 bg-card p-3 text-[12px] text-ink"
              />
              <Button
                size="sm"
                disabled={
                  busy ||
                  explanation.trim().length < 10 ||
                  detail?.appeals.some((a) => a.status === "pending")
                }
                onClick={() =>
                  void change(`posts/${post.id}/appeal`, "POST", {
                    explanation,
                  })
                }
              >
                Request human review
              </Button>
            </details>
          )}
        </div>
      )}
      {!!detail?.appeals.length && (
        <div className="mt-4 space-y-2">
          {detail.appeals.map((a) => (
            <p
              key={a.id}
              className="rounded-xl bg-paper-2 p-3 text-[12px] text-body"
            >
              Review request · {a.status}: {a.explanation}
              {a.decision_reason && ` — ${a.decision_reason}`}
            </p>
          ))}
        </div>
      )}
      {admin && (
        <div className="mt-5 border-t border-line pt-5">
          <p className="text-[12px] font-semibold text-ink">
            Moderator decision
          </p>
          {short && (
            <div className="mt-3 space-y-3">
              {short.kind === "clip" ? (
                <LocalClipPlayer src={short.src} title={post.title} className="max-h-96 rounded-xl" />
              ) : <YouTubePlayer media={short} />}
              <label className="flex items-start gap-2 text-[12px] text-body">
                <input
                  type="checkbox"
                  checked={watchedShort}
                  onChange={(event) => setWatchedShort(event.target.checked)}
                  className="mt-0.5 accent-value"
                />
                I reviewed the full video and audio against Compound’s quality policy.
              </label>
            </div>
          )}
          <textarea
            aria-label="Moderator decision reason"
            maxLength={2000}
            value={moderatorReason}
            onChange={(e) => setModeratorReason(e.target.value)}
            placeholder="Explain what the evidence supports and why (10+ characters)."
            className="mt-3 w-full rounded-xl border border-line-2 bg-card p-3 text-[12px] text-ink"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {(["allow", "review", "flag"] as const).map((outcome) => (
              <Button
                key={outcome}
                size="sm"
                variant={outcome === "allow" ? "accent" : "outline"}
                disabled={busy || moderatorReason.trim().length < 10 || (outcome === "allow" && !!short && !watchedShort)}
                onClick={() =>
                  void change(`admin/quality/${post.id}`, "PATCH", {
                    outcome,
                    reason: moderatorReason,
                    ...(short ? { watchedShort } : {}),
                  })
                }
              >
                {outcome === "allow"
                  ? "Allow distribution"
                  : outcome === "review"
                    ? "Keep in review"
                    : "Uphold flag"}
              </Button>
            ))}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 text-[12px] text-ember">
          {error}
        </p>
      )}
    </section>
  );
}
