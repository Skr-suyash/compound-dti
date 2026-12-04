"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleDot,
  Download,
  Flag,
  Leaf,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Smile,
} from "lucide-react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { INTENTIONS, type Intention } from "@/lib/intentions";
import { flushSessionClock } from "@/lib/session-clock";
import {
  PRESENTATION_EXAMPLES,
  PRESENTATION_STEPS,
  type PresentationRun,
} from "@/lib/presentation";
import type { LensJob, LensStatus } from "@/lib/lens-types";
import { SIGNAL_NAMES } from "@/lib/lens-types";
import { CreatorCoach } from "@/components/creator-coach";
import { FinishSessionButton } from "@/components/intentional-session";
import { Button } from "@/components/ui";

function Inspection({
  job,
  onRetry,
}: {
  job: LensJob | null;
  onRetry: () => void;
}) {
  if (!job) return null;
  if (["running", "queued"].includes(job.status))
    return (
      <div
        role="status"
        className="mt-5 flex items-center gap-3 rounded-2xl bg-paper p-4 text-[13px] text-body"
      >
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-value" />
        {job.stage}. This is the actual job status.
      </div>
    );
  if (job.status === "failed")
    return (
      <div className="mt-5 rounded-2xl border border-ochre/30 bg-ochre-soft/50 p-4">
        <p className="text-[12px] leading-relaxed text-body">{job.error}</p>
        <Button onClick={onRetry} size="sm" variant="outline" className="mt-3">
          <RefreshCw className="h-3.5 w-3.5" />
          Retry the check
        </Button>
        <p className="mt-2 text-[10px] text-muted">
          No result is substituted when a check fails.
        </p>
      </div>
    );
  const report = job.report,
    q = report?.quality;
  if (!report || !q) return null;
  return (
    <section
      className={cn(
        "mt-5 rounded-2xl border p-5",
        q.outcome === "flag"
          ? "border-ember/25 bg-ember-soft/35"
          : q.outcome === "allow"
            ? "border-value/20 bg-value-soft/30"
            : "border-ochre/30 bg-ochre-soft/30",
      )}
    >
      <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        {q.outcome === "flag" ? (
          <Flag className="h-4 w-4 text-ember" />
        ) : (
          <ShieldCheck className="h-4 w-4 text-value" />
        )}
        {q.outcome === "flag"
          ? "Attention tactic flagged"
          : q.outcome === "allow"
            ? "The supplied content passed review"
            : "More context needs a person"}
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-body">
        {q.reasons.join(" ")}
      </p>
      <p className="mt-3 text-[10px] text-muted">
        {report.cached
          ? "Earlier real model result reused"
          : "Live model result"}{" "}
        · {report.semantic.model} ·{" "}
        {(report.semantic.durationMs / 1000).toFixed(1)}s model work
        {report.cached && report.cacheSourceAt
          ? ` · originally ${new Date(report.cacheSourceAt).toLocaleDateString()}`
          : ""}
      </p>
      {report.semantic.evidence.length > 0 && (
        <div className="mt-4 space-y-3">
          {report.semantic.evidence.map((e, i) => (
            <blockquote key={i} className="rounded-xl bg-card p-3">
              <p className="text-[10px] font-medium text-ember">
                {SIGNAL_NAMES[e.signal]}
              </p>
              <p className="mt-2 whitespace-pre-line text-[12px] leading-relaxed break-words text-ink">
                “{e.quote}”
              </p>
              <p className="mt-2 text-[11px] text-body">{e.explanation}</p>
            </blockquote>
          ))}
        </div>
      )}
      <details className="mt-4 text-[11px] text-value">
        <summary>Inspect the context decision</summary>
        <p className="mt-2 leading-relaxed text-body">
          {report.semantic.review?.explanation ??
            "No strong candidate required an additional contextual pass."}
        </p>
        <p className="mt-2 text-[10px] text-muted">
          {report.semantic.engine} · {report.coverage}. A model decision is a
          prototype assessment.
        </p>
      </details>
    </section>
  );
}

