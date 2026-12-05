// Spark scenes and the full-screen player (port of src/components/spark-player.tsx).
import { router } from "expo-router";
import { Check, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeInLeft, FadeOutUp, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import { topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { SparkScene, SparkTheme, SparkVisual } from "@/lib/types";
import { fonts, useTheme } from "../theme";
import { Avatar } from "./core";
import { SPARK_THEMES, SparkBackdrop } from "./media";
import { FinishSessionButton } from "./session";
import { ValueReflection } from "./social";

const SCENE_MS = 4200;
const APath = Animated.createAnimatedComponent(Path);
const AG = Animated.createAnimatedComponent(G);

function DrawPath({ d, stroke, opacity, width, delay }: { d: string; stroke: string; opacity: number; width: number; delay: number }) {
  const p = useSharedValue(400);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.ease) }));
  }, [delay, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: p.value }));
  return <APath d={d} fill="none" stroke={stroke} strokeOpacity={opacity} strokeWidth={width} strokeLinecap="round" strokeDasharray="400 400" animatedProps={props} />;
}

function Lever({ accent, fg }: { accent: string; fg: string }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withSequence(withTiming(-28, { duration: 1200 }), withTiming(-28, { duration: 1200 }), withTiming(0, { duration: 600 })), -1);
  }, [r]);
  const props = useAnimatedProps(() => ({ rotation: r.value, originX: 23, originY: 70 }));
  return (
    <Svg viewBox="0 0 240 140" width="100%" height={150}>
      <Rect x={18} y={20} width={10} height={100} rx={3} fill={fg} opacity={0.5} />
      <AG animatedProps={props}>
        <Rect x={28} y={62} width={190} height={16} rx={5} fill={fg} opacity={0.9} />
        <Circle cx={205} cy={70} r={6} fill={accent} />
      </AG>
      <SvgText x={120} y={134} textAnchor="middle" fontSize={11} fill={fg} opacity={0.6} fontFamily={fonts.mono}>
        r →
      </SvgText>
    </Svg>
  );
}

function Bar({ v, i, accent, fg, label }: { v: number; i: number; accent: string; fg: string; label: string }) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withDelay(200 + i * 250, withSpring(v * 2, { stiffness: 120, damping: 16 }));
  }, [h, i, v]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 8 }}>
      <Animated.View style={[{ width: "100%", borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: i === 2 ? accent : fg, opacity: i === 2 ? 1 : 0.35 + i * 0.15 }, style]} />
      <Text style={{ fontFamily: fonts.mono, fontSize: 10, textTransform: "uppercase", color: fg, opacity: 0.7 }}>
        {label} {v}%
      </Text>
    </View>
  );
}

function Wave({ i, accent, fg }: { i: number; accent: string; fg: string }) {
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withRepeat(withTiming(-60, { duration: 2200 + i * 1000, easing: Easing.linear }), -1);
  }, [i, x]);
  const props = useAnimatedProps(() => ({ translateX: x.value }));
  return (
    <APath
      d={`M0,55 Q30,${20 + i * 10} 60,55 T120,55 T180,55 T240,55 T300,55`}
      fill="none"
      stroke={i === 0 ? accent : fg}
      strokeOpacity={i === 0 ? 1 : 0.3}
      strokeWidth={i === 0 ? 3.5 : 2}
      animatedProps={props}
    />
  );
}

function Climber({ accent }: { accent: string }) {
  const step = useSharedValue(0);
  useEffect(() => {
    step.value = withRepeat(withSequence(withTiming(0, { duration: 1 }), withTiming(3, { duration: 2400 }), withTiming(3, { duration: 500 })), -1);
  }, [step]);
  const style = useAnimatedStyle(() => {
    const s = Math.round(step.value);
    return { left: `${8 + s * 25}%`, bottom: 32 + s * 24 };
  });
  return <Animated.View style={[{ position: "absolute", width: 16, height: 16, borderRadius: 8, backgroundColor: accent }, style]} />;
}

