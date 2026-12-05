// Post media: generative covers, images, YouTube, Spark thumbnails (port of src/components/media.tsx).
import { Play, Zap } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { Image, Linking, Pressable, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, Line, Path, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";
import type { AvatarTone, Media, Post, SparkTheme, TopicId } from "@/lib/types";
import { hashString, mulberry32 } from "@/lib/utils";
import { localApi } from "../runtime/bridge";
import { fonts, useTheme } from "../theme";
import { Avatar } from "./core";

const ART: Record<TopicId, { bg: string; a: string; b: string; c: string }> = {
  life: { bg: "#e7ecde", a: "#0b7a63", b: "#79947c", c: "#f4f1ea" },
  arts: { bg: "#ece1eb", a: "#8a5078", b: "#3b2e4d", c: "#d5ad7e" },
  coding: { bg: "#0f1b2a", a: "#3cc7a4", b: "#2d4060", c: "#8fb0d9" },
  science: { bg: "#16263a", a: "#e0b45a", b: "#2d4060", c: "#f4f1ea" },
  design: { bg: "#f1e6cc", a: "#b84a1a", b: "#0f1b2a", c: "#0b7a63" },
  finance: { bg: "#0a5e4d", a: "#f4f1ea", b: "#3cc7a4", c: "#e0b45a" },
  careers: { bg: "#f7e0d3", a: "#0f1b2a", b: "#b84a1a", c: "#0b7a63" },
};

export function CoverArt({ seed, topic, style }: { seed: string; topic: TopicId; style?: StyleProp<ViewStyle> }) {
  const rnd = mulberry32(hashString(seed));
  const p = ART[topic] ?? ART.life;
  let shapes: ReactNode = null;
  if (topic === "coding") {
    shapes = Array.from({ length: 9 }, (_, row) => {
      let x = 40 + Math.floor(rnd() * 3) * 22;
      return Array.from({ length: 3 + Math.floor(rnd() * 3) }, (_, i) => {
        const w = 30 + rnd() * 90;
        const fill = rnd() > 0.72 ? p.a : rnd() > 0.5 ? p.c : p.b;
        const opacity = rnd() > 0.72 ? 1 : 0.85;
        const el = <Rect key={`${row}-${i}`} x={x} y={52 + row * 34} width={w} height={14} rx={7} fill={fill} opacity={opacity} />;
        x += w + 14;
        return x < 380 ? el : null;
      });
    });
  } else if (topic === "science") {
    const cx = 160 + rnd() * 80;
    const cy = 170 + rnd() * 60;
    shapes = (
      <>
        {[60, 105, 150, 195].map((r, i) => (
          <Circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke={i % 2 ? p.b : p.c} strokeOpacity={i % 2 ? 1 : 0.25} strokeWidth={2} />
        ))}
        <Circle cx={cx} cy={cy} r={26} fill={p.a} />
        {[60, 105, 150, 195].map((r, i) => {
          const t = rnd() * Math.PI * 2;
          return <Circle key={`d${i}`} cx={cx + Math.cos(t) * r} cy={cy + Math.sin(t) * r} r={6 + i * 2} fill={i === 2 ? p.a : p.c} />;
        })}
      </>
    );
  } else if (topic === "design") {
    shapes = (
      <>
        {Array.from({ length: 9 }, (_, i) => (
          <Line key={`v${i}`} x1={40 + i * 40} y1={20} x2={40 + i * 40} y2={380} stroke={p.b} strokeOpacity={0.08} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <Line key={`h${i}`} x1={20} y1={40 + i * 40} x2={380} y2={40 + i * 40} stroke={p.b} strokeOpacity={0.08} />
        ))}
        <Circle cx={120 + rnd() * 40} cy={150 + rnd() * 40} r={78} fill={p.a} />
        <Rect x={190 + rnd() * 30} y={170 + rnd() * 30} width={130} height={130} fill={p.b} />
        <Polygon points={`${60 + rnd() * 30},330 150,${230 + rnd() * 20} 230,330`} fill={p.c} />
      </>
    );
  } else if (topic === "finance") {
    const heights = Array.from({ length: 7 }, (_, i) => 40 + i * 32 + rnd() * 30);
    shapes = (
      <>
        {heights.map((h, i) => (
          <Rect key={i} x={40 + i * 48} y={350 - h} width={32} height={h} rx={6} fill={i === 6 ? p.c : p.b} opacity={0.45 + i * 0.08} />
        ))}
        <Path d={`M40,300 C140,${290 - rnd() * 30} 240,${200 - rnd() * 40} 360,${70 + rnd() * 30}`} fill="none" stroke={p.a} strokeWidth={5} strokeLinecap="round" />
        <Circle cx={360} cy={86} r={10} fill={p.a} />
      </>
    );
  } else {
    shapes = (
      <>
        {[0, 1, 2, 3, 4].map((i) => (
          <Rect key={i} x={50 + i * 62} y={300 - i * 50} width={70} height={14 + i * 50} rx={8} fill={i === 4 ? p.c : p.b} opacity={i === 4 ? 1 : 0.25 + i * 0.12} />
        ))}
        <Circle cx={85 + Math.floor(rnd() * 4) * 62} cy={110 + rnd() * 40} r={14} fill={p.a} />
        <Path d="M60,90 Q200,20 340,80" fill="none" stroke={p.a} strokeWidth={3} strokeDasharray="6 10" />
      </>
    );
  }
  return (
    <View style={[{ overflow: "hidden", backgroundColor: p.bg }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
        <Rect width={400} height={400} fill={p.bg} />
        {shapes}
      </Svg>
    </View>
  );
}

export const SPARK_THEMES: Record<SparkTheme, { bg: string; glow: string; fg: string; accent: string; muted: string }> = {
  ink: { bg: "#0f1b2a", glow: "#22405e", fg: "#f4f1ea", accent: "#3cc7a4", muted: "rgba(244,241,234,0.6)" },
  value: { bg: "#0a5e4d", glow: "#13896f", fg: "#f4f1ea", accent: "#f1e6cc", muted: "rgba(244,241,234,0.7)" },
  ember: { bg: "#9c3d14", glow: "#d0622e", fg: "#fbf9f4", accent: "#ffd9c2", muted: "rgba(251,249,244,0.72)" },
  ochre: { bg: "#7a5714", glow: "#b8892f", fg: "#fbf9f4", accent: "#fff0cf", muted: "rgba(251,249,244,0.72)" },
  slate: { bg: "#2e4566", glow: "#4a6a96", fg: "#f4f1ea", accent: "#cfe0f5", muted: "rgba(244,241,234,0.7)" },
};

/** The radial glow behind a Spark, as an absolutely positioned layer. */
export function SparkBackdrop({ theme }: { theme: SparkTheme }) {
  const t = SPARK_THEMES[theme] ?? SPARK_THEMES.ink;
  const id = `g-${theme}`;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.bg }}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="20%" cy="0%" rx="120%" ry="80%">
            <Stop offset="0" stopColor={t.glow} />
            <Stop offset="0.6" stopColor={t.bg} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export function SparkThumb({ post, watched, width = 132 }: { post: Post; watched?: boolean; width?: number }) {
  if (post.media?.kind !== "spark") return null;
  const t = SPARK_THEMES[post.media.theme];
  const first = post.media.scenes[0]!;
  return (
    <View style={{ width, aspectRatio: 9 / 16, borderRadius: 18, overflow: "hidden", padding: 12, justifyContent: "space-between" }}>
      <SparkBackdrop theme={post.media.theme} />
      <View style={{ flexDirection: "row", gap: 3 }}>
        {post.media.scenes.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: watched ? t.fg : "rgba(255,255,255,0.28)" }} />
        ))}
      </View>
      <View>
        <Text style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: t.muted }} numberOfLines={1}>
          {first.kicker}
        </Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 15, lineHeight: 17, color: t.fg, marginTop: 6 }} numberOfLines={4}>
          {post.title}
        </Text>
      </View>
    </View>
  );
}

