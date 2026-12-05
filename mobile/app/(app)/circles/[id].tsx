// One Circle: today's conversation starters in its topic, then an ending.
import { router, useLocalSearchParams } from "expo-router";
import { MessageCircle, Users } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { CIRCLES } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import { fonts, useTheme } from "@m/theme";
import { Button, Empty, T } from "@m/ui/core";
import { Screen, StackHeader } from "@m/ui/layout";
import { PersonAvatar, PostMedia } from "@m/ui/media";
import { QualityBadge } from "@m/ui/review";
import { FinishSessionButton } from "@m/ui/session";
import { CircleBadge } from "@m/ui/social";

export default function CircleScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = CIRCLES.find((x) => x.id === id);
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const joined = useStore((s) => s.circles.includes(id));
  const stats = useStore((s) => s.circleStats[id]);
  if (!circle)
    return (
      <Screen header={<StackHeader title="Circle" />}>
        <Empty title="This Circle is unavailable." />
      </Screen>
    );
  const selection = posts.filter((p) => p.topic === circle.topic && p.status === "screened" && p.quality?.outcome === "allow" && p.verdict !== "junk").slice(0, 10);
  return (
    <Screen header={<StackHeader title="All Circles" />}>
      <CircleBadge cls={circle.cls} short={circle.short} size={52} />
      <T v="eyebrow" style={{ marginTop: 18 }}>A small place to connect</T>
      <T v="display" style={{ marginTop: 6, fontSize: 30, lineHeight: 34 }}>{circle.name}</T>
      <T v="body" color={c.body} style={{ marginTop: 10 }}>
        Share what you’re working on, ask a real question, or offer a useful perspective. Humor is welcome. Withheld payoffs and engagement traps are reviewed before distribution.
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Users size={14} color={c.muted} />
          <T v="small" color={c.muted}>{stats?.members ?? 0} members</T>
        </View>
        <Button size="sm" variant={joined ? "outline" : "accent"} title={joined ? "Leave Circle" : "Join Circle"} onPress={() => void useStore.getState().toggleCircle(id)} />
        <Button size="sm" variant="ghost" title="Start a conversation" onPress={() => router.push(`/create?kind=note&topic=${circle.topic}`)} />
      </View>
      <T v="small" color={c.muted} style={{ marginTop: 26, marginBottom: 12 }}>
        Today’s conversation starters · {selection.length} posts, then an ending. Seed examples are labelled.
      </T>
      <View style={{ gap: 12 }}>
        {selection.map((p) => {
          const author = authorFor(p.authorHandle, user);
          return (
            <Pressable key={p.id} onPress={() => router.push(`/p/${p.id}?replies=1`)} style={({ pressed }) => ({ borderRadius: 20, borderWidth: 1, borderColor: pressed ? c.line2 : c.line, backgroundColor: c.card, padding: 16, gap: 12 })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <PersonAvatar name={author.name} handle={author.handle} tone={author.tone} size={36} seed={p.isSeed ? undefined : false} />
                <T v="small" weight="semi" color={c.ink} style={{ flex: 1 }} numberOfLines={1}>{author.name}</T>
                <QualityBadge post={p} />
              </View>
              {p.media?.kind === "image" ? <PostMedia post={p} variant="card" /> : null}
              <Text numberOfLines={5} style={{ fontFamily: p.type === "note" ? fonts.sans : fonts.displayMedium, fontSize: p.type === "note" ? 15.5 : 17, lineHeight: 24, color: c.ink }}>
                {p.type === "note" ? p.body : p.title}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <MessageCircle size={14} color={c.value} />
                <T v="small" color={c.value}>Open the conversation</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ alignItems: "center", gap: 14, marginTop: 28, paddingVertical: 24, borderTopWidth: 1, borderTopColor: c.line }}>
        <T v="small" color={c.muted} center>That’s this Circle’s selection. You can leave here.</T>
        <FinishSessionButton />
      </View>
    </Screen>
  );
}
