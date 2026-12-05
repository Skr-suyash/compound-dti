// Time well spent: less time, better time.
import { Text, View } from "react-native";
import { topicName } from "@/lib/seed";
import { todayStat, useStore } from "@/lib/store";
import type { DayStat, TopicId } from "@/lib/types";
import { pct } from "@/lib/utils";
import { fonts, useTheme } from "@m/theme";
import { Card, T } from "@m/ui/core";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";

function fmtMinutes(m: number) {
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

export default function WellbeingScreen() {
  const { c } = useTheme();
  const state = useStore();
  const today = todayStat(state);
  const all: DayStat[] = [...state.history.filter((h) => h.date !== today?.date), ...(today ? [today] : [])].slice(-28);
  const week = all.slice(-7);
  const prevWeek = all.slice(-14, -7);
  const weekMinutes = week.reduce((a, d) => a + d.minutes, 0);
  const prevMinutes = prevWeek.reduce((a, d) => a + d.minutes, 0);
  const ratingCount = week.reduce((n, d) => n + (d.ratingCount ?? 0), 0);
  const worth = ratingCount ? week.reduce((n, d) => n + (d.worthCount ?? 0), 0) / ratingCount : 0;
  const byTopic: Partial<Record<TopicId, number>> = {};
  for (const d of week) for (const [t, m] of Object.entries(d.byTopic)) byTopic[t as TopicId] = (byTopic[t as TopicId] ?? 0) + (m ?? 0);
  const topicRows = Object.entries(byTopic).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)) as [TopicId, number][];
  const topicTotal = Math.max(1, topicRows.reduce((a, [, m]) => a + m, 0));
  const chart = all.slice(-14).map((d) => ({
    day: new Date(`${d.date}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2),
    date: d.date,
    minutes: d.minutes,
    caughtUp: state.receipts.some((r) => r.day === d.date),
  }));
  const maxMin = Math.max(10, ...chart.map((d) => d.minutes));
  const pad = (new Date(`${all[0]?.date ?? "2026-01-01"}T12:00:00`).getDay() + 6) % 7;
  const cell = { width: "12.4%", aspectRatio: 1, borderRadius: 8 } as const;
  const big = { fontFamily: fonts.displayBold, fontSize: 36, color: c.ink, marginTop: 6 } as const;
  return (
    <Screen header={<StackHeader title="Time well spent" />}>
      <PageTitle eyebrow="Time well spent" title="Less time. Better time." sub="Compound measures whether your time was worth it — not how much of it we captured." />
      <View style={{ gap: 12 }}>
        <Card>
          <T v="eyebrow">This week</T>
          <Text style={big}>{fmtMinutes(weekMinutes)}</Text>
          <T v="small" color={weekMinutes <= prevMinutes ? c.value : c.body} style={{ marginTop: 6 }}>
            {prevMinutes ? `${weekMinutes <= prevMinutes ? "↓" : "↑"} ${fmtMinutes(Math.abs(weekMinutes - prevMinutes))} vs last week` : "Your first week"}
          </T>
        </Card>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Card style={{ flex: 1 }}>
            <T v="eyebrow">Rated worth it</T>
            <Text style={big}>{pct(worth)}</Text>
            <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>of items you rated this week</T>
          </Card>
          <Card style={{ flex: 1 }}>
            <T v="eyebrow">Finished on your terms</T>
            <Text style={big}>{state.receipts.length}</Text>
            <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>saved session receipts · no streaks or completion targets</T>
          </Card>
        </View>

        <Card>
          <T v="eyebrow">Minutes per day · last 14 days</T>
          <View style={{ flexDirection: "row", gap: 14, marginTop: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: c.value }} />
              <T v="tiny" color={c.muted}>session ended</T>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: c.line2 }} />
              <T v="tiny" color={c.muted}>no session receipt</T>
            </View>
          </View>
          <View style={{ height: 150, flexDirection: "row", alignItems: "flex-end", gap: 5, marginTop: 16 }}>
            {chart.map((d) => (
              <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                {d.minutes ? <Text style={{ fontFamily: fonts.mono, fontSize: 8.5, color: c.muted }}>{d.minutes}</Text> : null}
                <View accessibilityLabel={`${d.date}: ${d.minutes} minutes`} style={{ width: "100%", maxWidth: 22, height: Math.max(2, (d.minutes / maxMin) * 110), borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: d.caughtUp ? c.value : c.line2 }} />
                <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: c.muted }}>{d.day}</Text>
              </View>
            ))}
            {!chart.length ? <T v="small" color={c.muted}>No reading recorded yet.</T> : null}
          </View>
        </Card>

        <Card>
          <T v="eyebrow">Where your time went</T>
          <View style={{ gap: 12, marginTop: 12 }}>
            {topicRows.map(([t, m]) => (
              <View key={t}>
                <View style={{ flexDirection: "row", marginBottom: 5 }}>
                  <T v="small" color={c.ink} style={{ flex: 1 }}>{topicName(t)}</T>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 11.5, color: c.muted }}>{fmtMinutes(m)}</Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: c.paper2 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.value, width: `${(m / topicTotal) * 100}%` }} />
                </View>
              </View>
            ))}
            {!topicRows.length ? <T v="small" color={c.muted}>Nothing this week yet.</T> : null}
          </View>
        </Card>

        <Card>
          <T v="eyebrow">Last four weeks</T>
          <T v="small" color={c.muted} style={{ marginTop: 4, marginBottom: 12 }}>Squares show recorded reading activity. Empty days carry no penalty.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "flex-start" }}>
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <View key={`h${i}`} style={{ ...cell, aspectRatio: undefined, alignItems: "center" }}>
                <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: c.muted }}>{d}</Text>
              </View>
            ))}
            {Array.from({ length: pad }, (_, i) => (
              <View key={`pad-${i}`} style={cell} />
            ))}
            {all.map((d) => (
              <View key={d.date} accessibilityLabel={`${d.date} · ${d.minutes} min`} style={{ ...cell, backgroundColor: d.minutes > 0 ? c.value + "66" : c.paper2, borderWidth: d.date === today?.date ? 2 : 0, borderColor: c.ink }} />
            ))}
          </View>
        </Card>
      </View>
    </Screen>
  );
}