const BUNDLED: Record<string, ImageSourcePropType> = {
  "/demo/creative-afternoon.webp": require("../../assets/demo/creative-afternoon.webp"),
  "/demo/nisha-portrait.webp": require("../../assets/demo/nisha-portrait.webp"),
};

const cache = new Map<string, string>();

/** Resolves a post's image src: bundled demo art, stored database images, or remote URLs. */
export function useImageSource(src?: string): ImageSourcePropType | null {
  const [uri, setUri] = useState<string | null>(src && cache.get(src) ? cache.get(src)! : null);
  useEffect(() => {
    if (!src || BUNDLED[src] || src.startsWith("data:") || /^https?:/.test(src) || cache.has(src)) return;
    if (!src.startsWith("/api/v1/")) return;
    let alive = true;
    localApi(src)
      .then(async (r) => {
        if (!r.ok) return;
        const type = r.headers.get("content-type") ?? "image/jpeg";
        const data = `data:${type};base64,${await r.base64()}`;
        cache.set(src, data);
        if (alive) setUri(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [src]);
  if (!src) return null;
  if (BUNDLED[src]) return BUNDLED[src];
  if (src.startsWith("data:") || /^https?:/.test(src)) return { uri: src };
  return uri ? { uri } : null;
}

export function MediaImage({ src, alt, style, contain }: { src: string; alt?: string; style?: StyleProp<ViewStyle>; contain?: boolean }) {
  const { c } = useTheme();
  const source = useImageSource(src);
  return (
    <View style={[{ backgroundColor: c.paper2, overflow: "hidden" }, style]}>
      {source ? <Image source={source} accessibilityLabel={alt} resizeMode={contain ? "contain" : "cover"} style={{ width: "100%", height: "100%" }} /> : null}
    </View>
  );
}

export function VideoPoster({ media, large, bare }: { media: Extract<Media, { kind: "youtube" }>; large?: boolean; bare?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#0f1b2a" }}>
      {!failed ? <Image source={{ uri: `https://i.ytimg.com/vi/${media.id}/hqdefault.jpg` }} onError={() => setFailed(true)} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.28)" }} />
      <View
        style={
          bare
            ? { position: "absolute", top: 10, left: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(247,248,245,0.95)", alignItems: "center", justifyContent: "center" }
            : { position: "absolute", top: "50%", left: "50%", width: large ? 62 : 48, height: large ? 62 : 48, marginLeft: large ? -31 : -24, marginTop: large ? -31 : -24, borderRadius: 40, backgroundColor: "rgba(247,248,245,0.95)", alignItems: "center", justifyContent: "center" }
        }
      >
        <Play size={bare ? 14 : large ? 24 : 20} color="#20372d" fill="#20372d" />
      </View>
      {!bare ? (
        <View style={{ position: "absolute", left: 14, right: 14, bottom: 12, flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: "white", fontFamily: fonts.sansMedium, fontSize: large ? 15 : 13 }}>
            {media.title}
          </Text>
          <Text style={{ color: "white", backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontFamily: fonts.mono, fontSize: 9.5, textTransform: "uppercase" }}>
            {media.channel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function openYouTube(id: string) {
  Linking.openURL(`https://www.youtube.com/watch?v=${id}`).catch(() => {});
}

export function YouTubePlayer({ media, onPlay }: { media: Extract<Media, { kind: "youtube" }>; onPlay?: () => void }) {
  return (
    <Pressable
      onPress={() => {
        onPlay?.();
        openYouTube(media.id);
      }}
      style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 18, overflow: "hidden", backgroundColor: "#0f1b2a" }}
      accessibilityLabel={`Play ${media.title}`}
    >
      <VideoPoster media={media} large />
    </Pressable>
  );
}

export function PostThumb({ post, bare, style }: { post: Post; bare?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const m = post.media;
  const fill = { width: "100%", height: "100%" } as const;
  return (
    <View style={[{ overflow: "hidden", backgroundColor: c.ink }, style]}>
      {m?.kind === "youtube" ? (
        <VideoPoster media={m} bare={bare} />
      ) : m?.kind === "image" ? (
        <MediaImage src={m.src} alt={m.alt} style={fill} />
      ) : post.type === "note" ? (
        <View style={{ ...fill, backgroundColor: c.card, padding: 12, justifyContent: "space-between" }}>
          <Text numberOfLines={5} style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: c.ink }}>
            {post.body}
          </Text>
          {m?.kind === "poll" ? (
            <View style={{ gap: 4 }}>
              {m.options.slice(0, 3).map((o) => (
                <View key={o.label} style={{ height: 5, borderRadius: 3, backgroundColor: c.paper2 }}>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: c.value, width: `${Math.min(100, (o.votes / Math.max(1, ...m.options.map((x) => x.votes))) * 100)}%` }} />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : m?.kind === "spark" ? (
        <View style={{ ...fill, padding: 12, justifyContent: "flex-end" }}>
          <SparkBackdrop theme={m.theme} />
          <View style={{ position: "absolute", top: 10, left: 10, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.25)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Zap size={11} color={SPARK_THEMES[m.theme].fg} />
            <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: SPARK_THEMES[m.theme].fg, textTransform: "uppercase" }}>Spark</Text>
          </View>
          {!bare ? (
            <Text numberOfLines={3} style={{ fontFamily: fonts.display, fontSize: 15, lineHeight: 18, color: SPARK_THEMES[m.theme].fg }}>
              {post.title}
            </Text>
          ) : null}
        </View>
      ) : (
        <CoverArt seed={post.id} topic={post.topic} style={fill} />
      )}
    </View>
  );
}

export function PostMedia({ post, variant, onPlay }: { post: Post; variant: "card" | "full"; onPlay?: () => void }) {
  const { c } = useTheme();
  const m = post.media;
  if (!m) return null;
  if (m.kind === "youtube") {
    if (variant === "full") return <YouTubePlayer media={m} onPlay={onPlay} />;
    return (
      <View style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 18, overflow: "hidden", backgroundColor: "#0f1b2a" }}>
        <VideoPoster media={m} />
      </View>
    );
  }
  if (m.kind === "image") {
    return <MediaImage src={m.src} alt={m.alt} style={{ width: "100%", aspectRatio: variant === "card" ? 4 / 3 : 1, maxHeight: 420, borderRadius: 18, borderWidth: 1, borderColor: c.line }} contain={variant === "full"} />;
  }
  return null;
}

/** Author avatar; the seeded demo creator has a bundled portrait. */
export function PersonAvatar({ name, handle, tone, size = 42, seed }: { name: string; handle: string; tone?: AvatarTone; size?: number; seed?: boolean }) {
  if (seed !== false && handle === "nisha.design") return <MediaImage src="/demo/nisha-portrait.webp" alt={name} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  return <Avatar name={name} tone={tone} size={size} />;
}
