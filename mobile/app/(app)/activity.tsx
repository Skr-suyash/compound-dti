// Activity: replies, reach changes and rewards. No "someone liked your post" noise.
import { router } from "expo-router";
import { Award, Bell, MessageCircle, TrendingUp, TriangleAlert } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { activityFor, authorFor, useStore } from "@/lib/store";
import { timeAgo } from "@/lib/utils";
import { fonts, toneColors, useTheme, type Tone } from "@m/theme";
import { Avatar, Segmented, T } from "@m/ui/core";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";

const ICONS = {
  reply: { Icon: MessageCircle, tone: "slate" as Tone },
  reward: { Icon: Award, tone: "value" as Tone },
  verdict: { Icon: TrendingUp, tone: "value" as Tone },
  penalty: { Icon: TriangleAlert, tone: "ember" as Tone },
};

export const mobileHref = (href: string) => href.replace("#replies", "?replies=1");

export default function ActivityScreen() {
  const { c } = useTheme();
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const ledger = useStore((s) => s.ledger);
  const seenAt = useStore((s) => s.activitySeenAt);
  const markActivitySeen = useStore((s) => s.markActivitySeen);
  const [lastSeen] = useState(seenAt);
  const [filter, setFilter] = useState<"all" | "reply" | "reach">("all");
  const items = activityFor({ posts, user, ledger }).filter((i) => filter === "all" || (filter === "reply" ? i.kind === "reply" : i.kind !== "reply"));
  useEffect(() => {
    void markActivitySeen();
  }, [markActivitySeen]);
  return (
    <Screen header={<StackHeader title="Activity" />}>
      <PageTitle eyebrow="Activity" title="What happened while you were away." sub="Replies to your posts, how they're climbing, and what you've earned. No “someone liked your post” noise." />
      <Segmented
        options={[
          { value: "all", label: "All" },
          { value: "reply", label: "Replies" },
          { value: "reach", label: "Reach & rewards" },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <View style={{ marginTop: 16, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
        {items.map((it, i) => {
          const actor = it.actor ? authorFor(it.actor, user) : null;
          const { Icon, tone } = ICONS[it.kind];
          const t = toneColors(c, tone);
          const unread = it.at > lastSeen;
          return (
            <Pressable key={it.id} onPress={() => router.push(mobileHref(it.href) as never)} style={({ pressed }) => ({ flexDirection: "row", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.paper2 : unread ? c.valueSoft + "4d" : "transparent" })}>
              <View>
                {actor ? (
                  <Avatar name={actor.name} tone={actor.tone} size={40} />
                ) : (
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
                    <Icon size={18} color={t.fg} />
                  </View>
                )}
                {actor ? (
                  <View style={{ position: "absolute", right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.card, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
                    <Icon size={10} color={t.fg} />
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: c.ink }}>
                  {actor ? <Text style={{ fontFamily: fonts.sansSemi }}>{actor.name} </Text> : null}
                  {it.title}
                </Text>
                {it.body ? <T v="small" color={c.body} numberOfLines={2} style={{ marginTop: 3 }}>{it.body}</T> : null}
                <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>{timeAgo(it.at)}</T>
              </View>
              {unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.value, marginTop: 6 }} /> : null}
            </Pressable>
          );
        })}
        {items.length === 0 ? (
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 40 }}>
            <Bell size={22} color={c.muted} />
            <T v="small" color={c.muted}>Nothing here yet.</T>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
