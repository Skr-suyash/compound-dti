"use client";

import {
  ArrowRight,
  AudioLines,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Download,
  FileText,
  FlaskConical,
  History,
  Layers3,
  Loader2,
  Play,
  Radio,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { LensVerification } from "@/components/lens-verification";
import { api } from "@/lib/api";
import { LENS_DEMOS } from "@/lib/lens-demos";
import {
  LENS_SIGNALS,
  SIGNAL_NAMES,
  type LensJob,
  type LensStatus,
  type TranscriptSegment,
} from "@/lib/lens-types";
import { useStore } from "@/lib/store";
import type { RatingValue } from "@/lib/types";
import { cn } from "@/lib/utils";

const RATING_LABELS = [
  { value: -1, label: "Wasted my time" },
  { value: 0, label: "Mixed" },
  { value: 1, label: "Worth it" },
  { value: 2, label: "Changed something" },
] as const;
type Recent = {
  id: string;
  title: string;
  source: string;
  status: string;
  stage: string;
  created_at: string;
};
type Review = {
  user_id: string;
  content_hash: string;
  label: number;
  note: string;
  reviewed: boolean;
  title: string;
  job_id: string;
  handle: string;
};
type TrainRun = {
  id: string;
  status: string;
  stage: string;
  error: string | null;
  result?: { version: number; curatedCount: number; reviewedCount: number };
};
const percent = (value: number) => Math.round(value * 100);
const clock = (seconds: number | null) =>
  seconds === null
    ? null
    : `${Math.floor(seconds / 60)
        .toString()
        .padStart(2, "0")}:${Math.floor(seconds % 60)
        .toString()
        .padStart(2, "0")}`;

function Gauge({ value, small = false }: { value: number; small?: boolean }) {
  const size = small ? 90 : 170,
    radius = small ? 33 : 65,
    stroke = small ? 7 : 10;
  const color =
    value >= 0.6
      ? "var(--ember)"
      : value < 0.35
        ? "var(--value)"
        : "var(--ochre)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * radius}
          initial={{ strokeDashoffset: 2 * Math.PI * radius }}
          animate={{ strokeDashoffset: 2 * Math.PI * radius * (1 - value) }}
          transition={{ duration: 0.8 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            "font-display font-semibold tracking-[-0.06em] text-ink",
            small ? "text-[27px]" : "text-[54px]",
          )}
        >
          {percent(value)}
        </span>
        <span
          className={cn(
            "font-mono uppercase text-muted",
            small ? "text-[8px]" : "text-[10px] tracking-widest",
          )}
        >
          signal estimate
        </span>
      </div>
    </div>
  );
}

function Segment({
  segment,
  job,
  selected,
}: {
  segment: TranscriptSegment;
  job: LensJob;
  selected: number | null;
}) {
  const quotes = (job.report?.semantic.evidence ?? []).filter(
    (e) => e.segmentId === segment.id,
  );
  const spans = quotes
    .map((e) => ({
      start: segment.text.toLowerCase().indexOf(e.quote.toLowerCase()),
      end:
        segment.text.toLowerCase().indexOf(e.quote.toLowerCase()) +
        e.quote.length,
      label: SIGNAL_NAMES[e.signal],
    }))
    .filter((s) => s.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    parts.push(segment.text.slice(cursor, span.start));
    parts.push(
      <mark
        key={span.start}
        title={span.label}
        className="rounded bg-ember-soft px-0.5 text-ember"
      >
        {segment.text.slice(span.start, span.end)}
      </mark>,
    );
    cursor = span.end;
  }
  parts.push(segment.text.slice(cursor));
  return (
    <div
      id={`lens-segment-${segment.id}`}
      className={cn(
        "grid scroll-mt-24 grid-cols-[42px_1fr] gap-3 rounded-xl p-3 transition-colors",
        selected === segment.id ? "bg-ochre-soft" : "hover:bg-paper-2/50",
      )}
    >
      <span className="pt-0.5 font-mono text-[10px] text-muted">
        {clock(segment.start) ?? `${String(segment.id + 1).padStart(2, "0")}`}
      </span>
      <p className="text-[14px] leading-[1.8] text-ink-2">{parts}</p>
    </div>
  );
}

export default function LensPage() {
  const params = useSearchParams();
  const postId = params.get("post");
  return <LensWorkspace key={postId ?? "draft"} postId={postId} />;
}