function Visual({ kind, accent, fg }: { kind: SparkVisual; accent: string; fg: string }) {
  switch (kind) {
    case "lever":
      return <Lever accent={accent} fg={fg} />;
    case "bars":
      return (
        <View style={{ height: 144, flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
          {(
            [
              [55, "Needs"],
              [20, "Wants"],
              [25, "Invest"],
            ] as const
          ).map(([v, l], i) => (
            <Bar key={l} v={v} i={i} label={l} accent={accent} fg={fg} />
          ))}
        </View>
      );
    case "curves":
      return (
        <Svg viewBox="0 0 240 150" width="100%" height={160}>
          {["M10,140 L230,140", "M10,140 C80,110 150,100 230,95", "M10,140 L230,40", "M10,140 C90,120 160,70 230,15", "M10,140 C120,135 170,90 200,5"].map((d, i) => (
            <DrawPath key={d} d={d} stroke={i === 4 ? accent : fg} opacity={i === 4 ? 1 : 0.35 + i * 0.12} width={i === 4 ? 4 : 2.5} delay={i * 180} />
          ))}
        </Svg>
      );
    case "swatches":
      return (
        <View style={{ flexDirection: "row", gap: 12 }}>
          {(
            [
              ["Hard to read", "#c9c9c9", "1.6 : 1 · fails", "#9c3d14"],
              ["Easy to read", "#1c2b3d", "12.6 : 1 · passes", "#0b7a63"],
            ] as const
          ).map(([t, color, sub, subColor], i) => (
            <Animated.View key={t} entering={FadeInDown.delay(i * 250)} style={{ flex: 1, borderRadius: 12, backgroundColor: "white", padding: 12 }}>
              <Text style={{ fontFamily: fonts.sansSemi, fontSize: 15, color }}>{t}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: subColor, marginTop: 4 }}>{sub}</Text>
            </Animated.View>
          ))}
        </View>
      );
    case "waves":
      return (
        <View style={{ overflow: "hidden" }}>
          <Svg viewBox="0 0 240 110" width="100%" height={120}>
            {[0, 1, 2].map((i) => (
              <Wave key={i} i={i} accent={accent} fg={fg} />
            ))}
          </Svg>
        </View>
      );
    case "checklist":
      return (
        <View style={{ gap: 10 }}>
          {["Strong verb", "What you did", "A measurable result"].map((t, i) => (
            <Animated.View key={t} entering={FadeInLeft.delay(250 + i * 350)} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "rgba(255,255,255,0.12)" }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: accent, alignItems: "center", justifyContent: "center" }}>
                <Check size={14} color="#0f1b2a" strokeWidth={3} />
              </View>
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: fg }}>{t}</Text>
            </Animated.View>
          ))}
        </View>
      );
    case "steps":
      return (
        <View style={{ height: 112, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 28 + i * 24, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: fg, opacity: 0.18 + i * 0.12 }} />
          ))}
          <Climber accent={accent} />
        </View>
      );
    default:
      return null;
  }
}

export function SceneView({ scene, theme, scale = 1 }: { scene: SparkScene; theme: SparkTheme; scale?: number }) {
  const t = SPARK_THEMES[theme];
  return (
    <Animated.View entering={FadeInDown.duration(350)} exiting={FadeOutUp.duration(250)} style={{ flex: 1, justifyContent: "center", gap: 22 * scale, paddingHorizontal: 26 * scale }}>
      {scene.kicker ? <Text style={{ fontFamily: fonts.mono, fontSize: 11 * scale, letterSpacing: 1.8, textTransform: "uppercase", color: t.muted }}>{scene.kicker}</Text> : null}
      <Text style={{ fontFamily: fonts.display, fontSize: 30 * scale, lineHeight: 33 * scale, letterSpacing: -0.7, color: t.fg }}>{scene.text}</Text>
      {scene.sub ? <Text style={{ fontFamily: fonts.serifItalic, fontSize: 19 * scale, lineHeight: 26 * scale, color: t.accent }}>{scene.sub}</Text> : null}
      {scene.visual && scene.visual !== "none" ? (
        <View style={{ marginTop: 6 }}>
          <Visual kind={scene.visual} accent={t.accent} fg={t.fg} />
        </View>
      ) : null}
    </Animated.View>
  );
}

