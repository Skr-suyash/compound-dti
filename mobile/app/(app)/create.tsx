// Create: note, photo, video, Spark, poll, article or link, with honest pre-publish checks and an on-device draft.
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, BarChart3, Bold, Check, Code, Heading2, ImagePlus, Italic, Link2, List, MessageSquareText, PenLine, Plus, Video, X, Zap } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOPICS, topicName } from "@/lib/seed";
import { quotaFor, useStore } from "@/lib/store";
import type { Media, Post, SparkScene, SparkTheme, TopicId } from "@/lib/types";
import { fonts, useTheme } from "@m/theme";
import { Avatar, Button, T } from "@m/ui/core";
import { pickImage, SparkBuilder, useComposerDraft } from "@m/ui/composer";
import { Markdown } from "@m/ui/domain";
import { StackHeader } from "@m/ui/layout";
import { YouTubePlayer } from "@m/ui/media";
import { QualityReview } from "@m/ui/review";
import { toast } from "@m/ui/toast";

type Kind = Post["type"] | "poll";
type Icon = typeof PenLine;

const KINDS: { id: Kind; label: string; Icon: Icon; hint: string }[] = [
  { id: "note", label: "Note", Icon: MessageSquareText, hint: "A quick thought or win" },
  { id: "image", label: "Photo", Icon: ImagePlus, hint: "A diagram, chart or photo" },
  { id: "video", label: "Video", Icon: Video, hint: "A video worth watching" },
  { id: "spark", label: "Spark", Icon: Zap, hint: "A 30-second lesson" },
  { id: "poll", label: "Poll", Icon: BarChart3, hint: "Ask your circle" },
  { id: "text", label: "Article", Icon: PenLine, hint: "Teach one thing well" },
  { id: "link", label: "Link", Icon: Link2, hint: "Something worth reading" },
];

const TOOLBAR: { Icon: Icon; before: string; after?: string; line?: boolean; label: string }[] = [
  { Icon: Bold, before: "**", label: "Bold" },
  { Icon: Italic, before: "*", label: "Italic" },
  { Icon: Heading2, before: "## ", after: "", line: true, label: "Heading" },
  { Icon: List, before: "- ", after: "", line: true, label: "List" },
  { Icon: Code, before: "`", label: "Code" },
];

function youtubeId(url: string) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}

type DraftState = {
  kind: Kind;
  topic: TopicId;
  title: string;
  url: string;
  body: string;
  image: string | null;
  alt: string;
  pollOptions: string[];
  videoMeta: { channel: string; title: string } | null;
  theme: SparkTheme;
  scenes: SparkScene[];
};

const hasContent = (d: DraftState) => !!(d.title.trim() || d.body.trim() || d.url.trim() || d.image || d.pollOptions.some((o) => o.trim()) || d.scenes.some((s) => s.text.trim()));

function PublishOverlay({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const post = useStore((s) => s.posts.find((p) => p.id === postId));
  useEffect(() => {
    const timer = setInterval(() => void useStore.getState().refresh(), 2500);
    return () => clearInterval(timer);
  }, []);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <T v="heading" style={{ flex: 1 }}>Saved privately for quality review</T>
          <Pressable onPress={onClose} accessibilityLabel="Close review" hitSlop={8}>
            <X size={20} color={c.ink} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 24, gap: 18 }}>
          {post ? <QualityReview key={post.quality?.revision} post={post} /> : <T v="small" color={c.muted}>Loading your post…</T>}
          <Button full title="Continue in Studio" iconRight={<ArrowRight size={16} color={c.paper} />} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

