"use client";
import { useState } from "react";
import { Check, MessageCircle, ShieldCheck } from "lucide-react";
import { VALUE_REASONS, type ValueReason } from "@/lib/intentions";
import type { Post, RatingValue } from "@/lib/types";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

export function ValueReflection({
  post,
  onRated,
}: {
  post: Post;
  onRated?: () => void;
}) {
  const stored = useStore((s) => s.myRatings[post.id]);
  const feedback = useStore((s) => s.myFeedback[post.id]);
  const [value, setValue] = useState<RatingValue | null>(stored ?? null);
  const [reason, setReason] = useState<ValueReason | null>(
    feedback?.reason ?? null,
  );
  const [note, setNote] = useState(feedback?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const positive = value !== null && value >= 1;
  const reasons = (Object.keys(VALUE_REASONS) as ValueReason[]).filter(
    (k) =>
      k === "other" ||
      positive === ["understood", "laughed", "connected", "useful"].includes(k),
  );
  async function submit() {
    if (value === null) return;
    setBusy(true);
    await useStore.getState().ratePost(post.id, value, { reason, note });
    setBusy(false);
    if (!useStore.getState().syncError) {
      setSaved(true);
      onRated?.();
    }
  }
  return (
    <div>
      <p className="text-[13px] leading-relaxed text-body">
        A useful explanation, a laugh, or a connection can all make this
        worthwhile. Your note stays private.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            [-1, "Not worthwhile"],
            [0, "Mixed"],
            [1, "Worthwhile"],
            [2, "Made a difference"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            aria-pressed={value === v}
            onClick={() => {
              setValue(v);
              setReason(null);
              setSaved(false);
            }}
            className={cn(
              "rounded-xl border px-3 py-3 text-[12px] font-medium",
              value === v
                ? "border-value bg-value-soft text-value"
                : "border-line text-ink hover:bg-paper-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {value !== null && (
        <>
          <label className="mt-4 block text-[12px] text-body">
            What was behind that? <span className="text-muted">Optional</span>
            <select
              value={reason ?? ""}
              onChange={(e) => {
                setReason((e.target.value as ValueReason) || null);
                setSaved(false);
              }}
              className="mt-2 w-full rounded-xl border border-line-2 bg-card p-3 text-ink"
            >
              <option value="">Choose a reason</option>
              {reasons.map((k) => (
                <option key={k} value={k}>
                  {VALUE_REASONS[k]}
                </option>
              ))}
            </select>
          </label>
          <textarea
            maxLength={600}
            rows={2}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setSaved(false);
            }}
            placeholder="Optional private reflection"
            className="mt-2 w-full rounded-xl border border-line-2 bg-card p-3 text-[12px] text-ink"
          />
        </>
      )}
      {reason === "not_relevant" && (
        <p className="mt-2 text-[11px] text-muted">
          Personal taste stays personal. This choice will not reduce the post’s
          reach.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-[11px] text-muted">
          {saved ? (
            <span className="inline-flex items-center gap-1 text-value">
              <Check className="h-3 w-3" />
              {useStore.getState().myFeedback[post.id]?.eligible
                ? "Saved as one reader’s reach evidence."
                : "Personal reflection saved."}
            </span>
          ) : (
            "One reflection per reader. Editing never adds another vote."
          )}
        </p>
        <Button
          size="sm"
          disabled={value === null || busy || saved}
          onClick={() => void submit()}
        >
          {busy ? "Saving…" : saved ? "Saved" : "Save reflection"}
        </Button>
      </div>
      {feedback?.laterValue !== null && feedback?.laterValue !== undefined && (
        <p className="mt-3 text-[11px] text-muted">
          Your later reflection supplies your current reach evidence. The
          immediate reaction remains separate.
        </p>
      )}
    </div>
  );
}

export function ValueEvidenceCard({ post }: { post: Post }) {
  const e = post.valueEvidence;
  if (!e) return null;
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <ShieldCheck className="h-4 w-4 text-value" />
        What readers valued
      </h3>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {(["understood", "laughed", "connected", "useful"] as const).map(
          (k) => (
            <div key={k} className="rounded-xl bg-paper-2 p-3">
              <p className="font-display text-xl font-semibold text-ink">
                {e.reasons[k] ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-muted">{VALUE_REASONS[k]}</p>
            </div>
          ),
        )}
      </div>
      <p className="mt-4 text-[12px] text-body">
        {e.readers} eligible reader{e.readers === 1 ? "" : "s"} ·{" "}
        {e.reasons.misleading ?? 0} explicit missing-payoff report
        {e.reasons.misleading === 1 ? "" : "s"}.
      </p>
      <p className="mt-2 text-[11px] text-muted">
        Later reflections: {e.laterPositive} still worthwhile · {e.laterMixed}{" "}
        mixed · {e.laterNegative} did not last. An eligible reader’s later
        reflection replaces their immediate reach vote. Other reflections stay
        personal.
      </p>
      {(post.isSeed || e.simulated > 0) && (
        <p className="mt-3 rounded-lg bg-ochre-soft p-2 text-[10px] text-ochre">
          {post.isSeed
            ? "The reach totals include illustrative seed data. "
            : ""}
          {e.simulated > 0
            ? `${e.simulated} simulated reader reactions are included.`
            : ""}{" "}
          The reason counts above come from submitted reflections.
        </p>
      )}
      <details className="mt-4 border-t border-line pt-3">
        <summary className="cursor-pointer text-[11px] font-medium text-value">
          How distribution works
        </summary>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Eligible readers must open an assigned post. A neutral prior and the
          configured evidence thresholds determine reach. Time spent, repeat
          plays, saves, and comment counts do not earn distribution. Personal
          relevance alone causes no penalty. Lens is separate supporting
          evidence.
        </p>
      </details>
    </section>
  );
}

export function LaterReflections() {
  const queue = useStore((s) => s.laterQueue);
  const [busy, setBusy] = useState<string | null>(null);
  if (!queue.length) return null;
  return (
    <section className="rounded-[24px] border border-value/20 bg-value-soft/40 p-5">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
        <MessageCircle className="h-4 w-4 text-value" />
        Still worthwhile?
      </h2>
      <p className="mt-1 text-[12px] text-body">
        An optional second look at content you read and saved on an earlier day.
      </p>
      <div className="mt-4 space-y-4">
        {queue.slice(0, 2).map((item) => (
          <div key={item.postId}>
            <p className="text-[13px] font-medium text-ink">{item.title}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  [1, "Still worthwhile"],
                  [0, "Mixed"],
                  [-1, "Didn’t last"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  disabled={busy !== null}
                  onClick={async () => {
                    setBusy(item.postId);
                    await useStore.getState().reflectLater(item.postId, v);
                    setBusy(null);
                  }}
                  className="rounded-full border border-line-2 bg-card px-3 py-2 text-[11px] text-ink disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
