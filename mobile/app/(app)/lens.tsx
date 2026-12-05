// Compound Lens: inspect content for attention tactics with source-checked evidence and reader reflection.
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams } from "expo-router";
import {
  ArrowRight,
  AudioLines,
  Brain,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  FlaskConical,
  History,
  Layers3,
  Radio,
  ScanLine,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Share, Switch, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { api } from "@/lib/api";
import { LENS_DEMOS } from "@/lib/lens-demos";
import { LENS_SIGNALS, SIGNAL_NAMES, type LensJob, type LensStatus, type TranscriptSegment } from "@/lib/lens-types";
import { useStore } from "@/lib/store";
import type { RatingValue } from "@/lib/types";
import { fonts, useTheme } from "@m/theme";
import { Button, Card, Segmented, T } from "@m/ui/core";
import { ProgressRing } from "@m/ui/domain";
import { Screen, StackHeader } from "@m/ui/layout";
import { Disclosure } from "@m/ui/review";

const RATING_LABELS = [
  { value: -1, label: "Wasted my time" },
  { value: 0, label: "Mixed" },
  { value: 1, label: "Worth it" },
  { value: 2, label: "Changed something" },
] as const;
type Recent = { id: string; title: string; source: string; status: string; stage: string; created_at: string };
type Review = { user_id: string; content_hash: string; label: number; note: string; reviewed: boolean; title: string; job_id: string; handle: string };
type TrainRun = { id: string; status: string; stage: string; error: string | null; result?: { version: number; curatedCount: number; reviewedCount: number } };
type Mode = "text" | "youtube";

const percent = (value: number) => Math.round(value * 100);
const clock = (seconds: number | null) =>
  seconds === null ? null : `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;

function useRiskColor() {
  const { c } = useTheme();
  return (value: number) => (value >= 0.6 ? c.ember : value < 0.35 ? c.value : c.ochre);
}

function Panel({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16 }, style]}>{children}</View>;
}

function Heading({ Icon, children, right }: { Icon?: typeof FileText; children: ReactNode; right?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
      {Icon ? <Icon size={15} color={c.value} /> : null}
      <T v="heading" style={{ flex: 1, fontSize: 16 }}>{children}</T>
      {right}
    </View>
  );
}

function Segment({ segment, job, selected, onLayoutY }: { segment: TranscriptSegment; job: LensJob; selected: number | null; onLayoutY: (y: number) => void }) {
  const { c } = useTheme();
  const quotes = (job.report?.semantic.evidence ?? []).filter((e) => e.segmentId === segment.id);
  const lower = segment.text.toLowerCase();
  const spans = quotes
    .map((e) => {
      const start = lower.indexOf(e.quote.toLowerCase());
      return { start, end: start + e.quote.length, label: SIGNAL_NAMES[e.signal] };
    })
    .filter((s) => s.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    parts.push(segment.text.slice(cursor, span.start));
    parts.push(
      <Text key={span.start} accessibilityLabel={`${span.label}: ${segment.text.slice(span.start, span.end)}`} style={{ backgroundColor: c.emberSoft, color: c.ink }}>
        {segment.text.slice(span.start, span.end)}
      </Text>,
    );
    cursor = span.end;
  }
  parts.push(segment.text.slice(cursor));
  return (
    <View onLayout={(e) => onLayoutY(e.nativeEvent.layout.y)} style={{ flexDirection: "row", gap: 10, borderRadius: 12, padding: 10, backgroundColor: selected === segment.id ? c.ochreSoft : "transparent" }}>
      <Text style={{ width: 40, fontFamily: fonts.mono, fontSize: 10.5, color: c.muted, paddingTop: 2 }}>{clock(segment.start) ?? String(segment.id + 1).padStart(2, "0")}</Text>
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13.5, lineHeight: 20, color: c.body }}>{parts}</Text>
    </View>
  );
}

export default function LensScreen() {
  const { post } = useLocalSearchParams<{ post?: string }>();
  const postId = typeof post === "string" ? post : null;
  return <LensWorkspace key={postId ?? "draft"} postId={postId} />;
}

function LensWorkspace({ postId }: { postId: string | null }) {
  const { c } = useTheme();
  const riskColor = useRiskColor();
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const sourcePost = posts.find((p) => p.id === postId);
  const [boundPostId, setBoundPostId] = useState(postId);
  const [mode, setMode] = useState<Mode>(sourcePost?.media?.kind === "youtube" ? "youtube" : "text");
  const [title, setTitle] = useState<string>(sourcePost?.title ?? LENS_DEMOS[0].title);
  const [transcript, setTranscript] = useState<string>(sourcePost?.body ?? LENS_DEMOS[0].transcript);
  const [url, setUrl] = useState(sourcePost?.media?.kind === "youtube" ? `https://www.youtube.com/watch?v=${sourcePost.media.id}` : "");
  const [complete, setComplete] = useState(true);
  const [job, setJob] = useState<LensJob | null>(null);
  const [status, setStatus] = useState<LensStatus | null>(null);
  const [history, setHistory] = useState<Recent[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedbackValue, setFeedbackValue] = useState<RatingValue | null>(null);
  const [label, setLabel] = useState<"" | "0" | "1">("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [training, setTraining] = useState<TrainRun | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [studio, setStudio] = useState(false);
  const transcriptScroll = useRef<ScrollViewInstance>(null);
  const segmentY = useRef(new Map<number, number>());
  const report = job?.report;
  const running = job?.status === "queued" || job?.status === "running";

  const refreshStatus = () => api<LensStatus>("lens/status").then(setStatus).catch(() => {});
  const refreshHistory = () =>
    api<{ items: Recent[] }>("lens/jobs")
      .then((r) => setHistory(r.items))
      .catch(() => {});

  useEffect(() => {
    void refreshStatus();
    void refreshHistory();
  }, []);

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
          if (r.job.status === "complete" || r.job.status === "failed") void refreshHistory();
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "Could not refresh analysis.");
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
    if (!training?.id || ["complete", "failed"].includes(training.status)) return;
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
      const videoId = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([A-Za-z0-9_-]{11})/)?.[1];
      if (mode === "youtube" && !videoId) throw new Error("Enter a YouTube URL with a valid video ID.");
      const response = await api<{ job: LensJob }>("lens/jobs", "POST", {
        title,
        transcript: mode === "youtube" ? "" : transcript,
        source: mode === "youtube" ? "youtube" : boundPostId ? "post" : "text",
        ...(mode === "youtube" ? { sourceId: videoId } : {}),
        ...(boundPostId ? { postId: boundPostId } : {}),
        complete,
      });
      setJob(response.job);
      segmentY.current.clear();
      void refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis could not start.");
    } finally {
      setSubmitting(false);
    }
  }

  async function importTranscript() {
    const picked = await DocumentPicker.getDocumentAsync({ type: ["text/plain", "application/x-subrip", "text/vtt", "*/*"], copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    if (!/\.(txt|srt|vtt)$/i.test(asset.name)) return setError("Import a .txt, .srt, or .vtt file.");
    if ((asset.size ?? 0) > 150000) return setError("Import a transcript under 150 KB.");
    const text = await (await fetch(asset.uri)).text();
    if (text.length > 30000) return setError("Import a complete transcript under 30,000 characters. Longer files are not partially reviewed.");
    setTranscript(text);
    setBoundPostId(null);
  }

  async function saveFeedback() {
    if (!job || feedbackValue === null) return;
    setSaving(true);
    setError(null);
    try {
      const r = await api<{ job: LensJob }>(`lens/jobs/${job.id}/feedback`, "PUT", { value: feedbackValue, label: label === "" ? null : Number(label), note });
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

  function focusSegment(id: number) {
    setSelected(id);
    const y = segmentY.current.get(id);
    if (y !== undefined) transcriptScroll.current?.scrollTo({ y: Math.max(0, y - 60), animated: true });
  }

  const field = { borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.sans, fontSize: 14.5, color: c.ink } as const;
  const smallLabel = (text: string) => <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase", color: c.muted, marginBottom: 6 }}>{text}</Text>;
  const disabled = submitting || title.trim().length < 3 || (mode === "text" && transcript.trim().length < 30);
  const statusText = !status
    ? "Checking AI service"
    : status.analysisReady
      ? status.analysisProvider === "groq"
        ? "Hosted AI ready"
        : "Local AI ready"
      : status.analysisConfigured
        ? "AI service unavailable"
        : "Add Groq API key";

  return (
    <Screen header={<StackHeader title="Compound Lens" />}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: status?.analysisReady ? c.valueSoft : c.paper2 }}>
          <Text style={{ color: status?.analysisReady ? c.value : c.muted, fontSize: 9 }}>●</Text>
          <T v="tiny" color={status?.analysisReady ? c.value : c.body}>{statusText}</T>
        </View>
        <T v="tiny" color={c.muted}>Research preview · text analysis</T>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 18 }}>
        <Radio size={13} color={c.value} />
        <T v="eyebrow" color={c.value}>The evidence behind the flag</T>
      </View>
      <T v="display" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>
        See the promise.{"\n"}
        <T v="display" color={c.value} style={{ fontSize: 30, lineHeight: 35 }}>Inspect the payoff.</T>
      </T>
      <T v="body" color={c.body} style={{ marginTop: 8 }}>Transcript evidence and reflective community feedback. Two views on whether content earns your attention.</T>

      {error ? (
        <View accessibilityRole="alert" style={{ marginTop: 14, flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 14, backgroundColor: c.emberSoft, padding: 12 }}>
          <T v="small" color={c.ember} style={{ flex: 1 }}>{error}</T>
          <Pressable onPress={() => setError(null)} accessibilityLabel="Dismiss error" hitSlop={8}>
            <X size={16} color={c.ember} />
          </Pressable>
        </View>
      ) : null}

      <Panel style={{ marginTop: 18 }}>
        <Heading Icon={FileText}>Choose your content</Heading>
        <Segmented<Mode>
          options={[
            { value: "text", label: "Transcript" },
            { value: "youtube", label: "YouTube" },
          ]}
          value={mode}
          onChange={setMode}
        />
        <View style={{ marginTop: 14 }}>
          {smallLabel("Title or promise")}
          <TextInput
            value={title}
            maxLength={160}
            onChangeText={(t) => {
              setTitle(t);
              setBoundPostId(null);
            }}
            style={field}
            placeholderTextColor={c.muted}
          />
        </View>
        {mode === "text" ? (
          <>
            <View style={{ marginTop: 12 }}>
              {smallLabel("Transcript or article")}
              <TextInput
                value={transcript}
                onChangeText={(t) => {
                  setTranscript(t);
                  setBoundPostId(null);
                }}
                maxLength={30000}
                multiline
                placeholder="Paste the actual content. Optional [00:12] timestamps, SRT, and VTT are supported."
                placeholderTextColor={c.muted}
                style={[field, { minHeight: 180, maxHeight: 320, textAlignVertical: "top", fontSize: 13.5, lineHeight: 20 }]}
              />
            </View>
            <Pressable onPress={() => void importTranscript()} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
              <Upload size={14} color={c.value} />
              <T v="small" color={c.value}>Import .txt, .srt, or .vtt</T>
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
              <Switch value={complete} onValueChange={setComplete} trackColor={{ true: c.value, false: c.line2 }} thumbColor="#fff" />
              <T v="small" color={c.body}>This is the complete content</T>
            </View>
          </>
        ) : (
          <View style={{ marginTop: 12 }}>
            {smallLabel("Video URL")}
            <TextInput
              value={url}
              onChangeText={(t) => {
                setUrl(t);
                setBoundPostId(null);
              }}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https://www.youtube.com/watch?v=…"
              placeholderTextColor={c.muted}
              style={field}
            />
            <T v="tiny" color={c.muted} style={{ marginTop: 8 }}>
              Reviews every segment of the available English captions. Caption fetching runs in the desktop video worker; if it isn’t reachable, paste or import a transcript instead.
            </T>
          </View>
        )}
        <Button
          title={submitting ? "Starting analysis" : "Inspect this content"}
          icon={submitting ? undefined : <ScanLine size={16} color={c.paper} />}
          iconRight={<ArrowRight size={16} color={c.paper} />}
          loading={submitting}
          disabled={disabled}
          onPress={() => void analyze()}
          size="lg"
          full
          style={{ marginTop: 16 }}
        />
        <T v="tiny" color={c.muted} style={{ marginTop: 8 }}>Video upload uses the trained classifier on the desktop app and isn’t available on the phone.</T>
      </Panel>

      <Panel style={{ marginTop: 14 }}>
        <Heading Icon={Sparkles}>Three stories to try</Heading>
        <T v="tiny" color={c.muted} style={{ marginTop: -4, marginBottom: 10 }}>Original demo scripts. Actual model analyses.</T>
        <View style={{ gap: 6 }}>
          {LENS_DEMOS.map((demo, i) => {
            const tone = i === 0 ? [c.emberSoft, c.ember] : i === 1 ? [c.valueSoft, c.value] : [c.ochreSoft, c.ochre];
            return (
              <Pressable
                key={demo.id}
                onPress={() => {
                  setMode("text");
                  setTitle(demo.title);
                  setTranscript(demo.transcript);
                  setJob(null);
                  setBoundPostId(null);
                  setComplete(true);
                }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 8 }}
              >
                <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: tone[0] }}>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: tone[1] }}>0{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <T v="small" weight="semi" color={c.ink}>{demo.name}</T>
                  <T v="tiny" color={c.muted}>{demo.category}</T>
                </View>
                <ArrowRight size={14} color={c.muted} />
              </Pressable>
            );
          })}
        </View>
      </Panel>

      {history.length ? (
        <Panel style={{ marginTop: 14 }}>
          <Heading Icon={History}>Recent inspections</Heading>
          {history.slice(0, 5).map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                void api<{ job: LensJob }>(`lens/jobs/${item.id}`)
                  .then((r) => {
                    setJob(r.job);
                    segmentY.current.clear();
                    setFeedbackValue(null);
                    setLabel("");
                    setNote("");
                    setSelected(null);
                  })
                  .catch((e: Error) => setError(e.message));
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line }}
            >
              <T v="small" color={c.body} numberOfLines={1} style={{ flex: 1 }}>{item.title}</T>
              <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: item.status === "complete" ? c.value : c.muted }}>{item.status === "complete" ? "Ready" : item.status}</Text>
            </Pressable>
          ))}
        </Panel>
      ) : null}

      <View style={{ marginTop: 22, gap: 14 }}>
        {!job ? (
          <Card style={{ alignItems: "center", paddingVertical: 28 }}>
            <ScanLine size={30} color={c.value} />
            <T v="title" center style={{ marginTop: 12, fontSize: 21 }}>A flag should come with something you can inspect.</T>
            <T v="small" color={c.body} center style={{ marginTop: 8 }}>Paste a transcript. Lens will show its reasoning, the source passages, and what readers actually thought.</T>
          </Card>
        ) : null}

        {job && running ? (
          <Panel>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ flex: 1, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase", color: c.muted }}>Model inspection</Text>
              <Clock3 size={12} color={c.muted} />
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted, marginLeft: 4 }}>{elapsed}s</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 12, marginTop: 14 }}>
              <ActivityIndicator color={c.value} />
              <View style={{ flex: 1 }}>
                <T v="heading" style={{ fontSize: 17 }}>{job.stage}</T>
                <T v="small" color={c.body} style={{ marginTop: 4 }}>The model is reading the supplied content. Quotations are checked against the original text before they appear here.</T>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              {["Content", "Model signals", "Source evidence", "Reader verdict"].map((name, i) => (
                <View key={name} style={{ flex: 1 }}>
                  <View style={{ height: 4, borderRadius: 2, marginBottom: 6, backgroundColor: i === 0 ? c.value : i === 1 ? c.value + "66" : c.line }} />
                  <T v="tiny" color={c.muted}>{name}</T>
                </View>
              ))}
            </View>
          </Panel>
        ) : null}

        {job?.status === "failed" ? (
          <Panel style={{ borderColor: c.ember + "40", backgroundColor: c.emberSoft + "59" }}>
            <T v="heading" style={{ fontSize: 17 }}>This inspection needs attention.</T>
            <T v="small" color={c.body} style={{ marginTop: 6 }}>{job.error}</T>
            {job.source !== "video" ? (
              <Button
                variant="outline"
                title="Retry analysis"
                onPress={() => {
                  void api<{ job: LensJob }>(`lens/jobs/${job.id}/retry`, "POST", {})
                    .then((r) => setJob(r.job))
                    .catch((e: Error) => setError(e.message));
                }}
                style={{ marginTop: 12, alignSelf: "flex-start" }}
              />
            ) : null}
          </Panel>
        ) : null}

        {job && report ? (
          <>
            {report.quality ? (
              <View
                style={{
                  borderRadius: 20,
                  borderWidth: 1,
                  padding: 16,
                  borderColor: (report.quality.outcome === "allow" ? c.value : report.quality.outcome === "flag" ? c.ember : c.ochre) + "33",
                  backgroundColor: report.quality.outcome === "allow" ? c.valueSoft : report.quality.outcome === "flag" ? c.emberSoft : c.ochreSoft,
                }}
              >
                <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase", color: c.muted }}>Distribution recommendation · {report.quality.policy}</Text>
                <T v="title" style={{ marginTop: 6, fontSize: 20 }}>
                  {report.quality.outcome === "allow" ? "No supported tactic found" : report.quality.outcome === "flag" ? "Attention-manipulation evidence found" : "Human context review needed"}
                </T>
                {report.quality.reasons.map((r) => (
                  <T key={r} v="small" color={c.body} style={{ marginTop: 6 }}>{r}</T>
                ))}
                {report.quality.limitations.map((r) => (
                  <T key={r} v="tiny" color={c.muted} style={{ marginTop: 6 }}>{r}</T>
                ))}
              </View>
            ) : null}

            <Panel>
              <Heading
                Icon={ShieldCheck}
                right={
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <T v="tiny" color={c.muted}>{report.cached ? "Earlier run · cached" : "Live model run"}</T>
                    <Pressable onPress={() => void Share.share({ title: `compound-lens-${job.id}.json`, message: JSON.stringify(job, null, 2) })} accessibilityLabel="Share evidence report" hitSlop={8}>
                      <Share2 size={16} color={c.muted} />
                    </Pressable>
                  </View>
                }
              >
                Evidence report
              </Heading>
              <View style={{ alignItems: "center", marginVertical: 8 }}>
                <ProgressRing value={report.modelRisk} size={150} stroke={10} color={riskColor(report.modelRisk)}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 46, color: c.ink, letterSpacing: -2 }}>{percent(report.modelRisk)}</Text>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: c.muted }}>signal estimate</Text>
                </ProgressRing>
              </View>
              {(() => {
                const a = report.assessment;
                const [bg, fg, text] =
                  a === "review_suggested" ? [c.emberSoft, c.ember, "Manipulation signals found"] : a === "likely_worthwhile" ? [c.valueSoft, c.value, "No strong manipulation signal"] : [c.ochreSoft, c.ochre, "Context or review would help"];
                return (
                  <View style={{ alignSelf: "flex-start", borderRadius: 999, backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 }}>
                    <T v="tiny" weight="medium" color={fg}>{text}</T>
                  </View>
                );
              })()}
              <T v="title" style={{ marginTop: 10, fontSize: 20 }}>{job.title}</T>
              <T v="small" color={c.body} style={{ marginTop: 6 }}>{report.semantic.summary}</T>
              <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted, marginTop: 8 }}>
                {report.coverage} · {new Date(report.computedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </Text>
              {report.scopeNote ? <T v="tiny" color={c.ochre} style={{ marginTop: 6 }}>{report.scopeNote}</T> : null}
              <View style={{ gap: 10, marginTop: 14 }}>
                <View style={{ borderRadius: 14, backgroundColor: c.paper2, padding: 12 }}>
                  {smallLabel("The promise")}
                  <T v="serif" style={{ fontSize: 15.5, lineHeight: 22 }}>{report.semantic.promise}</T>
                </View>
                <View style={{ borderRadius: 14, backgroundColor: c.paper2, padding: 12 }}>
                  {smallLabel("The payoff")}
                  <T v="serif" style={{ fontSize: 15.5, lineHeight: 22 }}>{report.semantic.payoff}</T>
                </View>
              </View>
            </Panel>

            <View style={{ flexDirection: "row", gap: 10 }}>
              {[
                { Icon: FileText, title: "Transcript reviewer", value: `${percent(report.semantic.risk)}/100`, sub: report.semantic.model },
                { Icon: Users, title: "Community", value: String(job.community.n), sub: `reader${job.community.n === 1 ? "" : "s"} · ${job.community.quorum} needed` },
                ...(report.video ? [{ Icon: Layers3, title: "Video model", value: `${percent(report.video.probability)}/100`, sub: `${report.video.folds.length} folds · ${report.video.frames} frames` }] : []),
              ].map(({ Icon, title: name, value, sub }) => (
                <Panel key={name} style={{ flex: 1, padding: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <Icon size={12} color={c.muted} />
                    <T v="tiny" color={c.muted} numberOfLines={1}>{name}</T>
                  </View>
                  <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.ink, marginTop: 6 }}>{value}</Text>
                  <T v="tiny" color={c.muted} numberOfLines={2}>{sub}</T>
                </Panel>
              ))}
            </View>

            <Panel>
              <Heading right={<T v="tiny" color={c.muted}>Signal strength</T>}>What the model noticed</Heading>
              <View style={{ gap: 10 }}>
                {LENS_SIGNALS.map((signal) => {
                  const v = report.semantic.signals[signal];
                  return (
                    <View key={signal} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <T v="tiny" color={c.body} style={{ width: 120 }}>{SIGNAL_NAMES[signal]}</T>
                      <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: c.paper2, overflow: "hidden" }}>
                        <View style={{ width: `${percent(v)}%`, height: 7, borderRadius: 4, backgroundColor: v >= 0.6 ? c.ember : v >= 0.3 ? c.ochre : c.value }} />
                      </View>
                      <Text style={{ width: 26, textAlign: "right", fontFamily: fonts.mono, fontSize: 11, color: c.muted }}>{percent(v)}</Text>
                    </View>
                  );
                })}
              </View>
            </Panel>

            <Panel>
              <Heading Icon={CheckCircle2}>Verified source quotations</Heading>
              {report.semantic.review ? (
                <View style={{ borderRadius: 14, backgroundColor: c.paper2, padding: 12, marginBottom: 10, gap: 4 }}>
                  {smallLabel("Contextual evidence check")}
                  {report.semantic.review.promiseDelivery ? <T v="tiny" weight="medium" color={c.ink}>Audience promise: {report.semantic.review.promiseDelivery.replaceAll("_", " ")}.</T> : null}
                  <T v="tiny" color={c.body}>{report.semantic.review.explanation}</T>
                  {report.semantic.review.rejectedSignals.length ? (
                    <T v="tiny" color={c.muted}>Unsupported candidates removed: {report.semantic.review.rejectedSignals.map((key) => SIGNAL_NAMES[key]).join(", ")}.</T>
                  ) : null}
                </View>
              ) : null}
              {report.semantic.evidence.length ? (
                <View style={{ gap: 8 }}>
                  {report.semantic.evidence.map((e, i) => (
                    <Pressable key={i} onPress={() => focusSegment(e.segmentId)} style={{ borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 12 }}>
                      <T v="tiny" weight="semi" color={c.ember}>{SIGNAL_NAMES[e.signal]}</T>
                      <T v="serif" style={{ fontSize: 15, lineHeight: 21, marginTop: 4 }}>“{e.quote}”</T>
                      <T v="tiny" color={c.body} style={{ marginTop: 4 }}>{e.explanation}</T>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 }}>
                        <T v="tiny" color={c.value}>Show source passage</T>
                        <ArrowRight size={11} color={c.value} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <T v="small" color={c.body}>No suspicious quotation survived source verification. Useful entertainment and substantive content can have a low manipulation signal.</T>
              )}
            </Panel>

            <Panel>
              <Heading Icon={AudioLines} right={<T v="tiny" color={c.muted}>{job.transcript.length} passages</T>}>Source transcript</Heading>
              <ScrollView ref={transcriptScroll} nestedScrollEnabled style={{ maxHeight: 380 }}>
                {job.transcript.map((segment) => (
                  <Segment key={segment.id} segment={segment} job={job} selected={selected} onLayoutY={(y) => segmentY.current.set(segment.id, y)} />
                ))}
              </ScrollView>
            </Panel>

            {report.video ? (
              <Panel>
                <Heading Icon={Layers3}>Inside the trained fusion model</Heading>
                <T v="tiny" color={c.muted}>Real upstream checkpoint outputs. Modality gates show how the network combined inputs.</T>
                <View style={{ gap: 8, marginTop: 10 }}>
                  {["Visual frames", "Audio features", "Transcript features"].map((name, i) => (
                    <View key={name}>
                      <View style={{ flexDirection: "row" }}>
                        <T v="tiny" color={c.body} style={{ flex: 1 }}>{name}</T>
                        <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted }}>{percent(report.video!.modalityWeights[i] ?? 0)}%</Text>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.paper2, marginTop: 4, overflow: "hidden" }}>
                        <View style={{ height: 6, width: `${percent(report.video!.modalityWeights[i] ?? 0)}%`, backgroundColor: i === 0 ? c.slate : i === 1 ? c.ochre : c.value }} />
                      </View>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 70, marginTop: 14 }}>
                  {report.video.frameScores.map((score, i) => (
                    <View key={i} style={{ flex: 1, height: `${Math.max(5, percent(score))}%`, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: score > 0.6 ? c.ember + "CC" : c.value + "B3" }} />
                  ))}
                </View>
                <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: c.muted, marginTop: 8 }}>
                  {report.video.checkpoint} · {report.video.modelVersion} · {Math.round(report.video.timings.total)}s inference
                </Text>
              </Panel>
            ) : null}

            <Panel>
              <Heading
                Icon={Users}
                right={
                  <T v="tiny" color={c.muted}>
                    {job.community.verdict === "awaiting_readers"
                      ? "Awaiting readers"
                      : job.community.verdict === "worthwhile"
                        ? "Readers found value"
                        : job.community.verdict === "flagged"
                          ? "Readers support a flag"
                          : "Readers are mixed"}
                  </T>
                }
              >
                Your reflection matters
              </Heading>
              <T v="small" color={c.body}>The model offers an initial estimate. Actual ratings build the community view. A single vote or AI score cannot penalize a creator.</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                {RATING_LABELS.map((r) => {
                  const on = (feedbackValue ?? job.community.myRating) === r.value;
                  return (
                    <Pressable key={r.value} onPress={() => setFeedbackValue(r.value)} accessibilityState={{ selected: on }} style={{ width: "48%", minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: on ? c.value : c.line, backgroundColor: on ? c.valueSoft : "transparent", alignItems: "center", justifyContent: "center", padding: 8 }}>
                      <T v="tiny" weight="medium" color={on ? c.value : c.body} center>{r.label}</T>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ marginTop: 12 }}>
                <Disclosure label="Optional correction for model learning">
                  <T v="tiny" color={c.body}>Submitting a training label lets a moderator review this content for a future classifier version. Ordinary taste ratings are kept separate from manipulation labels.</T>
                  <View style={{ marginTop: 10 }}>
                    <Segmented<"" | "0" | "1">
                      options={[
                        { value: "", label: "No label" },
                        { value: "0", label: "Value" },
                        { value: "1", label: "Bait" },
                      ]}
                      value={label}
                      onChange={setLabel}
                    />
                  </View>
                  <TextInput value={note} onChangeText={setNote} maxLength={1000} multiline placeholder="What should the model learn from this example?" placeholderTextColor={c.muted} style={[field, { marginTop: 10, minHeight: 60, textAlignVertical: "top" }]} />
                </Disclosure>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
                <T v="tiny" color={c.muted} style={{ flex: 1 }}>{job.community.myRating !== null ? "Your saved rating is included above." : "One independent rating per account and content."}</T>
                <Button size="sm" title="Save reflection" loading={saving} disabled={saving || feedbackValue === null} onPress={() => void saveFeedback()} />
              </View>
              {job.community.n > 0 ? (
                <View style={{ marginTop: 14 }}>
                  <View style={{ flexDirection: "row" }}>
                    <T v="tiny" color={c.body} style={{ flex: 1 }}>Community worth-it estimate</T>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted }}>
                      {percent(job.community.lower)}–{percent(job.community.upper)}%
                    </Text>
                  </View>
                  <View style={{ height: 10, borderRadius: 5, backgroundColor: c.paper2, marginTop: 6 }}>
                    <View style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 5, left: `${percent(job.community.lower)}%`, width: `${percent(job.community.upper - job.community.lower)}%`, backgroundColor: c.value + "59" }} />
                    <View style={{ position: "absolute", top: 1, width: 8, height: 8, marginLeft: -4, borderRadius: 4, left: `${percent(job.community.mean)}%`, backgroundColor: c.ink }} />
                  </View>
                </View>
              ) : null}
            </Panel>

            {report.classifier ? (
              <Panel style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Brain size={18} color={c.slate} />
                <View style={{ flex: 1 }}>
                  <T v="tiny" weight="semi" color={c.ink}>Learned classifier · version {report.classifier.version}</T>
                  <T v="tiny" color={c.muted}>
                    {report.classifier.curatedCount} starter labels + {report.classifier.reviewedCount} reviewed community examples
                  </T>
                </View>
                <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.ink }}>{percent(report.classifier.probability)}/100</Text>
              </Panel>
            ) : null}

            <Panel style={{ backgroundColor: c.paper2, borderColor: c.paper2 }}>
              {smallLabel("Keep the context in view")}
              {[
                ...report.semantic.uncertainty,
                ...(report.classifierNote ? [report.classifierNote] : []),
                ...(report.video?.warnings ?? []),
                "Scores are prototype model estimates. They do not establish harm, addiction, or factual truth. Entertainment is welcome.",
              ].map((text, i) => (
                <T key={i} v="tiny" color={c.body} style={{ marginTop: 4 }}>• {text}</T>
              ))}
              <Pressable onPress={() => void Linking.openURL(report.semantic.model.startsWith("groq/") ? "https://console.groq.com/docs" : "https://github.com/ollama/ollama")} style={{ marginTop: 10 }}>
                <T v="tiny" color={c.value}>Transcript runtime: {report.semantic.model.startsWith("groq/") ? "Groq" : "Ollama"} →</T>
              </Pressable>
            </Panel>
          </>
        ) : null}

        {user?.role === "admin" ? (
          <Panel>
            <Pressable onPress={() => setStudio(!studio)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <FlaskConical size={15} color={c.slate} />
              <T v="heading" style={{ flex: 1, fontSize: 16 }}>Learning studio</T>
              <ChevronDown size={16} color={c.muted} style={{ transform: [{ rotate: studio ? "180deg" : "0deg" }] }} />
            </Pressable>
            {studio ? (
              <View style={{ marginTop: 12, gap: 12 }}>
                <T v="tiny" color={c.body}>
                  Fit a real classifier head on frozen local embeddings. The starter set has 40 original labelled scripts. Only reviewed community corrections join the training set; votes alone do not retrain model weights.
                </T>
                <T v="tiny" color={c.muted}>
                  {status?.classifier
                    ? `Active version ${status.classifier.version} · ${status.classifier.curatedCount} starter + ${status.classifier.reviewedCount} reviewed examples`
                    : "No learned head trained yet"}
                </T>
                <Button
                  size="sm"
                  title="Train next version"
                  icon={<Brain size={14} color={c.paper} />}
                  loading={!!training && ["queued", "running"].includes(training.status)}
                  disabled={!!training && ["queued", "running"].includes(training.status)}
                  onPress={() => void train()}
                  style={{ alignSelf: "flex-start" }}
                />
                {training ? (
                  <View style={{ borderRadius: 12, padding: 10, backgroundColor: training.status === "failed" ? c.emberSoft : c.valueSoft }}>
                    <T v="tiny" color={training.status === "failed" ? c.ember : c.value}>
                      {training.error ?? training.stage}
                      {training.result ? ` · Version ${training.result.version} saved` : ""}
                    </T>
                  </View>
                ) : null}
                {reviews.length ? (
                  <View style={{ gap: 8 }}>
                    {smallLabel("Community corrections")}
                    {reviews.map((r) => (
                      <View key={`${r.user_id}-${r.content_hash}`} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.line, padding: 10 }}>
                        <T v="small" weight="medium" color={c.ink}>{r.title}</T>
                        <T v="tiny" color={c.muted}>
                          @{r.handle} · {r.label === 1 ? "Manipulative bait" : "Worthwhile content"}
                          {r.reviewed ? " · reviewed" : " · awaiting review"}
                        </T>
                        {r.note ? <T v="tiny" color={c.body} style={{ marginTop: 4 }}>{r.note}</T> : null}
                        <Pressable
                          onPress={() => {
                            void api("lens/feedback/review", "POST", { userId: r.user_id, contentHash: r.content_hash, approved: !r.reviewed })
                              .then(() => setReviews((all) => all.map((item) => (item.user_id === r.user_id && item.content_hash === r.content_hash ? { ...item, reviewed: !item.reviewed } : item))))
                              .catch((e: Error) => setError(e.message));
                          }}
                          style={{ marginTop: 6 }}
                        >
                          <T v="tiny" weight="medium" color={c.value}>{r.reviewed ? "Exclude from training" : "Approve training label"}</T>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
                <T v="tiny" color={c.muted}>A trained version is a small demo model, not a validated general-purpose detector. Reinspect content to use a new classifier version.</T>
              </View>
            ) : null}
          </Panel>
        ) : null}
      </View>

      <T v="tiny" color={c.muted} center style={{ marginTop: 26 }}>Meaningful content can teach, entertain, move you, or make you laugh.</T>
    </Screen>
  );
}

