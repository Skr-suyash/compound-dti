import { router, useFocusEffect } from "expo-router";
import { Bookmark, ChevronLeft, ChevronRight, ExternalLink, Pause, Play, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Linking, PanResponder, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { topicName } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Media, Post } from "@/lib/types";
import { useTheme } from "@m/theme";
import { canPlayClip, ClipVideo } from "@m/ui/clip-video";
import { Button, IconButton, T } from "@m/ui/core";
import { SparkBackdrop, SPARK_THEMES } from "@m/ui/media";
import { FinishSessionButton, markActivity, SessionPlanner, useSessionClock } from "@m/ui/session";
import { Sheet, ValueReflection } from "@m/ui/social";
import { SceneView } from "@m/ui/spark";
import { flushSessionClock, localSessionClock } from "@/lib/session-clock";
import { toast } from "@m/ui/toast";

function isSample(post: Post) {
  return post.isSeed === true && post.id.startsWith("clip-preview-");
}

function eligible(post: Post) {
  if (post.status !== "screened" || post.quality?.outcome !== "allow" || post.verdict === "junk" || post.verdict === "stopped") return false;
  if (post.media?.kind === "spark") return post.media.scenes.length > 0;
  return post.media?.kind === "clip" && canPlayClip(post.media.src) && (post.isSeed || post.quality.humanReviewed);
}

function SparkClip({ media, onOpen }: { media: Extract<Media, { kind: "spark" }>; onOpen: () => void }) {
  const [scene, setScene] = useState<number | null>(null);
  const theme = SPARK_THEMES[media.theme];
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SparkBackdrop theme={media.theme} />
      {scene === null ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 10 }}>
          <Button title="Open Spark" onPress={() => { setScene(0); onOpen(); }} />
          <T v="small" color={theme.fg}>{media.scenes.length} scenes, at your pace</T>
        </View>
      ) : (
        <>
          <View style={{ flex: 1, justifyContent: "center", overflow: "hidden" }}>
            <SceneView scene={media.scenes[scene]!} theme={media.theme} scale={0.8} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 10 }}>
            <IconButton label="Previous scene" onPress={() => setScene(Math.max(0, scene - 1))}>
              <ChevronLeft size={20} color={theme.fg} />
            </IconButton>
            <T v="tiny" color={theme.fg}>{scene + 1} / {media.scenes.length}</T>
            <IconButton label="Next scene" onPress={() => setScene(Math.min(media.scenes.length - 1, scene + 1))}>
              <ChevronRight size={20} color={theme.fg} />
            </IconButton>
          </View>
        </>
      )}
    </View>
  );
}

function ClipCard({ post, canPlay, move }: { post: Post; canPlay: boolean; move: (step: number) => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const saved = useStore((s) => s.saved.includes(post.id));
  const [opened, setOpened] = useState(false);
  const [reflecting, setReflecting] = useState(false);
  const open = useCallback(() => {
    markActivity();
    setOpened(true);
    void useStore.getState().openPost(post.id);
  }, [post.id]);
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.4,
    onPanResponderRelease: (_, { dy }) => {
      if (Math.abs(dy) >= 45) move(dy < 0 ? 1 : -1);
    },
  }), [move]);
  const media = post.media;
  return (
    <View {...swipe.panHandlers} style={{ flex: 1, backgroundColor: "#101d18", overflow: "hidden" }}>
      <View style={{ flex: 1, backgroundColor: "#101d18" }}>
        {media?.kind === "spark" && <SparkClip media={media} onOpen={open} />}
        {media?.kind === "clip" && canPlay && !reflecting && <ClipVideo src={media.src} title={post.title} onOpen={open} />}
      </View>
      <View pointerEvents="box-none" style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 14) + 12 }}>
        <View style={{ alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 17, backgroundColor: "#101d18dd", gap: 6 }}>
          <T v="tiny" color="#63d3b0">{media?.kind === "spark" ? "Spark" : "Short video"} · {topicName(post.topic)}</T>
          <T v="heading" color="#ffffff" numberOfLines={2}>{post.title}</T>
        <View style={{ flexDirection: "row", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
          <Button
            title={saved ? "Saved" : "Save"} variant="soft" size="sm"
            icon={<Bookmark size={14} color={c.value} fill={saved ? c.value : "none"} />}
            onPress={() => void useStore.getState().toggleSave(post.id)}
          />
          {isSample(post) && post.url?.startsWith("https://images.nasa.gov/") && (
            <Button title="NASA source" size="sm" variant="ghost" icon={<ExternalLink size={13} color={c.muted} />}
              onPress={() => { if (post.url) void Linking.openURL(post.url).catch(() => {}); }} />
          )}
          {opened && <Button title="Reflect" size="sm" variant="ghost" onPress={() => setReflecting(true)} />}
        </View>
      </View>
      </View>
      {reflecting && (
        <Sheet open onClose={() => setReflecting(false)} title="Was it worth your time?">
          <ValueReflection post={post} onRated={() => setReflecting(false)} />
        </Sheet>
      )}
    </View>
  );
}

