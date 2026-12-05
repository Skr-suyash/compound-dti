// Studio: your posts and where they stand. Every verdict comes with a reason.
import { router } from "expo-router";
import { ChevronRight, PenLine } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { posteriorFor } from "@/lib/scoring";
import { topicName } from "@/lib/seed";
import { balances, quotaFor, useStore } from "@/lib/store";
import { pct, timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "@m/theme";
import { Button, Segmented, Stat, T } from "@m/ui/core";
import { MiniLadder, VerdictBadge } from "@m/ui/domain";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";
import { PostThumb } from "@m/ui/media";
import { QualityBadge } from "@m/ui/review";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "climbing", label: "On the ladder" },
  { value: "testing", label: "Testing" },
  { value: "stopped", label: "Stopped" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

export default function StudioScreen() {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const posts = useStore((s) => s.posts);
  const ledger = useStore((s) => s.ledger);
  const config = useStore((s) => s.config);
  const [filter, setFilter] = useState<Filter>("all");
  const mine = posts.filter((p) => p.authorHandle === user?.handle && p.status !== "removed").sort((a, b) => b.createdAt - a.createdAt);
  const quota = quotaFor({ posts, user, config });
  const { merit } = balances(ledger);
  const rated = mine.map((p) => posteriorFor(p.counts, 0.5)).filter((p) => p.n > 0);
  const avgWorth = rated.length ? rated.reduce((a, p) => a + p.worthPct, 0) / rated.length : 0;
  const shown = mine.filter((p) =>
    filter === "all" ? true : filter === "climbing" ? p.stage >= 1 : filter === "testing" ? p.stage === 0 && (p.verdict === "testing" || p.verdict === "insufficient") : p.verdict === "stopped" || p.verdict === "junk",
  );
  return (
    <Screen header={<StackHeader title="Studio" />}>
      <PageTitle eyebrow="Studio" title="Your posts, and where they stand." sub="Every verdict comes with a reason. No shadowbans, no hidden penalties — and never a penalty for low traction." />
      <Button full size="lg" title="Write a post" icon={<PenLine size={17} color={c.paper} />} onPress={() => router.push("/create")} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
        <View style={{ width: "48.5%" }}>
          <Stat label="Posts" value={mine.length} sub={`${quota.left} of ${quota.limit} left today`} />
        </View>
        <View style={{ width: "48.5%" }}>
          <Stat label="On the ladder" value={mine.filter((p) => p.stage >= 1).length} sub="reached Stage 1 or higher" />
        </View>
        <View style={{ width: "48.5%" }}>
          <Stat label="Worth-it rate" value={rated.length ? pct(avgWorth) : "—"} sub="average across rated posts" accent />
        </View>
        <Pressable style={{ width: "48.5%" }} onPress={() => router.push("/rewards")}>
          <Stat label="Merit" value={merit} sub={<Text style={{ color: c.value }}>View history →</Text>} />
        </Pressable>
      </View>
      <View style={{ marginTop: 20 }}>
        <Segmented options={[...FILTERS]} value={filter} onChange={setFilter} />
      </View>
      <View style={{ marginTop: 14, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
        {shown.length === 0 ? (
          <View style={{ padding: 28, alignItems: "center", gap: 6 }}>
            <T v="heading">Nothing here yet.</T>
            <T v="small" color={c.muted} center>Posts you write will show up with their stage and verdict.</T>
          </View>
        ) : null}
        {shown.map((post, i) => {
          const p = posteriorFor(post.counts, 0.5);
          return (
            <Pressable key={post.id} onPress={() => router.push(`/studio/${post.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.paper2 : "transparent" })}>
              <PostThumb post={post} bare style={{ width: 56, height: 56, borderRadius: 12 }} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <T v="small" weight="semi" color={c.ink} numberOfLines={2}>{post.title}</T>
                <T v="tiny" color={c.muted} numberOfLines={1}>
                  {post.type === "spark" ? "Spark" : post.type === "video" ? "Video" : post.type === "image" ? "Image" : "Post"} · {topicName(post.topic)} · {timeAgo(post.createdAt)}
                  {post.status === "screening" ? " · screening…" : ""}
                </T>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                  <MiniLadder stage={post.stage} verdict={post.verdict} />
                  <Text style={{ fontFamily: fonts.mono, fontSize: 10.5, color: c.muted }}>{post.stage === 3 ? "Canon" : `Stage ${post.stage}`}</Text>
                  {post.quality?.outcome !== "allow" ? <QualityBadge post={post} /> : <VerdictBadge verdict={post.verdict} />}
                </View>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 16, color: c.ink }}>{p.n ? pct(p.worthPct) : "—"}</Text>
                <T v="tiny" color={c.muted}>{p.n} ratings</T>
              </View>
              <ChevronRight size={16} color={c.muted} />
            </Pressable>
          );
        })}
      </View>
      <T v="tiny" color={c.muted} style={{ marginTop: 14 }}>Tip: open a post to watch its confidence update as readers rate it.</T>
    </Screen>
  );
}
