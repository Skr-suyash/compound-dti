// Your space: session planner, a finite selection or the people you follow, and a clear ending.
import { router } from "expo-router";
import { ArrowRight, Leaf, Plus, ShieldCheck, Smile } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useStore } from "@/lib/store";
import { fonts, useTheme } from "@m/theme";
import { Card, Loading, T } from "@m/ui/core";
import { FeedCard } from "@m/ui/feed-card";
import { Screen } from "@m/ui/layout";
import { Disclosure } from "@m/ui/review";
import { FinishSessionButton, ReceiptCard, SessionPlanner } from "@m/ui/session";
import { CirclesRail, LaterReflections, PeopleToFollow } from "@m/ui/social";

export default function FeedScreen() {
  const { c } = useTheme();
  const feed = useStore((s) => s.feed);
  const session = useStore((s) => s.session);
  const posts = useStore((s) => s.posts);
  const following = useStore((s) => s.following);
  const [tab, setTab] = useState<"selection" | "following">("selection");
  if (!feed) return <Loading label="Preparing today’s selection" />;
  if (session?.status === "ended" && session.receipt)
    return (
      <Screen>
        <ReceiptCard receipt={session.receipt} />
        <Pressable onPress={() => router.push("/session")} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 18 }}>
          <T v="small" color={c.muted}>Receipt and unfinished selection</T>
          <ArrowRight size={14} color={c.muted} />
        </Pressable>
      </Screen>
    );
  const priority = (id: string) => {
    const p = posts.find((p) => p.id === id);
    return p?.media?.kind === "image" ? 0 : p?.type === "note" ? 1 : p?.type === "video" ? 2 : 3;
  };
  const previewItems = [...feed.items].sort((a, b) => priority(a.postId) - priority(b.postId)).slice(0, 6);
  const rows = (session?.plan ?? previewItems).flatMap((item) => {
    const post = posts.find((p) => p.id === item.postId && p.status === "screened" && p.quality?.outcome === "allow");
    return post ? [{ item, post }] : [];
  });
  const followed = posts
    .filter((p) => following.includes(p.authorHandle) && p.status === "screened" && p.quality?.outcome === "allow" && p.verdict !== "junk")
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 15);
  const hasPool = !!(session?.poolIds.length || feed.items.length || feed.sparks.length);
  return (
    <Screen padded={false} contentStyle={{ paddingHorizontal: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4, marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="display" style={{ fontSize: 27, lineHeight: 32 }}>
            Life, at your pace<T v="display" color={c.value} style={{ fontSize: 27, lineHeight: 32 }}>.</T>
          </T>
          <T v="small" color={c.muted} style={{ marginTop: 2 }}>Good people. Fresh perspectives. Room to breathe.</T>
        </View>
        <Pressable
          onPress={() => router.push("/create?kind=note")}
          accessibilityLabel="Share a moment"
          style={{ height: 38, width: 38, borderRadius: 19, borderWidth: 1, borderColor: c.line2, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}
        >
          <Plus size={18} color={c.ink} />
        </Pressable>
      </View>

      <SessionPlanner />
      <View style={{ marginVertical: 4 }}>
        <LaterReflections />
      </View>

      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 20, borderBottomWidth: 1, borderBottomColor: c.line, paddingHorizontal: 4, marginTop: 6, marginBottom: 14 }}>
        {(
          [
            ["selection", "For your time"],
            ["following", "Following"],
          ] as const
        ).map(([id, label]) => (
          <Pressable key={id} onPress={() => setTab(id)} style={{ marginBottom: -1, borderBottomWidth: 2, borderBottomColor: tab === id ? c.value : "transparent", paddingVertical: 12 }}>
            <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: tab === id ? c.ink : c.muted }}>{label}</Text>
          </Pressable>
        ))}
        <T v="tiny" color={c.muted} style={{ marginLeft: "auto", paddingBottom: 13 }}>
          {tab === "selection" ? rows.length : followed.length} posts · an ending
        </T>
      </View>

      <View style={{ gap: 18 }}>
        {tab === "selection" ? rows.map(({ item, post }) => <FeedCard key={post.id} post={post} item={item} />) : followed.map((post) => <FeedCard key={post.id} post={post} />)}
      </View>

      {tab === "selection" && !rows.length ? (
        <Card>
          <T v="title" style={{ fontSize: 21 }}>{hasPool ? "No posts fit this session yet." : "No unread posts in your topics today."}</T>
          <T v="body" color={c.body} style={{ marginTop: 8 }}>
            {hasPool
              ? "Use Adjust above to try more time or all your chosen topics. Your selection stays within the same daily pool."
              : "Your daily selection is finite. You can revisit something you saved or browse approved posts in Explore."}
          </T>
          <View style={{ flexDirection: "row", gap: 20, marginTop: 14 }}>
            <Pressable onPress={() => router.push("/saved")}>
              <T v="small" weight="medium" color={c.value}>Open Saved</T>
            </Pressable>
            <Pressable onPress={() => router.navigate("/explore")}>
              <T v="small" weight="medium" color={c.value}>Explore posts</T>
            </Pressable>
          </View>
        </Card>
      ) : null}
      {tab === "following" && !followed.length ? (
        <Card>
          <T v="body" color={c.body} style={{ marginBottom: 14 }}>Your people make this space yours. Follow someone to find their posts here.</T>
          <PeopleToFollow limit={3} />
        </Card>
      ) : null}

      <View style={{ marginTop: 24, alignItems: "center", borderRadius: 26, borderWidth: 1, borderStyle: "dashed", borderColor: c.line2, paddingHorizontal: 24, paddingVertical: 34 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.valueSoft, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
          <Smile size={24} color={c.value} strokeWidth={1.5} />
        </View>
        <T v="title" center style={{ fontSize: 23 }}>A good place to leave it.</T>
        <T v="small" color={c.muted} center style={{ marginTop: 8, maxWidth: 280, lineHeight: 20 }}>
          Your selection ends here. You don’t need to see it all to make your time worthwhile.
        </T>
        <View style={{ marginTop: 18 }}>
          <FinishSessionButton />
        </View>
      </View>

      <View style={{ marginTop: 28, overflow: "hidden", borderRadius: 26, backgroundColor: c.value, padding: 22 }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }}>
          <Leaf size={20} color="#d8edb4" />
        </View>
        <T v="title" color="#fff" style={{ marginTop: 22, fontSize: 26, lineHeight: 30 }}>More life.{"\n"}Less feed.</T>
        <T v="small" color="rgba(255,255,255,0.75)" style={{ marginTop: 10, lineHeight: 20 }}>
          A few good moments. A real conversation. Then back to your world.
        </T>
      </View>

      <View style={{ marginTop: 26 }}>
        <CirclesRail limit={3} />
      </View>

      <Card style={{ marginTop: 22 }}>
        <Pressable onPress={() => router.push("/lens")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={18} color={c.value} />
          <T v="body" weight="semi" style={{ flex: 1 }}>Brainrot filter</T>
          <ArrowRight size={16} color={c.muted} />
        </Pressable>
        <T v="small" color={c.muted} style={{ marginTop: 8, lineHeight: 20 }}>
          Attention traps are checked before new posts reach people. Uncertain? A human reviews the context.
        </T>
        <Disclosure label="Fun belongs here, too." color={c.value}>
          <T v="small" color={c.body}>
            Humor, art, slang and gaming are welcome. Lens looks for withheld payoffs, coercive engagement, empty repetition, manufactured urgency and outrage farming. Demo examples are labelled.
          </T>
        </Disclosure>
      </Card>
      <T v="tiny" color={c.muted} center style={{ marginTop: 20 }}>A prototype for a more intentional internet.</T>
    </Screen>
  );
}
