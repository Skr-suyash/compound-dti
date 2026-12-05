// Explore: a deliberate detour. Search, topic and format filters, newest first, paged in twelves.
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, BookmarkCheck, FileText, Play, Quote, Search, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { isHumorPost } from "@/lib/humor";
import { TOPICS, topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { Post, TopicId } from "@/lib/types";
import { fonts, useTheme } from "@m/theme";
import { IconButton, T } from "@m/ui/core";
import { PersonAvatar, PostMedia, PostThumb } from "@m/ui/media";
import { QualityBadge } from "@m/ui/review";
import { captionFor } from "@m/ui/social";
import { Screen } from "@m/ui/layout";

const FORMATS = [
  ["all", "A little of everything"],
  ["humor", "Just for a laugh"],
  ["note", "Conversations"],
  ["image", "In pictures"],
  ["read", "Longer thoughts"],
  ["watch", "Watch by choice"],
] as const;
type Format = (typeof FORMATS)[number][0];

export function DiscoveryCard({ post }: { post: Post }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const saved = useStore((s) => s.saved.includes(post.id));
  const a = authorFor(post.authorHandle, user);
  const visual = ["image", "youtube", "spark"].includes(post.media?.kind ?? "");
  const destination = post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`;
  const open = () => router.push(destination as never);
  return (
    <View style={{ overflow: "hidden", borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
      <Pressable onPress={open} style={visual ? undefined : { margin: 12, marginBottom: 0, borderRadius: 16, padding: 18, backgroundColor: post.type === "note" ? c.valueSoft + "73" : c.paper }}>
        {visual ? (
          post.media?.kind === "spark" ? (
            <PostThumb post={post} style={{ width: "100%", aspectRatio: 4 / 3 }} />
          ) : (
            <View style={{ padding: 10, paddingBottom: 0 }}>
              <PostMedia post={post} variant="card" />
            </View>
          )
        ) : post.type === "note" ? (
          <>
            <Quote size={20} color={c.value} />
            <Text numberOfLines={6} style={{ fontFamily: fonts.serif, fontSize: 19, lineHeight: 27, color: c.ink, marginTop: 8 }}>{post.body}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 12 }}>
              <T v="tiny" color={c.value}>A conversation starter</T>
              <ArrowUpRight size={12} color={c.value} />
            </View>
          </>
        ) : (
          <>
            <FileText size={20} color={c.value} />
            <T v="title" style={{ fontSize: 19, lineHeight: 24, marginTop: 10 }}>{post.title}</T>
            <T v="small" color={c.body} numberOfLines={3} style={{ marginTop: 6 }}>{captionFor(post)}</T>
            <T v="tiny" color={c.value} style={{ marginTop: 10 }}>About {post.readMinutes} min · open when you choose</T>
          </>
        )}
        {post.type === "video" || post.type === "spark" ? (
          <View style={{ position: "absolute", top: 14, right: 14, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: "rgba(20,24,22,0.8)", paddingHorizontal: 9, paddingVertical: 4 }}>
            <Play size={10} color="#fff" fill="#fff" />
            <Text style={{ fontFamily: fonts.sans, fontSize: 10, color: "#fff" }}>Manual play</Text>
          </View>
        ) : null}
      </Pressable>
      {visual ? (
        <Pressable onPress={open} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <T v="heading" numberOfLines={2} style={{ fontSize: 17, lineHeight: 22 }}>{post.title}</T>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 14 }}>
        <Pressable onPress={() => router.push(`/u/${a.handle}` as never)}>
          <PersonAvatar name={a.name} handle={a.handle} tone={a.tone} size={32} seed={post.isSeed ? undefined : false} />
        </Pressable>
        <Pressable onPress={() => router.push(`/u/${a.handle}` as never)} style={{ flex: 1, minWidth: 0 }}>
          <T v="small" weight="semi" numberOfLines={1} color={c.ink}>{a.name}</T>
          <T v="tiny" color={c.muted}>{topicName(post.topic)}</T>
        </Pressable>
        <Pressable onPress={() => void useStore.getState().toggleSave(post.id)} hitSlop={8} accessibilityLabel={saved ? `Unsave ${post.title}` : `Save ${post.title}`}>
          {saved ? <BookmarkCheck size={18} color={c.value} /> : <Bookmark size={18} color={c.muted} strokeWidth={1.7} />}
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14 }}>
        <QualityBadge post={post} />
        <Pressable onPress={open} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <T v="small" weight="medium" color={c.value}>Take a look</T>
          <ArrowUpRight size={13} color={c.value} />
        </Pressable>
      </View>
    </View>
  );
}

export default function ExploreScreen() {
  const { c } = useTheme();
  const posts = useStore((s) => s.posts);
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<TopicId | "all">("all");
  const [format, setFormat] = useState<Format>("all");
  const [page, setPage] = useState(0);
  const visible = posts
    .filter(
      (p) =>
        p.status === "screened" &&
        p.quality?.outcome === "allow" &&
        p.verdict !== "junk" &&
        p.verdict !== "stopped" &&
        (topic === "all" || p.topic === topic) &&
        (format === "all" ||
          (format === "humor"
            ? isHumorPost(p.id)
            : format === "read"
              ? ["text", "link"].includes(p.type)
              : format === "watch"
                ? ["video", "spark"].includes(p.type)
                : p.type === format)) &&
        (!q.trim() || `${p.title} ${p.body}`.toLowerCase().includes(q.trim().toLowerCase())),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  const pages = Math.ceil(visible.length / 12);
  const current = Math.min(page, Math.max(0, pages - 1));
  const change = (next: number) => setPage(next);
  const pill = (active: boolean) => ({ borderRadius: 999, borderWidth: 1, borderColor: active ? c.ink : c.line, backgroundColor: active ? c.ink : c.card, paddingHorizontal: 14, paddingVertical: 8 });
  return (
    <Screen padded={false} contentStyle={{ paddingHorizontal: 0 }}>
      <View style={{ paddingHorizontal: 18 }}>
        <T v="eyebrow">A deliberate detour</T>
        <T v="display" style={{ marginTop: 8, fontSize: 30, lineHeight: 34 }}>
          Follow your curiosity<T v="display" color={c.value} style={{ fontSize: 30, lineHeight: 34 }}>.</T>
        </T>
        <T v="body" color={c.body} style={{ marginTop: 8 }}>Find a new perspective, a creative spark, or someone who sees it differently.</T>
        <View style={{ marginTop: 18, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingLeft: 16, paddingRight: 4, height: 48 }}>
          <Search size={18} color={c.muted} />
          <TextInput
            accessibilityLabel="Search posts"
            value={q}
            onChangeText={(t) => {
              setQ(t);
              setPage(0);
            }}
            placeholder="What are you curious about?"
            placeholderTextColor={c.muted}
            returnKeyType="search"
            style={{ flex: 1, fontFamily: fonts.sans, fontSize: 15, color: c.ink }}
          />
          {q ? (
            <IconButton label="Clear search" onPress={() => setQ("")}>
              <X size={16} color={c.muted} />
            </IconButton>
          ) : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 14 }} accessibilityLabel="Topics">
        {[{ id: "all" as const, name: "All interests" }, ...TOPICS].map((t) => (
          <Pressable
            key={t.id}
            onPress={() => {
              setTopic(t.id);
              setPage(0);
            }}
            accessibilityState={{ selected: topic === t.id }}
            style={pill(topic === t.id)}
          >
            <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: topic === t.id ? c.paper : c.body }}>{t.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingHorizontal: 18 }} style={{ borderBottomWidth: 1, borderBottomColor: c.line, flexGrow: 0 }} accessibilityLabel="Content formats">
        {FORMATS.map(([id, label]) => (
          <Pressable
            key={id}
            onPress={() => {
              setFormat(id);
              setPage(0);
            }}
            style={{ borderBottomWidth: 2, borderBottomColor: format === id ? c.value : "transparent", paddingVertical: 11, marginBottom: -1 }}
          >
            <Text style={{ fontFamily: format === id ? fonts.sansMedium : fonts.sans, fontSize: 12, color: format === id ? c.ink : c.muted }}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 12, paddingTop: 14 }}>
        {format === "humor" ? (
          <T v="small" color={c.value} style={{ paddingHorizontal: 6, marginBottom: 10 }} accessibilityRole="text">
            Short skits, campus moments, and everyday laughs. Enjoyment counts as value.
          </T>
        ) : null}
        <T v="tiny" color={c.muted} style={{ paddingHorizontal: 6, marginBottom: 12 }}>
          {visible.length} posts · newest first · no watch-time ranking
        </T>
        <View style={{ gap: 16 }}>
          {visible.slice(current * 12, (current + 1) * 12).map((post) => (
            <DiscoveryCard key={post.id} post={post} />
          ))}
        </View>
        {!visible.length ? (
          <View style={{ alignItems: "center", paddingVertical: 40, gap: 8 }}>
            <Search size={26} color={c.muted} />
            <T v="title" center style={{ fontSize: 20 }}>A different direction, perhaps?</T>
            <T v="small" color={c.muted} center>Try another topic, format, or a simpler search.</T>
          </View>
        ) : null}
        {pages > 1 ? (
          <View accessibilityLabel="Explore pages" style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, marginTop: 22 }}>
            <IconButton label="Previous page" onPress={current === 0 ? undefined : () => change(current - 1)} style={{ opacity: current === 0 ? 0.35 : 1, borderWidth: 1, borderColor: c.line }}>
              <ArrowLeft size={18} color={c.ink} />
            </IconButton>
            <T v="small" color={c.body}>
              {current + 1} of {pages}
            </T>
            <IconButton label="Next page" onPress={current + 1 === pages ? undefined : () => change(current + 1)} style={{ opacity: current + 1 === pages ? 0.35 : 1, borderWidth: 1, borderColor: c.line }}>
              <ArrowRight size={18} color={c.ink} />
            </IconButton>
          </View>
        ) : null}
        <T v="tiny" color={c.muted} center style={{ marginTop: 26 }}>Curiosity has its own pace. There’s no need to catch up.</T>
      </View>
    </Screen>
  );
}