export default function CreateScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind?: string; topic?: string }>();
  const user = useStore((s) => s.user);
  const posts = useStore((s) => s.posts);
  const config = useStore((s) => s.config);
  const createPost = useStore((s) => s.createPost);
  const quota = quotaFor({ posts, user, config });
  const [kind, setKind] = useState<Kind>(KINDS.find((k) => k.id === params.kind)?.id ?? "note");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [topic, setTopic] = useState<TopicId>(TOPICS.some((t) => t.id === params.topic) ? (params.topic as TopicId) : (user?.topics[0] ?? "life"));
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [body, setBody] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [image, setImage] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [videoMeta, setVideoMeta] = useState<{ channel: string; title: string } | null>(null);
  const [theme, setTheme] = useState<SparkTheme>("ink");
  const [scenes, setScenes] = useState<SparkScene[]>([
    { kicker: "", text: "", visual: "none" },
    { kicker: "", text: "", visual: "none" },
    { kicker: "", text: "", visual: "none" },
  ]);
  const [published, setPublished] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });

  const draft = useComposerDraft<DraftState>(user?.id ?? user?.handle ?? "uninitialized", { kind, topic, title, url, body, image, alt, pollOptions, videoMeta, theme, scenes }, hasContent);
  function restoreDraft() {
    const d = draft.recovery?.state;
    if (!d) return;
    setKind(d.kind);
    setTopic(d.topic);
    setTitle(d.title);
    setUrl(d.url);
    setBody(d.body);
    setImage(d.image);
    setAlt(d.alt);
    setPollOptions(d.pollOptions);
    setVideoMeta(d.videoMeta);
    setTheme(d.theme);
    setScenes(d.scenes);
    draft.restored();
  }

  const vid = kind === "video" ? youtubeId(url) : null;
  useEffect(() => {
    if (!vid) return;
    let cancelled = false;
    fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setVideoMeta(d ? { channel: d.author_name, title: d.title } : null))
      .catch(() => !cancelled && setVideoMeta(null));
    return () => {
      cancelled = true;
    };
  }, [vid]);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const shouting = /\b[A-Z]{4,}\b/.test(title) || /!!|🤯|🔥/.test(title);
  const short = kind === "note" || kind === "poll";
  const titleOk = title.trim().length >= 5 && title.length <= 120;
  const bodyShouting = /\b[A-Z]{5,}\b/.test(body) || /!!|🤯/.test(body);
  const checks: { ok: boolean; label: string }[] = short
    ? [{ ok: body.trim().length > 0 && !bodyShouting, label: "Not shouting (no ALL CAPS or !!)" }]
    : [
        { ok: titleOk, label: "Title between 5 and 120 characters" },
        { ok: title.trim().length > 0 && !shouting, label: "Title isn't shouting (no ALL CAPS or 🔥)" },
      ];
  if (kind === "note") checks.push({ ok: body.trim().length >= 20 && body.length <= 500, label: "Between 20 and 500 characters" });
  if (kind === "poll") {
    checks.push({ ok: body.trim().length >= 10, label: "A clear question" });
    checks.push({ ok: pollOptions.filter((o) => o.trim()).length >= 2, label: "At least two options" });
  }
  if (kind === "text") checks.push({ ok: words >= 80, label: "At least 80 words of substance" });
  if (kind === "link") {
    checks.push({ ok: /^https?:\/\/\S+\.\S+/.test(url), label: "A valid link" });
    checks.push({ ok: words >= 20, label: "Your take is at least 20 words" });
  }
  if (kind === "video") {
    checks.push({ ok: !!vid, label: "A valid YouTube link" });
    checks.push({ ok: words >= 20, label: "Why it's worth watching (20+ words)" });
  }
  if (kind === "image") {
    checks.push({ ok: !!image, label: "An image uploaded" });
    checks.push({ ok: alt.trim().length >= 5, label: "Alt text describing the image" });
    checks.push({ ok: words >= 10, label: "A caption of at least 10 words" });
  }
  if (kind === "spark") {
    checks.push({ ok: scenes.length >= 2 && scenes.every((s) => s.text.trim()), label: "Every slide has a main line (2+ slides)" });
    checks.push({ ok: words >= 5, label: "A one-line caption" });
  }
  const canPublish = checks.every((x) => x.ok) && quota.left > 0 && draft.ready && !draft.recovery;

  const wrap = (before: string, after = before, linePrefix = false) => {
    const { start: a, end: b } = selection;
    const sel = body.slice(a, b) || (linePrefix ? "Heading" : "text");
    const insert = linePrefix ? `\n${before}${sel}\n` : `${before}${sel}${after}`;
    setBody(body.slice(0, a) + insert + body.slice(b));
    const s = a + (linePrefix ? before.length + 1 : before.length);
    setSelection({ start: s, end: s + sel.length });
  };

  const addImage = async () => {
    setPicking(true);
    try {
      const data = await pickImage();
      if (data) setImage(data);
    } catch {
      toast({ title: "That image couldn’t be opened", body: "Try a different photo.", tone: "ember" });
    } finally {
      setPicking(false);
    }
  };

  const publish = async () => {
    if (!canPublish || publishing) return;
    setPublishing(true);
    let media: Media | undefined;
    if (kind === "video" && vid) media = { kind: "youtube", id: vid, channel: videoMeta?.channel ?? "YouTube", title: videoMeta?.title ?? title };
    if (kind === "image" && image) media = { kind: "image", src: image, alt: alt.trim() };
    if (kind === "spark") media = { kind: "spark", theme, scenes: scenes.map((s) => ({ ...s, kicker: s.kicker || undefined })) };
    if (kind === "note" && image) media = { kind: "image", src: image, alt: alt.trim() || "Attached image" };
    if (kind === "poll") media = { kind: "poll", options: pollOptions.filter((o) => o.trim()).map((label) => ({ label: label.trim(), votes: 0 })) };
    const type: Post["type"] = kind === "poll" ? "note" : kind;
    const finalTitle = short ? body.trim().split("\n")[0]!.slice(0, 90) : title;
    const id = await createPost({ type, topic, title: finalTitle, body, url: kind === "link" ? url : undefined, media });
    if (id) {
      await draft.clear().catch(() => {});
      setPublished(id);
    }
    setPublishing(false);
  };

  const bodyPlaceholder: Record<Kind, string> = {
    note: `What did you learn, build or figure out today, ${user?.name.split(" ")[0] ?? ""}?`,
    poll: "Ask a question — e.g. “Which topic should I explain next?”",
    text: "Teach one thing well. Use ## for headings, - for lists, **bold** for emphasis.",
    link: "Why is this worth reading? What will someone get out of it?",
    video: "Why is this video worth someone's time? What should they watch for?",
    image: "Caption: what should people notice in this image?",
    spark: "One-line caption shown under your Spark.",
  };
  const field = { borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.sans, fontSize: 15, color: c.ink } as const;
  const chip = (on: boolean) => ({ height: 34, borderRadius: 999, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", paddingHorizontal: 14, justifyContent: "center" as const });

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <StackHeader title="Create" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 120 }}>
        <T v="eyebrow">Create</T>
        <T v="display" style={{ marginTop: 8, fontSize: 28, lineHeight: 33 }}>
          Make something worth <T v="display" color={c.value} style={{ fontSize: 28, lineHeight: 33 }}>someone’s time.</T>
        </T>

        {draft.recovery ? (
          <View style={{ marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: c.ochre + "55", backgroundColor: c.ochreSoft, padding: 16, gap: 8 }}>
            <T v="body" weight="semi" color={c.ink}>Your unfinished draft is still here.</T>
            <T v="small" color={c.body}>Saved on this device {new Date(draft.recovery.savedAt).toLocaleString()}. Restore it or start a fresh draft before publishing.</T>
            {draft.error ? <T v="small" color={c.ember}>{draft.error}</T> : null}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <Button size="sm" title="Restore my draft" onPress={restoreDraft} />
              <Button size="sm" variant="ghost" title="Start fresh" onPress={() => void draft.discard()} />
            </View>
          </View>
        ) : (
          <T v="tiny" color={draft.error ? c.ember : c.muted} style={{ marginTop: 10 }}>
            {draft.error ?? (!draft.ready ? "Opening your private draft storage…" : draft.saving ? "Saving your draft on this device…" : draft.savedAt ? "Draft saved on this device. You can come back to it." : "Your draft will save privately on this device as you write.")}
          </T>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 16 }}>
          {KINDS.map(({ id, label, Icon, hint }) => {
            const on = kind === id;
            return (
              <Pressable key={id} onPress={() => setKind(id)} style={{ width: 112, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card, padding: 12 }}>
                <Icon size={20} color={on ? "#3CC7A4" : c.value} />
                <View>
                  <Text style={{ fontFamily: fonts.sansSemi, fontSize: 14, color: on ? c.paper : c.ink }}>{label}</Text>
                  <Text numberOfLines={2} style={{ fontFamily: fonts.sans, fontSize: 11, lineHeight: 14, color: on ? c.paper + "99" : c.muted, marginTop: 2 }}>{hint}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 16 }}>
          {TOPICS.map((t) => (
            <Pressable key={t.id} onPress={() => setTopic(t.id)} style={chip(topic === t.id)}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: topic === t.id ? c.paper : c.body }}>{t.name}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={{ borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16, gap: 14 }}>
          {!short ? (
            <>
              <TextInput
                value={title}
                onChangeText={(t) => setTitle(t.replace(/\n/g, ""))}
                multiline
                maxLength={120}
                placeholder={kind === "spark" ? "Spark title — e.g. “Torque in 30 seconds”" : "A title that tells the truth"}
                placeholderTextColor={c.muted}
                style={{ fontFamily: fonts.displayMedium, fontSize: 24, lineHeight: 30, color: c.ink, padding: 0 }}
              />
              {kind === "link" || kind === "video" ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, ...field, paddingVertical: 0, height: 46 }}>
                  {kind === "video" ? <Video size={16} color={c.muted} /> : <Link2 size={16} color={c.muted} />}
                  <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={kind === "video" ? "Paste a YouTube link" : "https://"} placeholderTextColor={c.muted} style={{ flex: 1, fontFamily: fonts.sans, fontSize: 15, color: c.ink }} />
                </View>
              ) : null}
            </>
          ) : null}

          {kind === "video" && vid ? <YouTubePlayer media={{ kind: "youtube", id: vid, channel: videoMeta?.channel ?? "YouTube", title: videoMeta?.title ?? (title || "Video preview") }} /> : null}

          {kind === "image" ? (
            <View style={{ gap: 10 }}>
              {image ? (
                <View>
                  <Image source={{ uri: image }} accessibilityLabel={alt || "Uploaded image"} resizeMode="contain" style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: c.paper2 }} />
                  <Pressable onPress={() => setImage(null)} accessibilityLabel="Remove image" style={{ position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}>
                    <X size={16} color="#fff" />
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={addImage} disabled={picking} style={{ height: 200, alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, borderWidth: 2, borderStyle: "dashed", borderColor: c.line2, backgroundColor: c.paper }}>
                  <ImagePlus size={26} color={c.muted} />
                  <T v="body" weight="medium" color={c.ink}>{picking ? "Opening…" : "Choose a photo"}</T>
                  <T v="tiny" color={c.muted}>Diagrams, charts, notes, photos — resized automatically</T>
                </Pressable>
              )}
              <TextInput value={alt} onChangeText={setAlt} placeholder="Alt text: describe the image for screen readers" placeholderTextColor={c.muted} style={field} />
            </View>
          ) : null}

          {short ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {user ? <Avatar name={user.name} tone="value" size={40} /> : null}
                <TextInput
                  value={body}
                  onChangeText={(t) => setBody(t.slice(0, 500))}
                  multiline
                  autoFocus
                  placeholder={bodyPlaceholder[kind]}
                  placeholderTextColor={c.muted}
                  style={{ flex: 1, minHeight: kind === "poll" ? 60 : 110, textAlignVertical: "top", fontFamily: fonts.sans, fontSize: 17, lineHeight: 25, color: c.ink, padding: 0, paddingTop: 8 }}
                />
              </View>
              {kind === "poll" ? (
                <View style={{ gap: 8 }}>
                  {pollOptions.map((o, i) => (
                    <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <TextInput value={o} onChangeText={(t) => setPollOptions(pollOptions.map((x, j) => (j === i ? t.slice(0, 40) : x)))} placeholder={`Option ${i + 1}`} placeholderTextColor={c.muted} style={[field, { flex: 1 }]} />
                      {pollOptions.length > 2 ? (
                        <Pressable onPress={() => setPollOptions(pollOptions.filter((_, j) => j !== i))} accessibilityLabel="Remove option" hitSlop={8}>
                          <X size={18} color={c.muted} />
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                  {pollOptions.length < 4 ? (
                    <Pressable onPress={() => setPollOptions([...pollOptions, ""])} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 }}>
                      <Plus size={15} color={c.value} />
                      <T v="small" color={c.value}>Add option</T>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {kind === "note" && image ? (
                <View>
                  <Image source={{ uri: image }} accessibilityLabel={alt || "Attached image"} resizeMode="cover" style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 16 }} />
                  <Pressable onPress={() => setImage(null)} accessibilityLabel="Remove image" style={{ position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}>
                    <X size={16} color="#fff" />
                  </Pressable>
                </View>
              ) : null}
              {kind === "note" ? (
                <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10 }}>
                  <Pressable onPress={addImage} disabled={picking} style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    <ImagePlus size={17} color={c.value} />
                    <T v="small" color={c.value}>{picking ? "Opening…" : "Add photo"}</T>
                  </Pressable>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted }}>{body.length}/500</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {kind === "spark" ? <SparkBuilder theme={theme} setTheme={setTheme} scenes={scenes} setScenes={setScenes} /> : null}

          {kind === "text" ? (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1, flexDirection: "row", gap: 2 }}>
                  {TOOLBAR.map(({ Icon, before, after, line, label }) => (
                    <Pressable key={label} onPress={() => wrap(before, after ?? before, line)} disabled={tab === "preview"} accessibilityLabel={label} style={{ width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", opacity: tab === "preview" ? 0.35 : 1 }}>
                      <Icon size={17} color={c.body} />
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: "row", borderRadius: 10, backgroundColor: c.paper2, padding: 3 }}>
                  {(["write", "preview"] as const).map((t) => (
                    <Pressable key={t} onPress={() => setTab(t)} style={{ borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: tab === t ? c.card : "transparent" }}>
                      <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: tab === t ? c.ink : c.muted, textTransform: "capitalize" }}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {tab === "write" ? (
                <TextInput
                  value={body}
                  onChangeText={setBody}
                  selection={selection}
                  onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
                  multiline
                  placeholder={bodyPlaceholder.text}
                  placeholderTextColor={c.muted}
                  style={{ minHeight: 260, textAlignVertical: "top", fontFamily: fonts.serif, fontSize: 17, lineHeight: 27, color: c.ink, padding: 0 }}
                />
              ) : body.trim() ? (
                <Markdown>{body}</Markdown>
              ) : (
                <T v="small" color={c.muted}>Nothing to preview yet.</T>
              )}
            </View>
          ) : short ? null : (
            <TextInput value={body} onChangeText={setBody} multiline placeholder={bodyPlaceholder[kind]} placeholderTextColor={c.muted} style={[field, { minHeight: kind === "spark" ? 64 : 110, textAlignVertical: "top" }]} />
          )}

          <T v="tiny" color={c.muted}>{kind === "spark" ? `${scenes.length} slides · ~${scenes.length * 4}s` : short ? topicName(topic) : `${words} words`}</T>
        </View>

        <View style={{ marginTop: 18, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T v="eyebrow" style={{ flex: 1 }}>Posts left today</T>
            <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>{quota.left}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {Array.from({ length: quota.limit }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 30, borderRadius: 8, borderWidth: 1, borderStyle: i < quota.used ? "solid" : "dashed", borderColor: i < quota.used ? c.ink : c.line2, backgroundColor: i < quota.used ? c.ink : "transparent" }} />
            ))}
          </View>
          <T v="small" color={c.body}>{quota.left === 0 ? "You've used today's posts. Your limit resets at midnight." : "Posting is free. Every 3 valuable posts adds one more per day."}</T>
        </View>

        <View style={{ marginTop: 14, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18, gap: 10 }}>
          <T v="eyebrow">Before you publish</T>
          {checks.map((x) => (
            <View key={x.label} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: x.ok ? c.value : c.line2, backgroundColor: x.ok ? c.value : "transparent", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                {x.ok ? <Check size={12} color={c.onInk} /> : null}
              </View>
              <T v="small" color={x.ok ? c.ink : c.body} style={{ flex: 1 }}>{x.label}</T>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 14, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18, gap: 12 }}>
          <T v="eyebrow">What happens next</T>
          {[
            ["Screening", "Format, duplicates and topic checks."],
            ["Fair first audience", `~20 ${topicName(topic)} readers see it first.`],
            ["Earned reach", "It climbs only if people say it was worth it."],
          ].map(([t, d], i) => (
            <View key={t} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.paper2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.ink }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <T v="small" weight="semi" color={c.ink}>{t}</T>
                <T v="tiny" color={c.muted}>{d}</T>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.card, paddingHorizontal: 18, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) }}>
        <T v="small" color={c.muted} style={{ flex: 1 }} numberOfLines={1}>
          {checks.filter((x) => x.ok).length}/{checks.length} checks · {quota.left} left today
        </T>
        <Button title="Publish" loading={publishing} disabled={!canPublish || publishing} iconRight={<ArrowRight size={16} color={c.paper} />} onPress={publish} />
      </View>

      {published ? <PublishOverlay postId={published} onClose={() => router.replace(`/studio/${published}`)} /> : null}
    </View>
  );
}
