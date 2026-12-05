// Replies, quality review and Creator Coach (ports of replies.tsx, quality-review.tsx, creator-coach.tsx).
import { router } from "expo-router";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Leaf, Lightbulb, MessageCircle, Plus, Reply as ReplyIcon, RotateCcw, ShieldCheck, Sparkles } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, type TextInputInstance } from "react-native";
import { api } from "@/lib/api";
import type { CoachContext, CoachDraft } from "@/lib/creator-coach";
import type { LensReport, TranscriptSegment } from "@/lib/lens-types";
import { SIGNAL_NAMES } from "@/lib/lens-types";
import { authorFor, useStore } from "@/lib/store";
import type { Post } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "../theme";
import { Avatar, Button, Chip, Input, Segmented, T } from "./core";
import { toast } from "./toast";

export function Disclosure({ label, children, initial = false, color }: { label: string; children: ReactNode; initial?: boolean; color?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ marginTop: 14 }}>
      <Pressable onPress={() => setOpen(!open)} hitSlop={6}>
        <T v="small" weight="medium" color={color ?? c.value} style={{ fontSize: 12.5 }}>
          {open ? "▾" : "▸"} {label}
        </T>
      </Pressable>
      {open ? <View style={{ marginTop: 8 }}>{children}</View> : null}
    </View>
  );
}

export function Notice({ tone = "ochre", children }: { tone?: "ochre" | "ember" | "value" | "muted"; children: ReactNode }) {
  const { c } = useTheme();
  const map = { ochre: [c.ochreSoft, c.ochre], ember: [c.emberSoft, c.ember], value: [c.valueSoft, c.value], muted: [c.paper2, c.body] } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 12, padding: 12, marginTop: 10 }}>
      <T v="small" color={fg} style={{ fontSize: 12.5 }}>{children}</T>
    </View>
  );
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/* ------------------------------- Replies ------------------------------- */

