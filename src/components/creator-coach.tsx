"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Leaf,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import type { CoachContext, CoachDraft } from "@/lib/creator-coach";
import { Button } from "./ui";

export function CreatorCoach({
  postId,
  presentationId,
  outcome,
  resultRevision,
  onApplied,
  sample,
}: {
  postId?: string;
  presentationId?: string;
  outcome?: string;
  resultRevision?: string;
  onApplied: () => Promise<unknown>;
  sample?: { title: string; facts: readonly string[] };
}) {
  const [context, setContext] = useState<CoachContext | null>(null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(Boolean(presentationId));
  const [title, setTitle] = useState(""),
    [facts, setFacts] = useState<string[]>(["", "", ""]),
    [draft, setDraft] = useState<CoachDraft | null>(null);
  const query = postId
    ? `postId=${encodeURIComponent(postId)}`
    : `presentationId=${presentationId}`;
  useEffect(() => {
    let stopped = false;
    api<CoachContext>(`lens/coach?${query}`)
      .then((value) => {
        if (stopped) return;
        setContext(value);
        setDraft(value.draft);
        if (value.draft) {
          setTitle(value.draft.title);
          setFacts(value.draft.facts);
        }
      })
      .catch((e) => {
        if (!stopped)
          setError(e instanceof Error ? e.message : "Coach unavailable.");
      });
    return () => {
      stopped = true;
    };
  }, [query, resultRevision]);
  const applied = Boolean(
      draft?.appliedRevision && draft.appliedRevision === resultRevision,
    ),
    passed = applied && outcome === "allow";
  if (!presentationId && !draft && ["allow", "pending"].includes(outcome ?? ""))
    return null;
  async function generate() {
    if (!context) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ draft: CoachDraft }>("lens/coach", "POST", {
        ...(postId ? { postId } : { presentationId }),
        baseRevision: context.source.revision,
        title: title.trim(),
        facts: facts.map((f) => f.trim()).filter(Boolean),
      });
      setDraft(result.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not prepare a draft.");
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await api(`lens/coach/${draft.id}/apply`, "POST", {});
      await onApplied();
      const current = await api<CoachContext>(`lens/coach?${query}`);
      setContext(current);
      setDraft(current.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not apply the draft.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-5 overflow-hidden rounded-[22px] border border-value/20 bg-value-soft/25">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-5 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-value-soft text-value">
          {passed ? (
            <Check className="h-5 w-5" />
          ) : (
            <Leaf className="h-5 w-5" />
          )}
        </span>
        <span className="flex-1">
          <span className="block text-[10px] font-medium tracking-wider text-value uppercase">
            Creator Coach
          </span>
          <span className="mt-1 block font-display text-lg font-semibold tracking-tight text-ink">
            {passed ? "Payoff added. Review passed." : "Make the payoff real."}
          </span>
        </span>
        <Plus
          className={`h-4 w-4 shrink-0 text-value transition-transform ${open ? "rotate-45" : ""}`}
        />
      </button>
      {open && (
        <div className="border-t border-value/15 px-5 pt-4 pb-5">
          <p className="text-[12px] leading-relaxed text-body">
            Bring the explanation, steps, joke, or experience you actually want
            to share. Your new draft keeps the facts you supply, in your own
            words.
          </p>
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-ochre-soft p-3 text-[12px] text-ochre"
            >
              {error}
            </p>
          )}
          {!context && !error && (
            <p className="mt-4 flex items-center gap-2 text-[12px] text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Opening your private workspace…
            </p>
          )}
          {context && !passed && outcome !== "pending" && (
            <>
              {sample && (
                <button
                  onClick={() => {
                    setTitle(sample.title);
                    setFacts([...sample.facts]);
                    setDraft(null);
                  }}
                  className="mt-4 flex items-center gap-2 text-[12px] font-medium text-value"
                >
                  <Sparkles className="h-4 w-4" />
                  Use the supplied demonstration facts
                </button>
              )}
              <label className="mt-5 block text-[12px] font-medium text-ink">
                What are you actually sharing?
                <input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDraft(null);
                  }}
                  maxLength={120}
                  placeholder="A clear title that matches the content"
                  className="mt-2 h-11 w-full rounded-xl border border-line-2 bg-card px-3 text-[14px] font-normal outline-none focus:border-value"
                />
              </label>
              <fieldset className="mt-5 space-y-3">
                <legend className="mb-2 text-[12px] font-medium text-ink">
                  Add the real details
                </legend>
                {facts.map((fact, index) => (
                  <label key={index} className="block text-[11px] text-muted">
                    {index === 0
                      ? "What can someone learn, do, or enjoy?"
                      : index === 1
                        ? "A concrete step, example, or detail"
                        : index === 2
                          ? "Another detail, limitation, or source"
                          : "One more fact"}
                    <textarea
                      aria-label={`Fact ${index + 1}`}
                      value={fact}
                      onChange={(e) => {
                        setFacts(
                          facts.map((f, i) =>
                            i === index ? e.target.value : f,
                          ),
                        );
                        setDraft(null);
                      }}
                      rows={2}
                      maxLength={2400}
                      className="mt-1.5 w-full resize-y rounded-xl border border-line-2 bg-card p-3 text-[13px] leading-relaxed text-ink outline-none focus:border-value"
                    />
                  </label>
                ))}
              </fieldset>
              {facts.length < 6 && (
                <button
                  onClick={() => setFacts([...facts, ""])}
                  className="mt-3 flex items-center gap-1 text-[11px] text-value"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add another detail
                </button>
              )}
              <p className="mt-3 text-[10px] leading-relaxed text-muted">
                Only include claims you can stand behind. If the method is
                missing, the Coach cannot invent it for you.
              </p>
              <Button
                className="mt-4"
                size="sm"
                disabled={
                  busy ||
                  title.trim().length < 3 ||
                  !facts.some((f) => f.trim().length >= 5) ||
                  facts.some((f) => f.trim() && f.trim().length < 5)
                }
                onClick={() => void generate()}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Prepare a factual draft
              </Button>
            </>
          )}
          {outcome === "pending" && (
            <p className="mt-4 flex items-center gap-2 text-[12px] text-value">
              <Loader2 className="h-4 w-4 animate-spin" />
              The revised content is going through the real quality check.
            </p>
          )}
          {draft && (
            <div className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-line bg-card/70 p-4">
                  <p className="mb-2 text-[10px] font-semibold tracking-wide text-muted uppercase">
                    Before
                  </p>
                  <p className="text-[12px] font-semibold text-ink">
                    {draft.originalTitle}
                  </p>
                  <p className="mt-2 max-h-40 overflow-auto whitespace-pre-line text-[12px] leading-relaxed break-words text-body">
                    {draft.originalBody}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-value/20 bg-card p-4">
                  <p className="mb-2 text-[10px] font-semibold tracking-wide text-value uppercase">
                    {passed ? "After · real check passed" : "Proposed draft"}
                  </p>
                  <p className="text-[12px] font-semibold text-ink">
                    {draft.title}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-[12px] leading-relaxed break-words text-body">
                    {draft.body}
                  </p>
                </div>
              </div>
              <p className="flex items-start gap-2 text-[10px] leading-relaxed text-muted">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-value" />
                Every supplied fact is retained verbatim.{" "}
                {draft.model
                  ? "AI suggested the order and coaching notes."
                  : "Facts are kept in their original order."}{" "}
                Approval comes from a separate quality check.
              </p>
              {draft.notice && (
                <p className="rounded-xl bg-ochre-soft/60 p-3 text-[11px] text-body">
                  AI guidance couldn’t finish. Your factual draft is still
                  available in the order you supplied.
                </p>
              )}
              {draft.guidance.length > 0 && (
                <details>
                  <summary className="text-[11px] font-medium text-value">
                    Coaching notes
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-body">
                    {draft.guidance.map((note, i) => (
                      <li key={i}>{note}</li>
                    ))}
                  </ul>
                </details>
              )}
              {!draft.appliedAt && outcome !== "pending" && (
                <Button size="sm" onClick={() => void apply()} disabled={busy}>
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  Use draft &amp; run a real check
                </Button>
              )}
              {draft.appliedAt && !passed && outcome !== "pending" && (
                <p className="flex items-center gap-2 text-[11px] text-body">
                  <RotateCcw className="h-3.5 w-3.5" />A draft was applied.
                  Check the current decision before preparing another revision.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
