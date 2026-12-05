// Saved for later: a little shelf of good things.
import { router } from "expo-router";
import { ArrowUpRight, Bookmark, BookmarkCheck } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import { useTheme } from "@m/theme";
import { T } from "@m/ui/core";
import { Screen, StackHeader } from "@m/ui/layout";
import { PersonAvatar } from "@m/ui/media";
import { QualityBadge } from "@m/ui/review";
import { captionFor } from "@m/ui/social";

export default function SavedScreen() {
  const { c } = useTheme();
  const posts = useStore((s) => s.posts);
  const saved = useStore((s) => s.saved);
  const user = useStore((s) => s.user);
  const selection = saved.flatMap((id) => {
    const p = posts.find((p) => p.id === id && p.status === "screened" && p.quality?.outcome === "allow");
    return p ? [p] : [];
  });
  return (
    <Screen header={<StackHeader title="Saved" />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Bookmark size={13} color={c.value} />
        <T v="eyebrow" color={c.value}>A little shelf of good things</T>
      </View>
      <T v="display" style={{ marginTop: 10, fontSize: 30, lineHeight: 34 }}>
        For another moment<T v="display" color={c.value} style={{ fontSize: 30, lineHeight: 34 }}>.</T>
      </T>
      <T v="body" color={c.body} style={{ marginTop: 8, marginBottom: 20 }}>Saved by you. Revisit when the time feels right.</T>
      <View style={{ gap: 14 }}>
        {selection.map((post) => {
          const a = authorFor(post.authorHandle, user);
          return (
            <View key={post.id} style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <PersonAvatar name={a.name} handle={a.handle} tone={a.tone} size={32} seed={post.isSeed ? undefined : false} />
                <T v="small" weight="semi" color={c.ink} style={{ flex: 1 }} numberOfLines={1}>{a.name}</T>
                <QualityBadge post={post} />
              </View>
              <Pressable onPress={() => router.push((post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`) as never)} style={{ marginTop: 12 }}>
                <T v="title" style={{ fontSize: 19, lineHeight: 24 }}>{post.title}</T>
                <T v="small" color={c.body} numberOfLines={3} style={{ marginTop: 6 }}>{captionFor(post)}</T>
              </Pressable>
              <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14 }}>
                <T v="tiny" color={c.muted} style={{ flex: 1 }}>{topicName(post.topic)}</T>
                <Pressable onPress={() => void useStore.getState().toggleSave(post.id)} accessibilityLabel={`Unsave ${post.title}`} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <BookmarkCheck size={15} color={c.value} />
                  <T v="small" color={c.value}>Saved</T>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
      {!selection.length ? (
        <View style={{ alignItems: "center", gap: 10, borderRadius: 26, borderWidth: 1, borderStyle: "dashed", borderColor: c.line2, paddingVertical: 36, paddingHorizontal: 24 }}>
          <Bookmark size={24} color={c.muted} />
          <T v="title" center style={{ fontSize: 21 }}>Keep what stays with you.</T>
          <T v="small" color={c.muted} center>Tap the bookmark on a post to give it a place here. There’s no reading target to catch up on.</T>
          <Pressable onPress={() => router.navigate("/feed")} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
            <T v="small" weight="medium" color={c.value}>Back to your space</T>
            <ArrowUpRight size={13} color={c.value} />
          </Pressable>
        </View>
      ) : null}
    </Screen>
  );
}