function Selection({ clips, canPlay }: { clips: Post[]; canPlay: boolean }) {
  const { c } = useTheme();
  const { session, elapsed } = useSessionClock();
  const [resetting, setResetting] = useState(false);
  const [selected, setSelected] = useState<string | null>();
  const index = Math.max(0, clips.findIndex((clip) => clip.id === selected));
  const active = clips[index];
  const over = !!session && elapsed >= session.budgetMinutes * 60;
  const move = useCallback((step: number) => {
    if (index + step < 0) return;
    markActivity();
    setSelected(clips[index + step]?.id ?? null);
  }, [clips, index]);

  async function resetTimeLimit() {
    if (!session || resetting) return;
    const account = useStore.getState().user;
    if (!account) return;
    setResetting(true);
    const local = localSessionClock(account.id || account.handle, session.id, session.activeSeconds);
    local.pause();
    try {
      await flushSessionClock();
      await useStore.getState().sessionAction("reset");
      const error = useStore.getState().syncError;
      if (error) {
        local.resume();
        toast({ title: "Could not reset the timer", body: error, tone: "ember" });
      } else {
        local.reset();
        local.resume();
        markActivity();
        toast({ title: "Time limit reset", body: `You have a fresh ${session.budgetMinutes}-minute Clips session.`, tone: "value" });
      }
    } catch {
      local.resume();
      toast({ title: "Could not reset the timer", body: "Check your connection and try again.", tone: "ember" });
    } finally {
      setResetting(false);
    }
  }

  if (!session) return <ScrollView><SessionPlanner /></ScrollView>;
  const message = session.status === "ended" ? "Session finished"
    : over ? "Your time is up"
    : session.status === "paused" ? "Your session is paused"
    : selected === null ? "You’re caught up"
    : !active ? "No clips in this selection" : null;
  if (message) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#101d18", padding: 24, gap: 14 }}>
        <T v="heading" color="#ffffff" accessibilityRole="header">{message}</T>
        {over && <T v="small" color={c.muted}>Playback stopped at your chosen limit.</T>}
        {session.status === "paused" && <T v="small" color={c.muted}>Use Resume above when you’re ready.</T>}
        {over && session.status !== "ended" && <Button title={resetting ? "Resetting…" : "Reset time limit"} variant="accent" loading={resetting} onPress={() => void resetTimeLimit()} />}
        <FinishSessionButton />
        <Button title="Back to Home" variant="outline" onPress={() => router.navigate("/feed")} />
      </View>
    );
  }
  return (
    <>
      <ClipCard key={active.id} post={active} canPlay={canPlay} move={move} />
    </>
  );
}

export default function ClipsScreen() {
  const insets = useSafeAreaInsets();
  const session = useStore((s) => s.session);
  const { elapsed, local } = useSessionClock();
  const posts = useStore((s) => s.posts);
  const [samplesSelected, setSamplesSelected] = useState(true);
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [controlling, setControlling] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    void useStore.getState().refresh();
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => sub.remove();
  }, []);
  const samples = useMemo(() => posts.filter((post) => isSample(post) && eligible(post)).sort((a, b) => a.id.localeCompare(b.id)), [posts]);
  const planned = useMemo(() => {
    const allowed = posts.filter(eligible);
    const plan = (session?.plan ?? []).flatMap(({ postId }) => allowed.filter((post) => post.id === postId));
    const starters = plan.some((post) => post.media?.kind === "clip")
      ? []
      : allowed.filter((post) => post.isSeed && post.media?.kind === "clip" && !isSample(post));
    return [...starters, ...plan];
  }, [posts, session?.plan]);
  const viewingSamples = samples.length > 0 && samplesSelected;
  async function toggleSession() {
    if (!session || session.status === "ended" || controlling) return;
    setControlling(true);
    const wasActive = session.status === "active";
    if (wasActive) local?.pause();
    await flushSessionClock();
    await useStore.getState().sessionAction(wasActive ? "pause" : "resume");
    if (useStore.getState().syncError) toast({ title: "Session control failed", body: useStore.getState().syncError ?? undefined, tone: "ember" });
    if (useStore.getState().session?.status === "active") local?.resume();
    markActivity();
    setControlling(false);
  }
  return (
    <View style={{ flex: 1, backgroundColor: "#101d18" }}>
      <Selection key={`${session?.id ?? "new"}:${viewingSamples}`} clips={viewingSamples ? samples : planned} canPlay={focused && foreground} />
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <View style={{ paddingTop: Math.max(insets.top, 12) + 8, paddingHorizontal: 14, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to home" onPress={() => router.navigate("/feed")} style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#101d18cc" }}>
              <X size={22} color="#ffffff" />
            </Pressable>
            <View style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: "#101d18cc" }}>
              <T v="tiny" color="#ffffff" numberOfLines={1}>{session ? `${session.intention[0]!.toUpperCase()}${session.intention.slice(1)} · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")} / ${session.budgetMinutes}:00` : "Choose a session to start"}</T>
            </View>
            {session && session.status !== "ended" && (
              <Pressable accessibilityRole="button" accessibilityLabel={session.status === "active" ? "Pause session" : "Resume session"} disabled={controlling} onPress={() => void toggleSession()} style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#101d18cc" }}>
                {session.status === "active" ? <Pause size={19} color="#ffffff" /> : <Play size={19} color="#ffffff" />}
              </Pressable>
            )}
          </View>
          {samples.length > 0 && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button size="sm" variant={viewingSamples ? "accent" : "outline"} title="Samples" onPress={() => setSamplesSelected(true)} />
              <Button size="sm" variant={viewingSamples ? "outline" : "accent"} title="Your plan" onPress={() => setSamplesSelected(false)} />
              <View style={{ flex: 1 }} />
              <T v="tiny" color="#ffffff" style={{ alignSelf: "center" }}>Swipe for next</T>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