export function SparkPlayer({ ids, startId, onClose }: { ids: string[]; startId: string; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const sessionStatus = useStore((s) => s.session?.status);
  const { markWatched } = useStore.getState();
  const [index, setIndex] = useState(Math.max(0, ids.indexOf(startId)));
  const [scene, setScene] = useState(0);
  const [paused, setPaused] = useState(true);
  const [ended, setEnded] = useState(false);
  const started = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const post = posts.find((p) => p.id === ids[index]);
  const scenes = post?.media?.kind === "spark" ? post.media.scenes : [];

  useEffect(() => {
    if (!post) return;
    void useStore.getState().openPost(post.id);
    const timer = setInterval(() => {
      if (AppState.currentState === "active" && sessionStatus === "active" && !ended) void useStore.getState().addReadSeconds(post.id, 5);
    }, 5000);
    return () => clearInterval(timer);
  }, [post?.id, sessionStatus, ended]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (i: number) => {
    if (i < 0 || i >= ids.length) {
      if (i >= ids.length) onClose();
      return;
    }
    setIndex(i);
    setScene(0);
    setEnded(false);
    setElapsed(0);
    setPaused(true);
  };
  const next = () => {
    if (ended) return goTo(index + 1);
    if (scene < scenes.length - 1) {
      setScene((s) => s + 1);
      setElapsed(0);
    } else {
      setEnded(true);
      if (post) markWatched(post.id);
    }
  };
  const prev = () => {
    if (ended) return setEnded(false);
    if (scene > 0) {
      setScene((s) => s - 1);
      setElapsed(0);
    } else goTo(index - 1);
  };

  useEffect(() => {
    if (paused || ended || sessionStatus !== "active") return;
    started.current = Date.now() - elapsed;
    const t = setInterval(() => {
      const e = Date.now() - started.current;
      if (e >= SCENE_MS) next();
      else setElapsed(e);
    }, 50);
    return () => clearInterval(t);
  }, [paused, ended, scene, index, sessionStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s !== "active" && setPaused(true));
    return () => sub.remove();
  }, []);

  if (!post || post.media?.kind !== "spark") return <View style={{ flex: 1, backgroundColor: "#05090f" }} />;
  const theme = SPARK_THEMES[post.media.theme];
  const author = authorFor(post.authorHandle, user);
  const own = post.authorHandle === user?.handle;
  const top = insets.top + 10;
  const glass = { backgroundColor: "rgba(255,255,255,0.12)" };

  return (
    <Animated.View key={post.id} entering={FadeIn.duration(250)} style={{ flex: 1, overflow: "hidden" }}>
      <SparkBackdrop theme={post.media.theme} />
      <View style={{ position: "absolute", top, left: 16, right: 16, zIndex: 20, flexDirection: "row", gap: 6 }}>
        {scenes.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" }}>
            <View style={{ height: 3, borderRadius: 2, backgroundColor: "white", width: ended || i < scene ? "100%" : i === scene ? `${(elapsed / SCENE_MS) * 100}%` : "0%" }} />
          </View>
        ))}
      </View>
      <View style={{ position: "absolute", top: top + 14, left: 16, right: 16, zIndex: 20, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          onPress={() => {
            onClose();
            router.push(`/u/${author.handle}` as never);
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}
        >
          <View style={{ borderRadius: 20, borderWidth: 2, borderColor: "rgba(255,255,255,0.4)" }}>
            <Avatar name={author.name} tone={author.tone} size={32} />
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.sansSemi, fontSize: 13.5, color: theme.fg }}>{author.name}</Text>
            <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, textTransform: "uppercase", color: theme.muted }}>
              {topicName(post.topic)} · spark · {index + 1}/{ids.length}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => setPaused((p) => !p)} accessibilityLabel={paused ? "Enable auto-advance" : "Pause auto-advance"} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.2)", alignItems: "center", justifyContent: "center" }}>
          {paused ? <Play size={14} color="white" fill="white" /> : <Pause size={14} color="white" fill="white" />}
        </Pressable>
        <Pressable onPress={onClose} accessibilityLabel="Close" style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.2)", alignItems: "center", justifyContent: "center" }}>
          <X size={17} color="white" />
        </Pressable>
      </View>

      <View style={{ position: "absolute", top: top + 64, bottom: insets.bottom + 80, left: 0, right: 0 }}>
        {!ended ? (
          <SceneView key={`${post.id}-${scene}`} scene={scenes[scene]!} theme={post.media.theme} scale={Math.min(1.1, width / 380)} />
        ) : (
          <Animated.View entering={FadeInDown} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.8, textTransform: "uppercase", color: theme.muted }}>{post.title}</Text>
              <Text style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.8, color: theme.fg }}>{own ? "This is your Spark." : "Was it worth your time?"}</Text>
              {!own ? (
                <View style={{ borderRadius: 18, backgroundColor: c.card, padding: 16 }}>
                  <ValueReflection key={post.id} post={post} />
                </View>
              ) : null}
              <View style={{ alignItems: "flex-start" }}>
                <FinishSessionButton />
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    setEnded(false);
                    setScene(0);
                    setElapsed(0);
                  }}
                  style={[{ height: 46, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 16 }, glass]}
                >
                  <RotateCcw size={16} color={theme.fg} />
                  <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13.5, color: theme.fg }}>Replay</Text>
                </Pressable>
                <Pressable onPress={() => goTo(index + 1)} style={[{ flex: 1, height: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14 }, glass]}>
                  <Text style={{ fontFamily: fonts.sansSemi, fontSize: 13.5, color: theme.fg }}>{index < ids.length - 1 ? "Choose another Spark" : "That's all for today"}</Text>
                  <ChevronRight size={16} color={theme.fg} />
                </Pressable>
              </View>
            </ScrollView>
          </Animated.View>
        )}
      </View>

      {!ended ? (
        <View style={{ position: "absolute", top: top + 64, bottom: insets.bottom + 80, left: 0, right: 0, flexDirection: "row", zIndex: 10 }}>
          <Pressable style={{ flex: 1 }} onPress={prev} accessibilityLabel="Previous" />
          <Pressable style={{ flex: 2 }} onPress={next} accessibilityLabel="Next" />
        </View>
      ) : null}

      <View style={{ position: "absolute", left: 20, right: 20, bottom: insets.bottom + 18, zIndex: 20 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: theme.muted }}>{post.body}</Text>
      </View>
    </Animated.View>
  );
}
