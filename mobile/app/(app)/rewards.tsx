// Merit & Cred: rewarded for value, not for attention.
import { router } from "expo-router";
import { Award, BookOpen, TrendingUp } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { TOPICS } from "@/lib/seed";
import { balances, quotaFor, useStore } from "@/lib/store";
import { timeAgo } from "@/lib/utils";
import { fonts, toneColors, useTheme } from "@m/theme";
import { Card, T } from "@m/ui/core";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";

const EARN = [
  { Icon: TrendingUp, t: "Your post climbs a stage", merit: "+10 / +15 / +25", cred: "+2 / +3 / +5", bad: false },
  { Icon: BookOpen, t: "A post is marked junk", merit: "—", cred: "−5", bad: true },
];

export default function RewardsScreen() {
  const { c } = useTheme();
  const ledger = useStore((s) => s.ledger);
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const config = useStore((s) => s.config);
  const { merit, cred } = balances(ledger);
  const quota = quotaFor({ posts, user, config });
  const maxCred = Math.max(10, ...Object.values(cred).map((v) => v ?? 0));
  const entries = [...ledger].sort((a, b) => b.at - a.at);
  return (
    <Screen header={<StackHeader title="Merit & Cred" />}>
      <PageTitle eyebrow="Merit & Cred" title="Rewarded for value, not for attention." sub="Points can't be bought, sold or traded — they recognize creator contributions. Reader activity and voting volume receive no rewards." />
      <View style={{ borderRadius: 24, backgroundColor: c.ink, padding: 22, overflow: "hidden" }}>
        <T v="eyebrow" color={c.paper + "99"}>Merit balance</T>
        <Text style={{ fontFamily: fonts.displayBold, fontSize: 52, color: c.paper, marginTop: 6 }}>{merit}</Text>
        <T v="small" color={c.paper + "b3"} style={{ marginTop: 6, maxWidth: 260 }}>
          Earned by creating posts readers value. Reading more, completing a feed, and submitting ratings earn no points.
        </T>
        <View style={{ position: "absolute", right: 18, top: 18 }}>
          <Award size={40} color={c.paper + "40"} />
        </View>
      </View>

      <Card style={{ marginTop: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
          <T v="eyebrow" style={{ flex: 1 }}>Cred by topic</T>
          <T v="tiny" color={c.muted}>reputation · earned per topic</T>
        </View>
        <View style={{ gap: 10 }}>
          {TOPICS.map((t) => {
            const v = cred[t.id] ?? 0;
            return (
              <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <T v="small" color={c.body} style={{ width: 110 }} numberOfLines={1}>{t.name}</T>
                <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.paper2, overflow: "hidden" }}>
                  <View style={{ height: 6, borderRadius: 3, width: `${(Math.max(0, v) / maxCred) * 100}%`, backgroundColor: v > 0 ? c.value : "transparent" }} />
                </View>
                <Text style={{ width: 30, textAlign: "right", fontFamily: fonts.mono, fontSize: 12, color: c.ink }}>{v}</Text>
              </View>
            );
          })}
        </View>
      </Card>

      <Card style={{ marginTop: 16 }}>
        <T v="eyebrow">Your posting limit</T>
        <Text style={{ fontFamily: fonts.display, fontSize: 34, color: c.ink, marginTop: 6 }}>
          {quota.limit} <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: c.muted }}>posts / day</Text>
        </Text>
        <T v="small" color={c.body} style={{ marginTop: 6 }}>
          {quota.penalised ? "Reduced for 7 days because a recent post was marked junk." : "Every 3 posts that reach Stage 1 add one more. Clickbait reduces it — low traction never does."}
        </T>
      </Card>

      <Card style={{ marginTop: 16 }}>
        <T v="eyebrow">How you earn</T>
        <View style={{ flexDirection: "row", marginTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <View style={{ flex: 1 }} />
          <T v="tiny" color={c.muted} style={{ width: 90, textAlign: "right" }}>Merit</T>
          <T v="tiny" color={c.muted} style={{ width: 80, textAlign: "right" }}>Cred</T>
        </View>
        {EARN.map(({ Icon, t, merit: m, cred: cr, bad }) => {
          const tone = toneColors(c, bad ? "ember" : "value");
          return (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: tone.bg, alignItems: "center", justifyContent: "center" }}>
                  <Icon size={15} color={tone.fg} />
                </View>
                <T v="small" color={c.ink} style={{ flex: 1 }}>{t}</T>
              </View>
              <Text style={{ width: 90, textAlign: "right", fontFamily: fonts.mono, fontSize: 11.5, color: c.ink }}>{m}</Text>
              <Text style={{ width: 80, textAlign: "right", fontFamily: fonts.mono, fontSize: 11.5, color: bad ? c.ember : c.ink }}>{cr}</Text>
            </View>
          );
        })}
      </Card>

      <Card style={{ marginTop: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
          <T v="eyebrow" style={{ flex: 1 }}>History</T>
          <T v="tiny" color={c.muted}>{entries.length} entries</T>
        </View>
        {entries.map((e) => {
          const tone = e.amount < 0 ? toneColors(c, "ember") : e.currency === "cred" ? toneColors(c, "slate") : toneColors(c, "value");
          return (
            <View key={e.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.line }}>
              <View style={{ flex: 1 }}>
                {e.postId ? (
                  <Pressable onPress={() => router.push(`/studio/${e.postId}`)}>
                    <T v="small" color={c.ink} style={{ textDecorationLine: "underline" }}>{e.reason}</T>
                  </Pressable>
                ) : (
                  <T v="small" color={c.ink}>{e.reason}</T>
                )}
                <T v="tiny" color={c.muted} style={{ marginTop: 2 }}>
                  {timeAgo(e.at)}
                  {e.topic ? ` · ${TOPICS.find((t) => t.id === e.topic)?.name}` : ""}
                </T>
              </View>
              <View style={{ borderRadius: 999, backgroundColor: tone.bg, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ fontFamily: fonts.mono, fontSize: 11.5, color: tone.fg }}>
                  {e.amount > 0 ? "+" : ""}
                  {e.amount} {e.currency}
                </Text>
              </View>
            </View>
          );
        })}
        {!entries.length ? <T v="small" color={c.muted} style={{ paddingVertical: 10 }}>Nothing yet. Rewards arrive when readers find your posts worth their time.</T> : null}
      </Card>
    </Screen>
  );
}