export function Replies({ post }: { post: Post }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const helpful = useStore((s) => s.helpful);
  const { addReply, toggleHelpful } = useStore.getState();
  const [draft, setDraft] = useState("");
  const [sort, setSort] = useState<"helpful" | "new">("helpful");
  const [submitting, setSubmitting] = useState(false);
  const box = useRef<TextInputInstance>(null);
  const replies = [...post.replies].sort((a, b) => (sort === "helpful" ? b.helpful - a.helpful || b.at - a.at : b.at - a.at));
  const submit = async () => {
    if (!draft.trim() || submitting) return;
    setSubmitting(true);
    await addReply(post.id, draft);
    setSubmitting(false);
    if (useStore.getState().syncError) return;
    setDraft("");
    setSort("new");
    toast({ title: "Reply posted", body: "Readers can mark it helpful.", tone: "ink" });
  };
  return (
    <View style={{ marginTop: 40 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <MessageCircle size={20} color={c.value} />
        <T v="title" style={{ fontSize: 22 }}>Discussion</T>
        <T v="mono" style={{ fontSize: 13 }}>{post.replies.length}</T>
      </View>
      <T v="small" color={c.muted} style={{ marginTop: 4 }}>Ranked by how helpful readers found each reply — not by likes.</T>
      <View style={{ marginTop: 12 }}>
        <Segmented value={sort} onChange={setSort} options={[{ value: "helpful", label: "Most helpful" }, { value: "new", label: "Newest" }]} />
      </View>
      <View style={{ marginTop: 14, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 14, flexDirection: "row", gap: 12 }}>
        {user ? <Avatar name={user.name} tone="value" size={34} /> : null}
        <View style={{ flex: 1 }}>
          <TextInput
            ref={box}
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={600}
            placeholder="Add something useful — a question, an example, or a correction."
            placeholderTextColor={c.muted}
            style={{ minHeight: 48, fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: c.ink, textAlignVertical: "top", paddingTop: 4 }}
          />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
            <T v="mono" style={{ fontSize: 11 }}>{draft.length}/600</T>
            <Button size="sm" title="Reply" onPress={() => void submit()} disabled={!draft.trim() || submitting} loading={submitting} />
          </View>
        </View>
      </View>
      <View style={{ marginTop: 12, gap: 10 }}>
        {replies.map((r) => {
          const a = authorFor(r.authorHandle, user);
          const isAuthor = r.authorHandle === post.authorHandle;
          const mine = r.authorHandle === user?.handle;
          const marked = helpful.includes(r.id);
          return (
            <View key={r.id} style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 14 }}>
              <Pressable onPress={() => router.push(`/u/${a.handle}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                <Avatar name={a.name} tone={a.tone} size={30} />
                <T v="label" style={{ fontSize: 14 }}>{a.name}</T>
                {isAuthor ? <Chip tone="value">Author</Chip> : null}
                <T v="tiny" style={{ fontSize: 12 }}>· {timeAgo(r.at)}</T>
              </Pressable>
              <T v="body" color={c.ink2} style={{ marginTop: 9 }}>{r.body}</T>
              <View style={{ flexDirection: "row", gap: 4, marginTop: 8 }}>
                <Pressable
                  disabled={mine}
                  onPress={() => toggleHelpful(post.id, r.id)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, borderRadius: 999, paddingHorizontal: 12, backgroundColor: marked ? c.valueSoft : "transparent", opacity: mine ? 0.5 : 1 }}
                >
                  <Lightbulb size={14} color={marked ? c.value : c.body} fill={marked ? c.value : "none"} />
                  <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: marked ? c.value : c.body }}>Helpful{r.helpful ? ` · ${r.helpful}` : ""}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setDraft((d) => (d.startsWith(`@${a.handle}`) ? d : `@${a.handle} ${d}`));
                    box.current?.focus();
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, borderRadius: 999, paddingHorizontal: 12 }}
                >
                  <ReplyIcon size={14} color={c.body} />
                  <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: c.body }}>Reply</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
      {replies.length === 0 ? <T v="small" center color={c.muted} style={{ marginTop: 18 }}>No replies yet. Start a useful discussion.</T> : null}
    </View>
  );
}

/* --------------------------- Quality review --------------------------- */

export function QualityBadge({ post }: { post: Post }) {
  const { c } = useTheme();
  if (post.isSeed) return null;
  const q = post.quality;
  const ok = q?.outcome === "allow";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: ok ? c.valueSoft : c.ochreSoft }}>
      <ShieldCheck size={12} color={ok ? c.value : c.ochre} />
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 10.5, color: ok ? c.value : c.ochre }}>
        {q?.humanReviewed ? "Human review" : ok ? "Lens reviewed" : q?.outcome === "flag" ? "Attention tactic flagged" : q?.outcome === "review" ? "Needs context" : "Quality check pending"}
      </Text>
    </View>
  );
}

interface Detail {
  quality: Post["quality"];
  job: { id: string; status: string; stage: string; error: string | null; report: LensReport | null; transcript: TranscriptSegment[] } | null;
  appeals: { id: string; explanation: string; status: string; decision_reason: string | null }[];
}

export function QualityReview({ post }: { post: Post }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [moderatorReason, setModeratorReason] = useState("");
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body);
  const q = post.quality;
  const own = user?.handle === post.authorHandle;
  const admin = user?.role === "admin";
  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const d = await api<Detail>(`posts/${post.id}/quality`);
        if (!stopped) {
          setDetail(d);
          if (d.quality?.outcome !== q?.outcome) void useStore.getState().refresh();
        }
      } catch (e) {
        if (!stopped) setError(errorText(e, "Review unavailable."));
      }
    }
    void load();
    const timer = q?.outcome === "pending" ? setInterval(() => void load(), 2500) : null;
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
      setError(errorText(e, "Request failed."));
    } finally {
      setBusy(false);
    }
  }
  if (!own && !admin) return null;
  const report = detail?.job?.report;
  const decision = report?.quality;
  return (
    <View style={{ borderRadius: 24, borderWidth: 1, borderColor: c.value + "33", backgroundColor: c.card, padding: 18 }}>
      <T v="eyebrow" color={c.value}>Quality before distribution</T>
      <T v="title" style={{ fontSize: 22, marginTop: 6 }}>
        {q?.outcome === "allow" ? "Ready for a first audience" : q?.outcome === "flag" ? "A promise needs attention" : q?.outcome === "review" ? "Let a person review the context" : "Inspecting the content"}
      </T>
      <View style={{ marginTop: 8 }}>
        <QualityBadge post={post} />
      </View>
      {q?.reason ? <T v="small" style={{ marginTop: 10 }}>{q.reason}</T> : null}
      {q?.outcome === "pending" && detail?.job?.status !== "failed" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, backgroundColor: c.paper2, borderRadius: 12, padding: 12 }}>
          <ActivityIndicator size="small" color={c.value} />
          <T v="small" style={{ flex: 1, fontSize: 12.5 }}>{detail?.job?.stage ?? "Queued for quality review"}. You can leave this screen; the job continues.</T>
        </View>
      ) : null}
      {detail?.job?.error ? <Notice>{detail.job.error}</Notice> : null}
      {decision ? (
        <View style={{ marginTop: 12, backgroundColor: c.paper2, borderRadius: 12, padding: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {decision.outcome === "allow" ? <CheckCircle2 size={16} color={c.value} /> : <AlertTriangle size={16} color={c.ochre} />}
            <T v="label" style={{ fontSize: 12.5, flex: 1 }}>Model recommendation: {decision.outcome === "review" ? "human review" : decision.outcome}</T>
          </View>
          {decision.reasons.map((r) => (
            <T key={r} v="small" style={{ marginTop: 6, fontSize: 12.5 }}>{r}</T>
          ))}
          {decision.limitations.map((r) => (
            <T key={r} v="tiny" style={{ marginTop: 6 }}>{r}</T>
          ))}
          {report?.scopeNote ? <T v="tiny" style={{ marginTop: 8 }}>{report.coverage}. {report.scopeNote}</T> : null}
        </View>
      ) : null}
      {report ? (
        <Disclosure label="Inspect source evidence and model provenance">
          <T v="tiny">{report.semantic.model} · {report.semantic.engine} · {report.coverage}. Two passes use the same base model; this is not independent validation.</T>
          <View style={{ gap: 8, marginTop: 8 }}>
            {report.semantic.evidence.map((e, i) => (
              <View key={i} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.line, padding: 12 }}>
                <T v="tiny" weight="medium" color={c.ember}>{SIGNAL_NAMES[e.signal]}</T>
                <T v="small" color={c.ink} style={{ marginTop: 6 }}>“{e.quote}”</T>
                <T v="tiny" style={{ marginTop: 6 }}>{e.explanation}</T>
              </View>
            ))}
          </View>
          {report.semantic.review ? <T v="small" style={{ marginTop: 8, fontSize: 12.5 }}>Context pass: {report.semantic.review.explanation}</T> : null}
          <View style={{ marginTop: 8, backgroundColor: c.paper2, borderRadius: 12, padding: 12, gap: 6 }}>
            {detail?.job?.transcript.slice(0, 60).map((s) => (
              <T key={s.id} v="tiny" color={c.body}>
                {s.start !== null ? `${Math.floor(s.start / 60)}:${String(Math.floor(s.start % 60)).padStart(2, "0")} · ` : ""}
                {s.text}
              </T>
            ))}
          </View>
        </Disclosure>
      ) : null}
      {own && post.status !== "removed" ? <CreatorCoach postId={post.id} outcome={q?.outcome} resultRevision={q?.revision} onApplied={() => useStore.getState().refresh()} /> : null}
      {own && q?.outcome !== "allow" && post.status !== "removed" ? (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button size="sm" variant="outline" title="Revise title or content" disabled={busy || q?.outcome === "pending"} onPress={() => setEditing(!editing)} />
            <Button size="sm" variant="ghost" title="Run a fresh inspection" disabled={busy || q?.outcome === "pending"} onPress={() => void change(`posts/${post.id}/quality-check`, "POST", {})} />
          </View>
          {editing ? (
            <View style={{ marginTop: 12, gap: 10 }}>
              <Input accessibilityLabel="Revised title" maxLength={120} value={title} onChangeText={setTitle} />
              <Input accessibilityLabel="Revised content" multiline maxLength={30000} value={body} onChangeText={setBody} style={{ minHeight: 150 }} />
              <Button size="sm" title="Save revision and recheck" disabled={busy} onPress={() => void change(`posts/${post.id}`, "PATCH", { title, body })} />
            </View>
          ) : null}
          {q?.outcome !== "pending" ? (
            <Disclosure label="Missing context or an incorrect flag?" color={c.body}>
              <T v="tiny">Explain the actual payoff, humor, or context. A moderator can review the original evidence. No model flag alone reduces your posting allowance.</T>
              <Input multiline maxLength={2000} value={explanation} onChangeText={setExplanation} placeholder="What should a human reviewer know?" style={{ minHeight: 72, marginTop: 8 }} />
              <View style={{ marginTop: 8, alignItems: "flex-start" }}>
                <Button
                  size="sm"
                  title="Request human review"
                  disabled={busy || explanation.trim().length < 10 || detail?.appeals.some((a) => a.status === "pending")}
                  onPress={() => void change(`posts/${post.id}/appeal`, "POST", { explanation })}
                />
              </View>
            </Disclosure>
          ) : null}
        </View>
      ) : null}
      {detail?.appeals.length ? (
        <View style={{ marginTop: 12, gap: 6 }}>
          {detail.appeals.map((a) => (
            <View key={a.id} style={{ backgroundColor: c.paper2, borderRadius: 12, padding: 12 }}>
              <T v="small" style={{ fontSize: 12.5 }}>
                Review request · {a.status}: {a.explanation}
                {a.decision_reason ? ` — ${a.decision_reason}` : ""}
              </T>
            </View>
          ))}
        </View>
      ) : null}
      {admin ? (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>
          <T v="label" style={{ fontSize: 12.5 }}>Moderator decision</T>
          <Input accessibilityLabel="Moderator decision reason" multiline maxLength={2000} value={moderatorReason} onChangeText={setModeratorReason} placeholder="Explain what the evidence supports and why (10+ characters)." style={{ minHeight: 72, marginTop: 8 }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {(["allow", "review", "flag"] as const).map((outcome) => (
              <Button
                key={outcome}
                size="sm"
                variant={outcome === "allow" ? "accent" : "outline"}
                disabled={busy || moderatorReason.trim().length < 10}
                title={outcome === "allow" ? "Allow distribution" : outcome === "review" ? "Keep in review" : "Uphold flag"}
                onPress={() => void change(`admin/quality/${post.id}`, "PATCH", { outcome, reason: moderatorReason })}
              />
            ))}
          </View>
        </View>
      ) : null}
      {error ? <T v="small" color={c.ember} style={{ marginTop: 12 }} accessibilityRole="alert">{error}</T> : null}
    </View>
  );
}

/* ---------------------------- Creator Coach ---------------------------- */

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
  const { c } = useTheme();
  const [context, setContext] = useState<CoachContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(Boolean(presentationId));
  const [title, setTitle] = useState("");
  const [facts, setFacts] = useState<string[]>(["", "", ""]);
  const [draft, setDraft] = useState<CoachDraft | null>(null);
  const query = postId ? `postId=${encodeURIComponent(postId)}` : `presentationId=${presentationId}`;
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
        if (!stopped) setError(errorText(e, "Coach unavailable."));
      });
    return () => {
      stopped = true;
    };
  }, [query, resultRevision]);
  const applied = Boolean(draft?.appliedRevision && draft.appliedRevision === resultRevision);
  const passed = applied && outcome === "allow";
  if (!presentationId && !draft && ["allow", "pending"].includes(outcome ?? "")) return null;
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
      setError(errorText(e, "Could not prepare a draft."));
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
      setError(errorText(e, "Could not apply the draft."));
    } finally {
      setBusy(false);
    }
  }
  const labels = ["What can someone learn, do, or enjoy?", "A concrete step, example, or detail", "Another detail, limitation, or source", "One more fact"];
  return (
    <View style={{ marginTop: 16, overflow: "hidden", borderRadius: 22, borderWidth: 1, borderColor: c.value + "33", backgroundColor: c.valueSoft + "40" }}>
      <Pressable onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
        <View style={{ width: 40, height: 40, borderRadius: 16, backgroundColor: c.valueSoft, alignItems: "center", justifyContent: "center" }}>
          {passed ? <Check size={20} color={c.value} /> : <Leaf size={20} color={c.value} />}
        </View>
        <View style={{ flex: 1 }}>
          <T v="eyebrow" color={c.value} style={{ fontSize: 10 }}>Creator Coach</T>
          <T v="heading" style={{ marginTop: 2 }}>{passed ? "Payoff added. Review passed." : "Make the payoff real."}</T>
        </View>
        <View style={{ transform: [{ rotate: open ? "45deg" : "0deg" }] }}>
          <Plus size={17} color={c.value} />
        </View>
      </Pressable>
      {open ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.value + "26", padding: 16, paddingTop: 14 }}>
          <T v="small" style={{ fontSize: 12.5 }}>Bring the explanation, steps, joke, or experience you actually want to share. Your new draft keeps the facts you supply, in your own words.</T>
          {error ? <Notice>{error}</Notice> : null}
          {!context && !error ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
              <ActivityIndicator size="small" color={c.muted} />
              <T v="tiny">Opening your private workspace…</T>
            </View>
          ) : null}
          {context && !passed && outcome !== "pending" ? (
            <View style={{ marginTop: 12, gap: 12 }}>
              {sample ? (
                <Pressable
                  onPress={() => {
                    setTitle(sample.title);
                    setFacts([...sample.facts]);
                    setDraft(null);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Sparkles size={16} color={c.value} />
                  <T v="small" weight="medium" color={c.value} style={{ fontSize: 12.5 }}>Use the supplied demonstration facts</T>
                </Pressable>
              ) : null}
              <Input
                label="What are you actually sharing?"
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  setDraft(null);
                }}
                maxLength={120}
                placeholder="A clear title that matches the content"
              />
              <T v="label" weight="medium" style={{ fontSize: 12.5 }}>Add the real details</T>
              {facts.map((fact, index) => (
                <Input
                  key={index}
                  label={labels[Math.min(index, 3)]}
                  accessibilityLabel={`Fact ${index + 1}`}
                  multiline
                  maxLength={2400}
                  value={fact}
                  onChangeText={(t) => {
                    setFacts(facts.map((f, i) => (i === index ? t : f)));
                    setDraft(null);
                  }}
                  style={{ minHeight: 60 }}
                />
              ))}
              {facts.length < 6 ? (
                <Pressable onPress={() => setFacts([...facts, ""])} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Plus size={14} color={c.value} />
                  <T v="tiny" color={c.value}>Add another detail</T>
                </Pressable>
              ) : null}
              <T v="tiny" style={{ fontSize: 10.5 }}>Only include claims you can stand behind. If the method is missing, the Coach cannot invent it for you.</T>
              <View style={{ alignItems: "flex-start" }}>
                <Button
                  size="sm"
                  title="Prepare a factual draft"
                  loading={busy}
                  icon={<Sparkles size={15} color={c.paper} />}
                  disabled={busy || title.trim().length < 3 || !facts.some((f) => f.trim().length >= 5) || facts.some((f) => f.trim() && f.trim().length < 5)}
                  onPress={() => void generate()}
                />
              </View>
            </View>
          ) : null}
          {outcome === "pending" ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
              <ActivityIndicator size="small" color={c.value} />
              <T v="small" color={c.value} style={{ flex: 1, fontSize: 12.5 }}>The revised content is going through the real quality check.</T>
            </View>
          ) : null}
          {draft ? (
            <View style={{ marginTop: 16, gap: 12 }}>
              <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card + "b3", padding: 14 }}>
                <T v="eyebrow" style={{ fontSize: 10, marginBottom: 6 }}>Before</T>
                <T v="label" style={{ fontSize: 12.5 }}>{draft.originalTitle}</T>
                <T v="small" numberOfLines={8} style={{ marginTop: 6, fontSize: 12.5 }}>{draft.originalBody}</T>
              </View>
              <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.value + "33", backgroundColor: c.card, padding: 14 }}>
                <T v="eyebrow" color={c.value} style={{ fontSize: 10, marginBottom: 6 }}>{passed ? "After · real check passed" : "Proposed draft"}</T>
                <T v="label" style={{ fontSize: 12.5 }}>{draft.title}</T>
                <T v="small" style={{ marginTop: 6, fontSize: 12.5 }}>{draft.body}</T>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Check size={14} color={c.value} style={{ marginTop: 2 }} />
                <T v="tiny" style={{ flex: 1, fontSize: 10.5 }}>
                  Every supplied fact is retained verbatim. {draft.model ? "AI suggested the order and coaching notes." : "Facts are kept in their original order."} Approval comes from a separate quality check.
                </T>
              </View>
              {draft.notice ? <Notice>AI guidance couldn’t finish. Your factual draft is still available in the order you supplied.</Notice> : null}
              {draft.guidance.length > 0 ? (
                <Disclosure label="Coaching notes">
                  {draft.guidance.map((note, i) => (
                    <T key={i} v="tiny" color={c.body} style={{ marginTop: 4 }}>• {note}</T>
                  ))}
                </Disclosure>
              ) : null}
              {!draft.appliedAt && outcome !== "pending" ? (
                <View style={{ alignItems: "flex-start" }}>
                  <Button size="sm" title="Use draft & run a real check" loading={busy} icon={<ArrowRight size={15} color={c.paper} />} onPress={() => void apply()} disabled={busy} />
                </View>
              ) : null}
              {draft.appliedAt && !passed && outcome !== "pending" ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <RotateCcw size={13} color={c.body} />
                  <T v="tiny" color={c.body} style={{ flex: 1 }}>A draft was applied. Check the current decision before preparing another revision.</T>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