export default function DemoPage() {
  const [run, setRun] = useState<PresentationRun | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [health, setHealth] = useState<LensStatus | null>(null),
    [intention, setIntention] = useState<Intention>("relax");
  const session = useStore((s) => s.session);
  useEffect(() => {
    let stopped = false;
    api<{ run: PresentationRun | null }>("lens/presentations")
      .then((d) => {
        if (!stopped) setRun(d.run);
      })
      .catch((e) => {
        if (!stopped) setError(e.message);
      })
      .finally(() => {
        if (!stopped) setLoading(false);
      });
    api<LensStatus>("lens/status")
      .then((d) => {
        if (!stopped) setHealth(d);
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, []);
  const running = Boolean(
    [run?.fun, run?.original, run?.revised].some(
      (j) => j && ["running", "queued"].includes(j.status),
    ),
  );
  useEffect(() => {
    if (!run?.id || !running) return;
    let stopped = false;
    const id = run.id;
    const timer = setInterval(() => {
      api<{ run: PresentationRun }>(`lens/presentations/${id}`)
        .then((d) => {
          if (!stopped) setRun(d.run);
        })
        .catch((e) => {
          if (!stopped) setError(e.message);
        });
    }, 1600);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [run?.id, running]);
  async function refresh() {
    if (run) {
      const data = await api<{ run: PresentationRun }>(
        `lens/presentations/${run.id}`,
      );
      setRun(data.run);
    }
  }
  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "This step could not finish.");
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    await act(async () => {
      const d = await api<{ run: PresentationRun }>(
        "lens/presentations",
        "POST",
        {},
      );
      setRun(d.run);
    });
  }
  async function step(value: number) {
    if (!run) return;
    await act(async () => {
      const d = await api<{ run: PresentationRun }>(
        `lens/presentations/${run.id}`,
        "PATCH",
        { step: value },
      );
      setRun(d.run);
    });
  }
  async function inspect(example: "fun" | "bait") {
    if (!run) return;
    await act(async () => {
      const d = await api<{ run: PresentationRun }>(
        `lens/presentations/${run.id}/inspect`,
        "POST",
        { example },
      );
      setRun(d.run);
    });
  }
  async function chooseSession() {
    await act(async () => {
      await flushSessionClock();
      if (session?.status === "ended")
        await useStore.getState().sessionAction("resume");
      await useStore
        .getState()
        .setSessionPlan({ intention, budgetMinutes: 3, focusTopic: null });
      if (useStore.getState().syncError)
        throw Error(useStore.getState().syncError!);
      if (run) {
        const d = await api<{ run: PresentationRun }>(
          `lens/presentations/${run.id}`,
          "PATCH",
          { step: 2 },
        );
        setRun(d.run);
      }
    });
  }
  async function retryRevised() {
    if (!run?.revised) return;
    await act(async () => {
      await api(`lens/jobs/${run.revised!.id}/retry`, "POST", {});
      await refresh();
    });
  }
  const current = run?.step ?? 1;
  return (
    <div className="mx-auto max-w-[1060px] px-4 py-7 sm:px-8 sm:py-10">
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-medium text-value">
            <CircleDot className="h-4 w-4" />A guided prototype walkthrough
          </p>
          <h1 className="font-display text-[32px] leading-tight font-semibold tracking-[-.045em] text-ink sm:text-[40px]">
            A little value. A real ending<span className="text-value">.</span>
          </h1>
          <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-body">
            See a creator add the missing payoff, then leave with your time in
            your own hands.
          </p>
        </div>
        {run && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void start()}
            disabled={busy}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            New walkthrough
          </Button>
        )}
      </header>
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-[11px] text-body">
        <ShieldCheck className="h-4 w-4 text-value" />
        <span>
          Private presentation examples · never added to the public feed
        </span>
        <span className="ml-auto text-[10px] text-muted">
          {!health
            ? "Checking services…"
            : health.analysisReady
              ? "Hosted reviewer available"
              : "Live reviewer unavailable; earlier real results may be reused"}
        </span>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-ochre-soft p-4 text-[12px] text-body"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p className="py-12 text-center text-[13px] text-muted">
          Opening your workspace…
        </p>
      ) : !run ? (
        <section className="session-orbit rounded-[28px] p-7 text-white sm:p-10">
          <Leaf className="mb-8 h-8 w-8 text-[#d8edb4]" />
          <h2 className="font-display text-3xl font-medium tracking-tight">
            Walk through the difference.
          </h2>
          <p className="mt-3 max-w-md text-[13px] leading-relaxed text-white/75">
            Five short chapters: your intention, a little humor, a withheld
            payoff, a better draft, and a deliberate exit. Every AI result comes
            from an actual analysis.
          </p>
          <Button
            className="mt-6 bg-[#d8edb4] text-[#20372d] hover:bg-white"
            onClick={() => void start()}
            disabled={busy}
          >
            <Play className="h-4 w-4" />
            Open the walkthrough
          </Button>
          <p className="mt-4 text-[10px] text-white/60">
            You can pause or leave at any chapter. Starting again preserves your
            earlier workspace.
          </p>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
          <nav
            aria-label="Walkthrough chapters"
            className="no-scrollbar flex gap-2 overflow-auto pb-1 lg:flex-col"
          >
            {PRESENTATION_STEPS.map((item, i) => (
              <button
                key={item.title}
                onClick={() => void step(i + 1)}
                disabled={busy}
                aria-current={current === i + 1 ? "step" : undefined}
                className={cn(
                  "flex shrink-0 items-start gap-2.5 rounded-2xl p-3 text-left lg:w-full",
                  current === i + 1 ? "bg-value-soft/70" : "hover:bg-paper-2",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px]",
                    current === i + 1
                      ? "bg-ink text-paper"
                      : "border border-line-2 text-muted",
                  )}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block whitespace-nowrap text-[12px] font-medium text-ink">
                    {item.title}
                  </span>
                  <span className="mt-1 hidden text-[10px] leading-relaxed text-muted lg:block">
                    {item.description}
                  </span>
                </span>
              </button>
            ))}
          </nav>
          <div className="min-w-0 rounded-[26px] border border-line bg-card p-5 sm:p-7">
            <p className="mb-2 text-[10px] font-medium tracking-wider text-value uppercase">
              Chapter {current} of 5 · choose your own pace
            </p>
            {current === 1 && (
              <>
                <h2 className="font-display text-[28px] font-semibold tracking-tight text-ink">
                  What brings you here?
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-body">
                  Choose a purpose and three minutes. This uses your account’s
                  actual session and today’s fixed selection.
                </p>
                <div className="mt-5 grid gap-2 sm:grid-cols-3">
                  {(Object.keys(INTENTIONS) as Intention[]).map((id) => (
                    <button
                      key={id}
                      onClick={() => setIntention(id)}
                      aria-pressed={intention === id}
                      className={cn(
                        "rounded-2xl border p-4 text-left",
                        intention === id
                          ? "border-value bg-value-soft/50"
                          : "border-line",
                      )}
                    >
                      <p className="text-[13px] font-semibold text-ink">
                        {INTENTIONS[id].short}
                      </p>
                      <p className="mt-2 text-[11px] leading-relaxed text-body">
                        {INTENTIONS[id].description}
                      </p>
                    </button>
                  ))}
                </div>
                <Button
                  className="mt-6"
                  onClick={() => void chooseSession()}
                  disabled={busy}
                >
                  {session?.status === "ended"
                    ? "Resume the same selection · 3 minutes"
                    : "Use a 3-minute session"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </>
            )}
            {current === 2 && (
              <>
                <Smile className="mb-4 h-7 w-7 text-value" />
                <h2 className="font-display text-[28px] font-semibold tracking-tight text-ink">
                  Fun belongs here.
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-body">
                  A silly joke can deliver its promise. Quality is about what
                  the audience receives, not whether a post feels academic.
                </p>
                <Example
                  title={PRESENTATION_EXAMPLES.fun.title}
                  body={PRESENTATION_EXAMPLES.fun.transcript}
                />
                {!run.fun && (
                  <Button
                    className="mt-5"
                    size="sm"
                    onClick={() => void inspect("fun")}
                    disabled={busy}
                  >
                    Inspect this example
                  </Button>
                )}
                <Inspection job={run.fun} onRetry={() => void inspect("fun")} />
              </>
            )}
            {current === 3 && (
              <>
                <Flag className="mb-4 h-7 w-7 text-ember" />
                <h2 className="font-display text-[28px] font-semibold tracking-tight text-ink">
                  A promise without a payoff.
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-body">
                  This original demonstration script asks for engagement while
                  withholding the promised steps. Inspect what the model
                  actually finds.
                </p>
                <Example
                  title={PRESENTATION_EXAMPLES.bait.title}
                  body={PRESENTATION_EXAMPLES.bait.transcript}
                />
                {!run.original && (
                  <Button
                    className="mt-5"
                    size="sm"
                    onClick={() => void inspect("bait")}
                    disabled={busy}
                  >
                    Run the real quality check
                  </Button>
                )}
                <Inspection
                  job={run.original}
                  onRetry={() => void inspect("bait")}
                />
              </>
            )}
            {current === 4 && (
              <>
                <Leaf className="mb-4 h-7 w-7 text-value" />
                <h2 className="font-display text-[28px] font-semibold tracking-tight text-ink">
                  Give the creator a way forward.
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-body">
                  Add the actual steps. Keep the useful details. Then submit the
                  revised content to the same quality gate.
                </p>
                {run.original?.status === "complete" &&
                ["flag", "review"].includes(
                  run.original.report?.quality?.outcome ?? "",
                ) ? (
                  <CreatorCoach
                    presentationId={run.id}
                    resultRevision={run.revised?.id}
                    outcome={
                      run.revised
                        ? run.revised.status === "complete"
                          ? run.revised.report?.quality?.outcome
                          : run.revised.status === "failed"
                            ? "review"
                            : "pending"
                        : run.original.report?.quality?.outcome
                    }
                    onApplied={refresh}
                    sample={PRESENTATION_EXAMPLES.improved}
                  />
                ) : (
                  <Button
                    className="mt-5"
                    variant="outline"
                    onClick={() => void step(3)}
                  >
                    Inspect the original first
                  </Button>
                )}
                <Inspection
                  job={run.revised}
                  onRetry={() => void retryRevised()}
                />
                {run.revised?.report?.quality?.outcome === "allow" && (
                  <p className="mt-4 flex items-center gap-2 text-[12px] font-medium text-value">
                    <Check className="h-4 w-4" />
                    The new draft passed an actual check. It stays in this
                    private presentation workspace.
                  </p>
                )}
              </>
            )}
            {current === 5 && (
              <>
                <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-value-soft text-value">
                  <Leaf className="h-7 w-7" />
                </span>
                <h2 className="font-display text-[28px] font-semibold tracking-tight text-ink">
                  You can leave with enough.
                </h2>
                <p className="mt-3 text-[13px] leading-relaxed text-body">
                  You chose the purpose. A creator added value. Your session can
                  end here—even with unfinished posts. The receipt records your
                  actual session, not a fabricated completion score.
                </p>
                <FinishSessionButton className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-[13px] font-medium text-paper" />
                <div className="mt-7 border-t border-line pt-5">
                  <p className="text-[12px] font-semibold text-ink">
                    Take the prototype to real people
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-body">
                    A short observation sheet and a fresh-content evaluation
                    template are ready. No participant feedback has been
                    invented.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <a
                      href="/demo/research-kit.md"
                      download
                      className="flex items-center gap-1.5 text-[11px] font-medium text-value"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Research guide
                    </a>
                    <a
                      href="/demo/feedback-template.csv"
                      download
                      className="flex items-center gap-1.5 text-[11px] font-medium text-value"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Observation sheet
                    </a>
                    <a
                      href="/demo/evaluation-template.json"
                      download
                      className="flex items-center gap-1.5 text-[11px] font-medium text-value"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Content template
                    </a>
                  </div>
                </div>
              </>
            )}
            <footer className="mt-7 flex items-center justify-between gap-4 border-t border-line pt-4">
              <button
                onClick={() => void step(Math.max(1, current - 1))}
                disabled={busy || current === 1}
                className="flex items-center gap-1 text-[11px] text-muted disabled:opacity-30"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              {current < 5 ? (
                <button
                  onClick={() => void step(current + 1)}
                  disabled={busy}
                  className="flex items-center gap-1 text-[12px] font-medium text-value"
                >
                  Next chapter
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Link
                  href="/session"
                  className="text-[12px] font-medium text-value"
                >
                  Your session receipt
                </Link>
              )}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

function Example({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-5 rounded-2xl border border-line bg-paper p-4">
      <p className="text-[10px] text-muted">
        Original illustrative script · actual model inspection
      </p>
      <p className="mt-2 text-[14px] font-semibold text-ink">{title}</p>
      <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.8] text-body">
        {body}
      </p>
    </div>
  );
}