function LensWorkspace({ postId }: { postId: string | null }) {
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const sourcePost = posts.find((p) => p.id === postId);
  const [boundPostId, setBoundPostId] = useState(postId);
  const [mode, setMode] = useState<"text" | "youtube" | "video">(
    sourcePost?.media?.kind === "youtube" ? "youtube" : "text",
  );
  const [title, setTitle] = useState<string>(
    sourcePost?.title ?? LENS_DEMOS[0].title,
  );
  const [transcript, setTranscript] = useState<string>(
    sourcePost?.body ?? LENS_DEMOS[0].transcript,
  );
  const [url, setUrl] = useState(
    sourcePost?.media?.kind === "youtube"
      ? `https://www.youtube.com/watch?v=${sourcePost.media.id}`
      : "",
  );
  const [complete, setComplete] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [videoVersion, setVideoVersion] = useState("default");
  const [job, setJob] = useState<LensJob | null>(null);
  const [status, setStatus] = useState<LensStatus | null>(null);
  const [history, setHistory] = useState<Recent[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedbackValue, setFeedbackValue] = useState<RatingValue | null>(null);
  const [label, setLabel] = useState<string>("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [training, setTraining] = useState<TrainRun | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [studio, setStudio] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const report = job?.report;
  const running = job?.status === "queued" || job?.status === "running";

  const refreshStatus = () =>
    api<LensStatus>("lens/status")
      .then(setStatus)
      .catch(() => {});
  const refreshHistory = () =>
    api<{ items: Recent[] }>("lens/jobs")
      .then((r) => setHistory(r.items))
      .catch(() => {});
  useEffect(() => {
    void refreshStatus();
    void refreshHistory();
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (!job?.id || !running) return;
    let stopped = false;
    let inFlight = false;
    const poll = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const r = await api<{ job: LensJob }>(`lens/jobs/${job.id}`);
        if (!stopped) {
          setJob(r.job);
          if (r.job.status === "complete" || r.job.status === "failed")
            void refreshHistory();
        }
      } catch (e) {
        if (!stopped)
          setError(
            e instanceof Error ? e.message : "Could not refresh analysis.",
          );
      } finally {
        inFlight = false;
      }
    }, 1500);
    return () => {
      stopped = true;
      clearInterval(poll);
    };
  }, [job?.id, running]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!training?.id || ["complete", "failed"].includes(training.status))
      return;
    const timer = setInterval(() => {
      void api<TrainRun>(`lens/model/runs/${training.id}`)
        .then((r) => {
          setTraining(r);
          if (r.status === "complete") void refreshStatus();
        })
        .catch(() => {});
    }, 1800);
    return () => clearInterval(timer);
  }, [training?.id, training?.status]);
  useEffect(() => {
    if (studio && user?.role === "admin")
      void api<{ items: Review[] }>("lens/feedback")
        .then((r) => setReviews(r.items))
        .catch(() => {});
  }, [studio, user?.role, job?.community.myRating]);

  async function analyze() {
    setSubmitting(true);
    setElapsed(0);
    setError(null);
    setSelected(null);
    setFeedbackValue(null);
    setLabel("");
    setNote("");
    try {
      let response: { job: LensJob };
      if (mode === "video") {
        if (!file) throw new Error("Choose a video first.");
        if (file.size > 50 * 1024 * 1024)
          throw new Error("Choose a clip under 50 MB and three minutes.");
        const r = await fetch(
          `/api/v1/lens/video?title=${encodeURIComponent(title)}&version=${videoVersion}`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "X-Compound-Request": "1",
              "Content-Type": file.type || "video/mp4",
            },
            body: file,
            signal: AbortSignal.timeout(60000),
          },
        );
        const data = await r.json();
        if (!r.ok)
          throw new Error(data.error?.message ?? "Video upload failed.");
        response = data;
      } else {
        const videoId = url.match(
          /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([A-Za-z0-9_-]{11})/,
        )?.[1];
        if (mode === "youtube" && !videoId)
          throw new Error("Enter a YouTube URL with a valid video ID.");
        response = await api<{ job: LensJob }>("lens/jobs", "POST", {
          title,
          transcript: mode === "youtube" ? "" : transcript,
          source:
            mode === "youtube" ? "youtube" : boundPostId ? "post" : "text",
          ...(mode === "youtube" ? { sourceId: videoId } : {}),
          ...(boundPostId ? { postId: boundPostId } : {}),
          complete,
        });
      }
      setJob(response.job);
      void refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis could not start.");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveFeedback() {
    if (!job || feedbackValue === null) return;
    setSaving(true);
    setError(null);
    try {
      const r = await api<{ job: LensJob }>(
        `lens/jobs/${job.id}/feedback`,
        "PUT",
        {
          value: feedbackValue,
          label: label === "" ? null : Number(label),
          note,
        },
      );
      setJob(r.job);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Feedback could not be saved.");
    } finally {
      setSaving(false);
    }
  }
  async function train() {
    setError(null);
    try {
      const r = await api<{ id: string }>("lens/model/train", "POST", {});
      setTraining({ id: r.id, status: "queued", stage: "Queued", error: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Training could not start.");
    }
  }
  function download() {
    if (!job) return;
    const object = URL.createObjectURL(
      new Blob([JSON.stringify(job, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = object;
    a.download = `compound-lens-${job.id}.json`;
    a.click();
    URL.revokeObjectURL(object);
  }
  function focusSegment(id: number) {
    setSelected(id);
    document.getElementById(`lens-segment-${id}`)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }

  return (
    <div className="mx-auto max-w-[1480px] px-5 py-8 md:px-9 lg:py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-value text-on-ink">
            <ScanLine className="h-[19px] w-[19px]" />
          </span>
          <span className="font-display text-[20px] font-semibold tracking-tight text-ink">
            compound<span className="text-value"> lens.</span>
          </span>
          <span className="ml-2 rounded-full border border-line px-2.5 py-1 font-mono text-[9px] tracking-wider text-muted uppercase">
            Research preview
          </span>
        </div>
        <div className="flex gap-2 text-[12px] text-muted">
          <span
            title={status?.analysisError ?? status?.analysisModel}
            className={cn(
              "rounded-full px-3 py-1.5",
              status?.analysisReady ? "bg-value-soft text-value" : "bg-paper-2",
            )}
          >
            <span className="mr-1.5">●</span>
            {!status
              ? "Checking AI service"
              : status.analysisReady
                ? status.analysisProvider !== "ollama"
                  ? "Hosted AI ready"
                  : "Local AI ready"
                : status.analysisConfigured
                  ? (status.analysisError ?? "AI service unavailable")
                  : "Hosted AI key missing"}
          </span>
          <span className="rounded-full bg-paper-2 px-3 py-1.5">
            {status?.videoReady ? "6 video checkpoints ready" : "Text analysis"}
          </span>
        </div>
      </div>

      <section className="relative mb-9 overflow-hidden rounded-[28px] bg-[#0f1b2a] px-7 py-8 text-[#f4f1ea] md:px-10 md:py-10">
        <div className="relative z-10 max-w-2xl">
          <p className="mb-4 flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-[#3cc7a4] uppercase">
            <Radio className="h-3.5 w-3.5" />
            The evidence behind the flag
          </p>
          <h1 className="font-display text-[40px] leading-[1.02] font-semibold tracking-[-0.05em] md:text-[58px]">
            See the promise.
            <br />
            <span className="font-serif font-normal italic text-[#3cc7a4]">
              Inspect the payoff.
            </span>
          </h1>
          <p className="mt-5 max-w-lg text-[14px] leading-[1.8] text-white/65">
            Video patterns, transcript evidence, and reflective community
            feedback. Three views on whether content earns your attention.
          </p>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 -right-8 hidden h-[360px] w-[360px] -translate-y-1/2 items-center justify-center xl:flex"
        >
          {[330, 250, 170].map((size, i) => (
            <span
              key={size}
              className="absolute rounded-full border border-[#3cc7a4]/15"
              style={{
                width: size,
                height: size,
                transform: `rotate(${i * 25}deg)`,
              }}
            />
          ))}
          <ScanLine className="h-20 w-20 text-[#3cc7a4]/50" strokeWidth={0.8} />
          <span className="absolute inset-x-12 top-1/2 h-px bg-gradient-to-r from-transparent via-[#3cc7a4]/70 to-transparent" />
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-2xl border border-ember/25 bg-ember-soft p-4 text-[13px] text-ember"
        >
          <p className="flex-1">{error}</p>
          <button aria-label="Dismiss error" onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[370px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="rounded-[24px] border border-line bg-card p-5">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
                Choose your content
              </h2>
              <FileText className="h-4 w-4 text-muted" />
            </div>
            <div className="mb-5 grid grid-cols-3 rounded-xl bg-paper-2 p-1">
              {(
                [
                  { id: "text", label: "Transcript", Icon: FileText },
                  { id: "youtube", label: "YouTube", Icon: Play },
                  { id: "video", label: "Upload", Icon: Upload },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={cn(
                    "flex h-9 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium",
                    mode === id ? "bg-card text-ink shadow-sm" : "text-muted",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <label className="mb-4 block">
              <span className="mb-1.5 block text-[12px] font-medium text-ink">
                Title or promise
              </span>
              <input
                value={title}
                maxLength={160}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setBoundPostId(null);
                }}
                className="h-11 w-full rounded-xl border border-line-2 bg-card px-3 text-[13px] text-ink outline-none focus:border-value"
              />
            </label>
            {mode === "text" && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-ink">
                    Transcript or article
                  </span>
                  <textarea
                    value={transcript}
                    onChange={(e) => {
                      setTranscript(e.target.value);
                      setBoundPostId(null);
                    }}
                    maxLength={30000}
                    rows={10}
                    placeholder="Paste the actual content. Optional [00:12] timestamps, SRT, and VTT are supported."
                    className="w-full resize-y rounded-xl border border-line-2 bg-card p-3 text-[12px] leading-[1.8] text-ink outline-none focus:border-value"
                  />
                </label>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[11px] text-muted">
                  <Upload className="h-3 w-3" />
                  Import .txt, .srt, or .vtt
                  <input
                    type="file"
                    accept=".txt,.srt,.vtt"
                    className="sr-only"
                    onChange={async (e) => {
                      const selected = e.target.files?.[0];
                      if (selected) {
                        if (selected.size > 150000) {
                          setError("Import a transcript under 150 KB.");
                          return;
                        }
                        const text = await selected.text();
                        if (text.length > 30000) {
                          setError(
                            "Import a complete transcript under 30,000 characters. Longer files are not partially reviewed.",
                          );
                          return;
                        }
                        setTranscript(text);
                        setBoundPostId(null);
                      }
                    }}
                  />
                </label>
                <label className="mt-4 flex items-center gap-2 text-[12px] text-body">
                  <input
                    type="checkbox"
                    checked={complete}
                    onChange={(e) => setComplete(e.target.checked)}
                    className="accent-[var(--value)]"
                  />
                  This is the complete content
                </label>
              </>
            )}
            {mode === "youtube" && (
              <div>
                <label className="block text-[12px] font-medium text-ink">
                  Video URL
                  <input
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setBoundPostId(null);
                    }}
                    placeholder="https://www.youtube.com/watch?v=…"
                    className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-card px-3 text-[13px] outline-none focus:border-value"
                  />
                </label>
                <p className="mt-3 text-[12px] leading-relaxed text-muted">
                  Reviews every segment of the available English captions.
                  If captions are unavailable, import a transcript or upload the
                  clip. This mode assesses the transcript, including its ending.
                </p>
              </div>
            )}
            {mode === "video" && (
              <div>
                {preview ? (
                  <video
                    src={preview}
                    controls
                    className="mb-3 aspect-video w-full rounded-xl bg-ink"
                  />
                ) : (
                  <button
                    onClick={() => uploadRef.current?.click()}
                    className="flex min-h-40 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-2 bg-paper/60 p-5 text-[12px] text-muted"
                  >
                    <Video className="h-7 w-7 text-value" />
                    Choose a short video
                    <span className="text-[10px]">
                      MP4, WebM, MOV · up to 50 MB · 3 minutes
                    </span>
                  </button>
                )}
                <input
                  ref={uploadRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="sr-only"
                  onChange={(e) => {
                    const chosen = e.target.files?.[0] ?? null;
                    setFile(chosen);
                    setPreview(chosen ? URL.createObjectURL(chosen) : null);
                    setBoundPostId(null);
                  }}
                />
                {file && (
                  <button
                    className="mt-2 text-[11px] text-value"
                    onClick={() => uploadRef.current?.click()}
                  >
                    Change {file.name}
                  </button>
                )}
                <label className="mt-4 block text-[12px] text-body">
                  Trained checkpoint
                  <select
                    value={videoVersion}
                    onChange={(e) => setVideoVersion(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-line-2 bg-card px-3 text-[12px] text-ink"
                  >
                    <option value="default">
                      Full dataset · 3-fold ensemble
                    </option>
                    <option value="no_yt">
                      Alternative dataset · 3-fold ensemble
                    </option>
                  </select>
                </label>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  Runs the upstream trained visual, audio, and transcript model
                  locally. The first video may take longer while feature models
                  load.
                </p>
              </div>
            )}
            <Button
              onClick={() => void analyze()}
              disabled={
                submitting ||
                title.trim().length < 3 ||
                (mode === "text" && transcript.trim().length < 30) ||
                (mode === "video" && !file)
              }
              className="mt-5 w-full"
              size="lg"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ScanLine className="h-4 w-4" />
              )}
              {submitting ? "Starting analysis" : "Inspect this content"}
              <ArrowRight className="ml-auto h-4 w-4" />
            </Button>
          </section>

          <section className="rounded-[24px] border border-line bg-card p-5">
            <p className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-ink">
              <Sparkles className="h-4 w-4 text-ochre" />
              Three stories to try
            </p>
            <p className="mb-4 text-[11px] text-muted">
              Original demo scripts. Actual model analyses.
            </p>
            <div className="space-y-2">
              {LENS_DEMOS.map((demo, i) => (
                <button
                  key={demo.id}
                  onClick={() => {
                    setMode("text");
                    setTitle(demo.title);
                    setTranscript(demo.transcript);
                    setJob(null);
                    setBoundPostId(null);
                    setComplete(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-value"
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[11px]",
                      i === 0
                        ? "bg-ember-soft text-ember"
                        : i === 1
                          ? "bg-value-soft text-value"
                          : "bg-ochre-soft text-ochre",
                    )}
                  >
                    0{i + 1}
                  </span>
                  <span>
                    <span className="block text-[12px] font-semibold text-ink">
                      {demo.name}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-muted">
                      {demo.category}
                    </span>
                  </span>
                  <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted" />
                </button>
              ))}
            </div>
          </section>
          {history.length > 0 && (
            <section className="rounded-[24px] border border-line bg-card p-5">
              <p className="mb-3 flex items-center gap-2 text-[12px] font-semibold text-ink">
                <History className="h-4 w-4 text-muted" />
                Recent inspections
              </p>
              <div className="space-y-1">
                {history.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      void api<{ job: LensJob }>(`lens/jobs/${item.id}`)
                        .then((r) => {
                          setJob(r.job);
                          setFeedbackValue(null);
                          setLabel("");
                          setNote("");
                          setSelected(null);
                        })
                        .catch((e) => setError(e.message));
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-paper-2"
                  >
                    <span className="line-clamp-1 text-[11px] text-body">
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-[9px]",
                        item.status === "complete"
                          ? "text-value"
                          : "text-muted",
                      )}
                    >
                      {item.status === "complete" ? "Ready" : item.status}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>

        <main className="min-w-0 space-y-5">
          {!job && (
            <section className="flex min-h-[520px] flex-col items-center justify-center rounded-[28px] border border-line bg-card px-8 text-center">
              <div className="relative mb-7 flex h-28 w-28 items-center justify-center rounded-full border border-value/20 bg-value-soft/40">
                <ScanLine className="h-11 w-11 text-value" strokeWidth={1} />
                <span className="absolute -right-2 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-card bg-value text-on-ink">
                  <Check className="h-4 w-4" />
                </span>
              </div>
              <p className="max-w-md font-display text-[29px] leading-tight font-semibold tracking-[-0.035em] text-ink">
                A flag should come
                <br />
                with something you can inspect.
              </p>
              <p className="mt-4 max-w-sm text-[13px] leading-[1.8] text-muted">
                Choose a clip or paste a transcript. Lens will show its
                reasoning, the source passages, and what readers actually
                thought.
              </p>
              <div className="mt-9 grid w-full max-w-lg grid-cols-3 gap-4 border-t border-line pt-6">
                {[
                  [Video, "Video signals"],
                  [FileText, "Transcript evidence"],
                  [Users, "Reader reflection"],
                ].map(([Icon, name]) => {
                  const I = Icon as typeof Video;
                  return (
                    <div
                      key={String(name)}
                      className="flex flex-col items-center gap-2 text-[10px] text-muted"
                    >
                      <I className="h-5 w-5 text-body" />
                      {String(name)}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {job && running && (
            <section className="overflow-hidden rounded-[28px] border border-line bg-card p-8 md:p-10">
              <div className="mb-7 flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-widest text-value uppercase">
                  Local model inspection
                </p>
                <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted">
                  <Clock3 className="h-3 w-3" />
                  {elapsed}s
                </span>
              </div>
              <div className="flex items-start gap-5">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-value-soft">
                  <Loader2 className="h-6 w-6 animate-spin text-value" />
                </span>
                <div>
                  <h2 className="font-display text-[27px] leading-tight font-semibold tracking-tight text-ink">
                    {job.stage}
                  </h2>
                  <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-muted">
                    {job.source === "video"
                      ? "Extracting real video, audio, and speech features before comparing the transcript with its promise."
                      : "The model is reading the supplied content. Quotations are checked against the original text before they appear here."}
                  </p>
                </div>
              </div>
              <div className="mt-9 flex items-center gap-2">
                {[
                  "Content",
                  "Model signals",
                  "Source evidence",
                  "Reader verdict",
                ].map((name, i) => (
                  <div key={name} className="flex-1">
                    <div
                      className={cn(
                        "mb-2 h-1 rounded-full",
                        i === 0
                          ? "bg-value"
                          : i === 1
                            ? "animate-pulse bg-value/40"
                            : "bg-line",
                      )}
                    />
                    <p className="text-[9px] text-muted">{name}</p>
                  </div>
                ))}
              </div>
              <p className="mt-7 text-[11px] text-muted">
                This is real local inference. Prepared cases may reuse a
                previous completed run, which is labelled explicitly.
              </p>
            </section>
          )}
          {job?.status === "failed" && (
            <section className="rounded-[24px] border border-ember/25 bg-ember-soft p-7">
              <h2 className="font-display text-xl font-semibold text-ember">
                This inspection needs attention.
              </h2>
              <p className="mt-3 text-[13px] leading-relaxed text-ember">
                {job.error}
              </p>
              {job.source !== "video" && (
                <Button
                  variant="outline"
                  className="mt-5"
                  onClick={() => {
                    void api<{ job: LensJob }>(
                      `lens/jobs/${job.id}/retry`,
                      "POST",
                      {},
                    )
                      .then((r) => setJob(r.job))
                      .catch((e) => setError(e.message));
                  }}
                >
                  Retry analysis
                </Button>
              )}
            </section>
          )}

          {job && report && (
            <>
              {report.quality && (
                <section
                  className={cn(
                    "rounded-2xl border p-5",
                    report.quality.outcome === "allow"
                      ? "border-value/20 bg-value-soft"
                      : report.quality.outcome === "flag"
                        ? "border-ember/20 bg-ember-soft"
                        : "border-ochre/20 bg-ochre-soft",
                  )}
                >
                  <p className="font-mono text-[10px] tracking-widest text-muted uppercase">
                    Distribution recommendation · {report.quality.policy}
                  </p>
                  <h2 className="mt-2 font-display text-xl font-semibold text-ink">
                    {report.quality.outcome === "allow"
                      ? "No supported tactic found"
                      : report.quality.outcome === "flag"
                        ? "Attention-manipulation evidence found"
                        : "Human context review needed"}
                  </h2>
                  {report.quality.reasons.map((r) => (
                    <p
                      key={r}
                      className="mt-2 text-[12px] leading-relaxed text-body"
                    >
                      {r}
                    </p>
                  ))}
                  {report.quality.limitations.map((r) => (
                    <p key={r} className="mt-2 text-[11px] text-muted">
                      {r}
                    </p>
                  ))}
                </section>
              )}
              <section className="rounded-[28px] border border-line bg-card p-6 md:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 font-mono text-[10px] tracking-widest text-muted uppercase">
                    <ShieldCheck className="h-3.5 w-3.5 text-value" />
                    Evidence report
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-muted">
                      {report.cached
                        ? "Earlier model run · cached"
                        : "Live model run"}
                    </span>
                    <button
                      onClick={download}
                      aria-label="Download evidence report"
                      className="rounded-lg border border-line p-2 text-body hover:bg-paper-2"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center">
                  <Gauge value={report.modelRisk} />
                  <div className="min-w-0">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-3 py-1 text-[10px] font-medium",
                        report.assessment === "review_suggested"
                          ? "bg-ember-soft text-ember"
                          : report.assessment === "likely_worthwhile"
                            ? "bg-value-soft text-value"
                            : "bg-ochre-soft text-ochre",
                      )}
                    >
                      {report.assessment === "review_suggested"
                        ? "Manipulation signals found"
                        : report.assessment === "likely_worthwhile"
                          ? "No strong manipulation signal"
                          : "Context or review would help"}
                    </span>
                    <h2 className="mt-3 font-display text-[26px] leading-tight font-semibold tracking-[-0.035em] text-ink">
                      {job.title}
                    </h2>
                    <p className="mt-3 text-[13px] leading-[1.8] text-body">
                      {report.semantic.summary}
                    </p>
                    <p className="mt-3 text-[10px] text-muted">
                      {report.coverage} ·{" "}
                      {new Date(report.computedAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                    {report.scopeNote && (
                      <p className="mt-2 text-[11px] leading-relaxed text-muted">
                        {report.scopeNote}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
                  <div className="rounded-xl bg-paper-2 p-4">
                    <p className="mb-1.5 font-mono text-[9px] tracking-wider text-muted uppercase">
                      The promise
                    </p>
                    <p className="text-[12px] leading-relaxed text-ink">
                      {report.semantic.promise}
                    </p>
                  </div>
                  <div className="rounded-xl bg-value-soft/60 p-4">
                    <p className="mb-1.5 font-mono text-[9px] tracking-wider text-value uppercase">
                      The payoff
                    </p>
                    <p className="text-[12px] leading-relaxed text-ink">
                      {report.semantic.payoff}
                    </p>
                  </div>
                </div>
              </section>

              <div className="grid gap-4 md:grid-cols-3">
                {[
                  {
                    Icon: FileText,
                    title: "Transcript reviewer",
                    value: `${percent(report.semantic.risk)}/100`,
                    sub: report.semantic.model,
                  },
                  {
                    Icon: Layers3,
                    title: "Trained video model",
                    value: report.video
                      ? `${percent(report.video.probability)}/100`
                      : "Not used",
                    sub: report.video
                      ? `${report.video.folds.length} trained folds · ${report.video.frames} frames`
                      : "Upload a clip for visual + audio inference",
                  },
                  {
                    Icon: Users,
                    title: "Community evidence",
                    value: String(job.community.n),
                    sub: `independent reader${job.community.n === 1 ? "" : "s"} · ${job.community.quorum} needed for a verdict`,
                  },
                ].map(({ Icon, title, value, sub }) => (
                  <section
                    key={title}
                    className="rounded-2xl border border-line bg-card p-5"
                  >
                    <div className="mb-4 flex items-center gap-2 text-[11px] font-medium text-body">
                      <Icon className="h-4 w-4 text-value" />
                      {title}
                    </div>
                    <p className="font-display text-[30px] font-semibold tracking-tight text-ink">
                      {value}
                    </p>
                    <p className="mt-2 text-[10px] leading-relaxed text-muted">
                      {sub}
                    </p>
                  </section>
                ))}
              </div>

              <section className="rounded-[24px] border border-line bg-card p-6">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
                    What the model noticed
                  </h3>
                  <span className="text-[10px] text-muted">
                    Estimated signal strength
                  </span>
                </div>
                <div className="space-y-4">
                  {LENS_SIGNALS.map((signal) => (
                    <div
                      key={signal}
                      className="grid grid-cols-[140px_1fr_30px] items-center gap-4"
                    >
                      <span className="text-[11px] text-body">
                        {SIGNAL_NAMES[signal]}
                      </span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-paper-2">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{
                            width: `${percent(report.semantic.signals[signal])}%`,
                          }}
                          className={cn(
                            "h-full rounded-full",
                            report.semantic.signals[signal] >= 0.6
                              ? "bg-ember"
                              : report.semantic.signals[signal] >= 0.3
                                ? "bg-ochre"
                                : "bg-value",
                          )}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                      <span className="text-right font-mono text-[10px] text-muted">
                        {percent(report.semantic.signals[signal])}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
                <section className="min-w-0 rounded-[24px] border border-line bg-card p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      <AudioLines className="h-4 w-4 text-value" />
                      Source transcript
                    </h3>
                    <span className="font-mono text-[9px] text-muted">
                      {job.transcript.length} passages
                    </span>
                  </div>
                  <div className="max-h-[480px] overflow-y-auto">
                    {job.transcript.map((segment) => (
                      <Segment
                        key={segment.id}
                        segment={segment}
                        job={job}
                        selected={selected}
                      />
                    ))}
                  </div>
                </section>
                <section className="rounded-[24px] border border-line bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <CheckCircle2 className="h-4 w-4 text-value" />
                    Verified source quotations
                  </h3>
                  {report.semantic.review && (
                    <div className="mb-4 rounded-xl bg-paper-2 p-3 text-[11px] leading-relaxed text-body">
                      <p className="mb-1 font-semibold text-ink">
                        Contextual evidence check
                      </p>
                      {report.semantic.review.promiseDelivery && (
                        <p className="mb-2 text-value">
                          Audience promise:{" "}
                          {report.semantic.review.promiseDelivery.replaceAll(
                            "_",
                            " ",
                          )}
                          .
                        </p>
                      )}
                      {report.semantic.review.explanation}
                      {report.semantic.review.rejectedSignals.length > 0 && (
                        <p className="mt-2 text-muted">
                          Unsupported candidates removed:{" "}
                          {report.semantic.review.rejectedSignals
                            .map((key) => SIGNAL_NAMES[key])
                            .join(", ")}
                          .
                        </p>
                      )}
                    </div>
                  )}
                  {report.semantic.evidence.length ? (
                    report.semantic.evidence.map((e, i) => (
                      <button
                        key={i}
                        onClick={() => focusSegment(e.segmentId)}
                        className="mb-3 block w-full rounded-2xl border border-line p-4 text-left transition-colors hover:border-ember/40"
                      >
                        <span className="mb-2 block font-mono text-[9px] text-ember uppercase">
                          {SIGNAL_NAMES[e.signal]}
                        </span>
                        <p className="font-serif text-[16px] leading-snug text-ink">
                          “{e.quote}”
                        </p>
                        <p className="mt-3 text-[11px] leading-relaxed text-muted">
                          {e.explanation}
                        </p>
                        <span className="mt-3 flex items-center gap-1 text-[9px] font-medium text-value">
                          Show source passage <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="text-[12px] leading-relaxed text-muted">
                      No suspicious quotation survived source verification.
                      Useful entertainment and substantive content can have a
                      low manipulation signal.
                    </p>
                  )}
                </section>
              </div>

              {report.video && (
                <section className="rounded-[24px] border border-line bg-card p-6">
                  <h3 className="mb-1 flex items-center gap-2 font-display text-lg font-semibold text-ink">
                    <Layers3 className="h-4 w-4 text-value" />
                    Inside the trained fusion model
                  </h3>
                  <p className="mb-5 text-[11px] text-muted">
                    Real upstream checkpoint outputs. Modality gates show how
                    the network combined inputs.
                  </p>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-3">
                      {[
                        "Visual frames",
                        "Audio features",
                        "Transcript features",
                      ].map((name, i) => (
                        <div key={name}>
                          <div className="mb-1.5 flex justify-between text-[11px] text-body">
                            <span>{name}</span>
                            <span className="font-mono text-muted">
                              {percent(report.video!.modalityWeights[i])}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-paper-2">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                i === 0
                                  ? "bg-slate"
                                  : i === 1
                                    ? "bg-ochre"
                                    : "bg-value",
                              )}
                              style={{
                                width: `${percent(report.video!.modalityWeights[i])}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <p className="mb-3 text-[10px] text-muted">
                        Frame-conditioned model scores
                      </p>
                      <div className="flex h-20 items-end gap-1">
                        {report.video.frameScores.map((score, i) => (
                          <span
                            key={i}
                            className={cn(
                              "flex-1 rounded-t",
                              score > 0.6 ? "bg-ember/80" : "bg-value/70",
                            )}
                            style={{
                              height: `${Math.max(5, percent(score))}%`,
                            }}
                            title={`Frame ${i + 1}: ${percent(score)}/100`}
                          />
                        ))}
                      </div>
                      <p className="mt-3 text-[9px] leading-relaxed text-muted">
                        Audio and transcript context are shared across these
                        frames. This is model variation, rather than proof of
                        what caused the score.
                      </p>
                    </div>
                  </div>
                  <p className="mt-5 border-t border-line pt-4 text-[10px] text-muted">
                    {report.video.checkpoint} · {report.video.modelVersion} ·{" "}
                    {Math.round(report.video.timings.total)}s inference
                  </p>
                </section>
              )}

              <section className="rounded-[24px] border border-line bg-card p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink">
                    <Users className="h-4 w-4 text-value" />
                    Your reflection matters
                  </h3>
                  <span className="rounded-full bg-paper-2 px-3 py-1 text-[10px] text-body">
                    {job.community.verdict === "awaiting_readers"
                      ? "Awaiting enough readers"
                      : job.community.verdict === "worthwhile"
                        ? "Readers found value"
                        : job.community.verdict === "flagged"
                          ? "Reader evidence supports a flag"
                          : "Readers are mixed"}
                  </span>
                </div>
                <p className="mb-5 text-[12px] leading-relaxed text-muted">
                  The model offers an initial estimate. Actual ratings build the
                  community view. A single vote or AI score cannot penalize a
                  creator.
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RATING_LABELS.map((r) => (
                    <button
                      key={r.value}
                      onClick={() => setFeedbackValue(r.value)}
                      className={cn(
                        "min-h-12 rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors",
                        (feedbackValue ?? job.community.myRating) === r.value
                          ? "border-value bg-value-soft text-value"
                          : "border-line text-body hover:border-line-2",
                      )}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <details className="mt-4 rounded-xl bg-paper-2 p-3">
                  <summary className="cursor-pointer text-[11px] font-medium text-body">
                    Optional correction for model learning
                  </summary>
                  <p className="mt-3 text-[10px] leading-relaxed text-muted">
                    Submitting a training label lets a moderator review this
                    content for a future classifier version. Ordinary taste
                    ratings are kept separate from manipulation labels.
                  </p>
                  <select
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    className="mt-3 h-9 w-full rounded-lg border border-line-2 bg-card px-3 text-[11px] text-ink"
                  >
                    <option value="">Do not add a training label</option>
                    <option value="0">
                      Delivers value or worthwhile entertainment
                    </option>
                    <option value="1">
                      Contains manipulative attention bait
                    </option>
                  </select>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What should the model learn from this example?"
                    className="mt-2 w-full rounded-lg border border-line-2 bg-card p-3 text-[11px] text-ink"
                  />
                </details>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-[10px] text-muted">
                    {job.community.myRating !== null
                      ? "Your saved rating is included above."
                      : "One independent rating per account and content."}
                  </span>
                  <Button
                    size="sm"
                    disabled={saving || feedbackValue === null}
                    onClick={() => void saveFeedback()}
                  >
                    {saving ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    Save reflection
                  </Button>
                </div>
                {job.community.n > 0 && (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="mb-2 flex justify-between text-[10px] text-muted">
                      <span>Community worth-it estimate</span>
                      <span>
                        {percent(job.community.lower)}–
                        {percent(job.community.upper)}% posterior range
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-paper-2">
                      <span
                        className="absolute h-full rounded-full bg-value/35"
                        style={{
                          left: `${percent(job.community.lower)}%`,
                          width: `${percent(job.community.upper - job.community.lower)}%`,
                        }}
                      />
                      <span
                        className="absolute top-[-3px] h-3.5 w-1 rounded-full bg-value"
                        style={{ left: `${percent(job.community.mean)}%` }}
                      />
                    </div>
                  </div>
                )}
              </section>

              {report.classifier && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper-2 p-4">
                  <div className="flex items-center gap-3">
                    <Brain className="h-5 w-5 text-value" />
                    <div>
                      <p className="text-[12px] font-semibold text-ink">
                        Learned classifier · version {report.classifier.version}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {report.classifier.curatedCount} illustrative starter
                        labels + {report.classifier.reviewedCount} reviewed
                        community examples
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-body">
                    {percent(report.classifier.probability)}/100 manipulation
                    estimate
                  </span>
                </div>
              )}

              <section className="rounded-2xl border border-ochre/20 bg-ochre-soft/40 p-5">
                <p className="mb-2 text-[11px] font-semibold text-ink">
                  Keep the context in view
                </p>
                <ul className="space-y-2 text-[11px] leading-relaxed text-body">
                  {[
                    ...report.semantic.uncertainty,
                    ...(report.classifierNote ? [report.classifierNote] : []),
                    ...(report.video?.warnings ?? []),
                    "Scores are prototype model estimates. They do not establish harm, addiction, or factual truth. Entertainment is welcome.",
                  ].map((text, i) => (
                    <li key={i}>• {text}</li>
                  ))}
                </ul>
                <LensVerification verification={report.semantic.verification} />
                <p className="mt-4 border-t border-ochre/20 pt-3 text-[10px] text-muted">
                  Video checkpoint:{" "}
                  <a
                    href="https://github.com/Normalcable/Brainrot-Classifier-Fullstack"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    upstream repository
                  </a>{" "}
                  · Transcript runtime:{" "}
                  <a
                    href={
                      report.semantic.model.startsWith("gemini/")
                        ? "https://ai.google.dev/gemini-api/docs"
                        : report.semantic.model.startsWith("groq/")
                        ? "https://console.groq.com/docs"
                        : "https://github.com/ollama/ollama"
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {report.semantic.model.startsWith("gemini/")
                      ? "Gemini"
                      : report.semantic.model.startsWith("groq/")
                      ? "Groq"
                      : "Ollama"}
                  </a>
                </p>
              </section>
            </>
          )}

          {user?.role === "admin" && (
            <section className="rounded-[24px] border border-line bg-card p-5">
              <button
                className="flex w-full items-center justify-between"
                onClick={() => setStudio(!studio)}
              >
                <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <FlaskConical className="h-4 w-4 text-value" />
                  Learning studio
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-muted transition-transform",
                    studio && "rotate-180",
                  )}
                />
              </button>
              {studio && (
                <div className="mt-5 border-t border-line pt-5">
                  <p className="text-[12px] leading-relaxed text-muted">
                    Fit a real classifier head on frozen local embeddings. The
                    starter set has 40 original labelled scripts. Only reviewed
                    community corrections join the training set; votes alone do
                    not retrain model weights.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-body">
                      {status?.classifier
                        ? `Active version ${status.classifier.version} · ${status.classifier.curatedCount} starter + ${status.classifier.reviewedCount} reviewed examples`
                        : "No learned head trained yet"}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => void train()}
                      disabled={
                        !!training &&
                        ["queued", "running"].includes(training.status)
                      }
                    >
                      {training &&
                      ["queued", "running"].includes(training.status) ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Brain className="h-3.5 w-3.5" />
                      )}
                      Train next version
                    </Button>
                  </div>
                  {training && (
                    <p
                      className={cn(
                        "mt-4 rounded-xl p-3 text-[11px]",
                        training.status === "failed"
                          ? "bg-ember-soft text-ember"
                          : "bg-value-soft text-value",
                      )}
                    >
                      {training.error ?? training.stage}
                      {training.result
                        ? ` · Version ${training.result.version} saved`
                        : ""}
                    </p>
                  )}
                  {reviews.length > 0 && (
                    <div className="mt-5 space-y-2">
                      <p className="text-[11px] font-semibold text-ink">
                        Community corrections
                      </p>
                      {reviews.map((r) => (
                        <div
                          key={`${r.user_id}-${r.content_hash}`}
                          className="rounded-xl border border-line p-3"
                        >
                          <p className="text-[12px] font-medium text-ink">
                            {r.title}
                          </p>
                          <p className="mt-1 text-[10px] text-muted">
                            @{r.handle} ·{" "}
                            {r.label === 1
                              ? "Manipulative bait"
                              : "Worthwhile content"}
                            {r.reviewed ? " · reviewed" : " · awaiting review"}
                          </p>
                          {r.note && (
                            <p className="mt-2 text-[11px] text-body">
                              {r.note}
                            </p>
                          )}
                          <button
                            className="mt-2 text-[10px] font-semibold text-value"
                            onClick={() => {
                              void api("lens/feedback/review", "POST", {
                                userId: r.user_id,
                                contentHash: r.content_hash,
                                approved: !r.reviewed,
                              })
                                .then(() =>
                                  setReviews((all) =>
                                    all.map((item) =>
                                      item.user_id === r.user_id &&
                                      item.content_hash === r.content_hash
                                        ? { ...item, reviewed: !item.reviewed }
                                        : item,
                                    ),
                                  ),
                                )
                                .catch((e) => setError(e.message));
                            }}
                          >
                            {r.reviewed
                              ? "Exclude from training"
                              : "Approve training label"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-4 text-[10px] text-muted">
                    A trained version is a small demo model, not a validated
                    general-purpose detector. Reinspect content to use a new
                    classifier version.
                  </p>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
      <p className="mt-10 text-center font-mono text-[9px] tracking-[0.1em] text-muted uppercase">
        Meaningful content can teach, entertain, move you, or make you laugh.
      </p>
    </div>
  );
}
