// Circles: small interest groups. No trending scoreboard.
import { router } from "expo-router";
import { ArrowUpRight, Check, CircleDot, Plus, Users } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { CIRCLES, topicName } from "@/lib/seed";
import { useStore } from "@/lib/store";
import { fonts, toneColors, useTheme } from "@m/theme";
import { T } from "@m/ui/core";
import { Screen } from "@m/ui/layout";
import { circleTone } from "@m/ui/social";

export const CIRCLE_DESCRIPTIONS: Record<string, string> = {
  "common-room": "Small joys, funny observations, and the things that made your day.",
  "creative-corner": "Sketchbook experiments, weekend projects, and art in progress.",
  "jee-physics": "Trade an explanation. Ask the question you were afraid to ask.",
  "dsa-daily": "Small coding wins and better ways to think through a problem.",
  "placement-prep": "Honest experiences and practical help for your next step.",
  "design-crit": "Bring something unfinished. Leave with a new perspective.",
  "first-salary": "Real conversations about money, without the overnight-rich promises.",
};

export default function CirclesScreen() {
  const { c } = useTheme();
  const joined = useStore((s) => s.circles);
  const stats = useStore((s) => s.circleStats);
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <CircleDot size={13} color={c.value} />
            <T v="eyebrow" color={c.value}>Common ground</T>
          </View>
          <T v="display" style={{ marginTop: 10, fontSize: 31, lineHeight: 35 }}>
            Find your kind{"\n"}of people<T v="display" color={c.value} style={{ fontSize: 31, lineHeight: 35 }}>.</T>
          </T>
        </View>
        <View style={{ borderRadius: 999, backgroundColor: c.paper2, paddingHorizontal: 11, paddingVertical: 5 }}>
          <T v="tiny" color={c.body}>{joined.length} joined</T>
        </View>
      </View>
      <T v="body" color={c.body} style={{ marginTop: 10 }}>
        A shared interest is a good place to start. Small conversations, creative detours, and people who get it.
      </T>
      <View style={{ gap: 16, marginTop: 22 }}>
        {CIRCLES.map((circle, i) => {
          const on = joined.includes(circle.id);
          const tone = toneColors(c, circleTone(circle.cls));
          const members = stats[circle.id]?.members ?? 0;
          return (
            <View key={circle.id} style={{ overflow: "hidden", borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
              <Pressable onPress={() => router.push(`/circles/${circle.id}`)} accessibilityLabel={`Visit ${circle.name}`} style={{ height: 112, alignItems: "center", justifyContent: "center", backgroundColor: tone.bg }}>
                <View style={{ position: "absolute", width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: tone.fg + "22", top: -60, right: -40 }} />
                <View style={{ width: 62, height: 62, borderRadius: 22, backgroundColor: c.card + "8c", alignItems: "center", justifyContent: "center", transform: [{ rotate: i % 2 ? "-6deg" : "6deg" }] }}>
                  <Text style={{ fontFamily: fonts.displayBold, fontSize: 22, color: tone.fg }}>{circle.short}</Text>
                </View>
                <View style={{ position: "absolute", top: 12, right: 12 }}>
                  <ArrowUpRight size={16} color={tone.fg} />
                </View>
              </Pressable>
              <View style={{ padding: 16 }}>
                <T v="eyebrow" style={{ fontSize: 10 }}>{topicName(circle.topic)}</T>
                <Pressable onPress={() => router.push(`/circles/${circle.id}`)}>
                  <T v="heading" style={{ marginTop: 4, fontSize: 18 }}>{circle.name}</T>
                </Pressable>
                <T v="small" color={c.body} style={{ marginTop: 6 }}>{CIRCLE_DESCRIPTIONS[circle.id]}</T>
                <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14 }}>
                  <Users size={13} color={c.muted} />
                  <T v="tiny" color={c.muted} style={{ marginLeft: 5, flex: 1 }}>
                    {members} {members === 1 ? "member" : "members"}
                  </T>
                  <Pressable
                    onPress={() => void useStore.getState().toggleCircle(circle.id)}
                    accessibilityState={{ selected: on }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, backgroundColor: on ? c.valueSoft : c.ink, paddingHorizontal: 13, paddingVertical: 8 }}
                  >
                    {on ? <Check size={13} color={c.value} /> : <Plus size={13} color={c.paper} />}
                    <Text style={{ fontFamily: fonts.sansMedium, fontSize: 12, color: on ? c.value : c.paper }}>{on ? "Joined" : "Join Circle"}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </View>
      <T v="tiny" color={c.muted} center style={{ marginTop: 24 }}>No trending scoreboard. Just something in common.</T>
    </Screen>
  );
}
