// Reach ladder, verdicts, ratings and charts (port of src/components/domain.tsx).
import { Gem, Minus, ThumbsDown, ThumbsUp } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import MarkdownDisplay from "react-native-markdown-display";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { STAGE_NAMES, betaPdf, verdictMeta, type Posterior } from "@/lib/scoring";
import type { RatingValue, Stage, Verdict } from "@/lib/types";
import { fonts, toneColors, useTheme } from "../theme";
import { Chip, T } from "./core";

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { c } = useTheme();
  const m = verdictMeta(verdict);
  const t = toneColors(c, m.tone);
  return (
    <Chip tone={m.tone}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.fg }} />
      <Text style={{ fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase", color: t.fg }}>{m.label}</Text>
    </Chip>
  );
}

export function MiniLadder({ stage, verdict }: { stage: Stage; verdict?: Verdict }) {
  const { c } = useTheme();
  const lit = verdict === "junk" ? c.ember : verdict === "stopped" ? c.muted : c.value;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3 }} accessibilityLabel={`Stage ${stage} of 3`}>
      {[0, 1, 2, 3].map((s) => (
        <View key={s} style={{ width: 5, height: 6 + s * 3.5, borderRadius: 1.5, backgroundColor: s <= stage ? lit : c.line2 }} />
      ))}
    </View>
  );
}

export function StageLadder({ stage, verdict, shown, target }: { stage: Stage; verdict: Verdict; shown: number; target: number }) {
  const { c } = useTheme();
  const stopped = verdict === "stopped" || verdict === "junk";
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
      {([0, 1, 2, 3] as Stage[]).map((s) => {
        const done = s < stage;
        const current = s === stage;
        const progress = current ? (s === 3 ? 1 : Math.min(1, shown / Math.max(1, target))) : done ? 1 : 0;
        const fill = current && stopped ? (verdict === "junk" ? c.ember : c.muted) : c.value;
        return (
          <View key={s} style={{ flex: 1, gap: 8 }}>
            <View style={{ height: 28 + s * 22, borderRadius: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper2, overflow: "hidden", justifyContent: "flex-end" }}>
              <View style={{ height: `${progress * 100}%`, backgroundColor: fill, opacity: done ? 1 : 0.85 }} />
              {current && !stopped && s < 3 ? <View style={{ position: "absolute", top: 6, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: c.value }} /> : null}
            </View>
            <View>
              <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 0.8, textTransform: "uppercase", color: current ? c.ink : c.muted }}>{s === 3 ? "Canon" : `Stage ${s}`}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 11, lineHeight: 14, color: c.muted }}>{STAGE_NAMES[s]}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function Markdown({ children, size = 16.5 }: { children: string; size?: number }) {
  const { c } = useTheme();
  const body = { fontFamily: fonts.serif, fontSize: size + 1, lineHeight: (size + 1) * 1.58, color: c.ink };
  return (
    <MarkdownDisplay
      onLinkPress={(url) => {
        Linking.openURL(url).catch(() => {});
        return false;
      }}
      style={{
        body,
        paragraph: { marginTop: 0, marginBottom: 14 },
        heading1: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: c.ink, marginTop: 10, marginBottom: 10 },
        heading2: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: c.ink, marginTop: 10, marginBottom: 8 },
        heading3: { fontFamily: fonts.display, fontSize: 17, lineHeight: 23, color: c.ink, marginTop: 8, marginBottom: 6 },
        strong: { fontFamily: fonts.serifMedium, fontWeight: "normal" },
        em: { fontFamily: fonts.serifItalic, fontStyle: "normal" },
        link: { color: c.value, textDecorationLine: "underline" },
        blockquote: { backgroundColor: c.paper2, borderLeftColor: c.value, borderLeftWidth: 3, paddingHorizontal: 12, paddingVertical: 6, marginVertical: 8 },
        code_inline: { fontFamily: fonts.mono, fontSize: 13.5, backgroundColor: c.paper2, color: c.ink, borderRadius: 4, paddingHorizontal: 4 },
        code_block: { fontFamily: fonts.mono, fontSize: 12.5, backgroundColor: c.paper2, color: c.ink, borderRadius: 10, padding: 12, borderWidth: 0 },
        fence: { fontFamily: fonts.mono, fontSize: 12.5, backgroundColor: c.paper2, color: c.ink, borderRadius: 10, padding: 12, borderWidth: 0 },
        bullet_list: { marginBottom: 12 },
        ordered_list: { marginBottom: 12 },
        list_item: { marginBottom: 4 },
        bullet_list_icon: { color: c.value, marginRight: 8 },
        ordered_list_icon: { color: c.muted, fontFamily: fonts.mono, marginRight: 8 },
        hr: { backgroundColor: c.line, marginVertical: 14 },
        table: { borderColor: c.line, borderRadius: 8, marginBottom: 12 },
        th: { backgroundColor: c.paper2, padding: 6 },
        td: { padding: 6, borderColor: c.line },
        tr: { borderColor: c.line },
        text: { color: c.ink },
      }}
    >
      {children}
    </MarkdownDisplay>
  );
}

export const RATING_OPTIONS: { value: RatingValue; label: string; sub: string; Icon: typeof ThumbsUp }[] = [
  { value: -1, label: "Wasted", sub: "Not worth it", Icon: ThumbsDown },
  { value: 0, label: "Meh", sub: "It was fine", Icon: Minus },
  { value: 1, label: "Worth it", sub: "Glad I read it", Icon: ThumbsUp },
  { value: 2, label: "Changed something", sub: "I'll use this", Icon: Gem },
];

export function RatingIcon({ value, size = 16, color }: { value: RatingValue; size?: number; color?: string }) {
  const o = RATING_OPTIONS.find((r) => r.value === value)!;
  return <o.Icon size={size} color={color} />;
}

export function RatingPicker({ value, onChange, compact }: { value?: RatingValue; onChange: (v: RatingValue) => void; compact?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {RATING_OPTIONS.map((o) => {
        const active = value === o.value;
        const wasted = o.value === -1;
        const bg = active ? (wasted ? c.ember : o.value === 2 ? c.value : c.ink) : c.card;
        const fg = active ? (o.value === 1 || o.value === 0 ? c.paper : c.onInk) : c.ink;
        const iconColor = active ? fg : wasted ? c.ember : o.value === 2 ? c.value : c.ink;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              onChange(o.value);
            }}
            style={({ pressed }) => ({
              width: compact ? "23.5%" : "48.5%",
              gap: 10,
              padding: 13,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: active ? bg : c.line,
              backgroundColor: bg,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <o.Icon size={18} color={iconColor} />
            <View>
              <Text style={{ fontFamily: fonts.sansSemi, fontSize: compact ? 12.5 : 14, lineHeight: 17, color: fg }} numberOfLines={compact ? 2 : 1}>
                {o.label}
              </Text>
              {!compact ? <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: active ? fg : c.muted, opacity: active ? 0.75 : 1 }}>{o.sub}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ConfidenceChart({ p, bar = 0.6, height = 170 }: { p: Posterior; bar?: number; height?: number }) {
  const { c } = useTheme();
  const W = 600;
  const H = height;
  const pad = { l: 8, r: 8, t: 14, b: 26 };
  const xs = Array.from({ length: 121 }, (_, i) => 0.0025 + (i / 120) * 0.995);
  const ys = xs.map((x) => betaPdf(x, p.alpha, p.beta));
  const yMax = Math.max(...ys, 1e-6);
  const X = (x: number) => pad.l + x * (W - pad.l - pad.r);
  const Y = (y: number) => H - pad.b - (y / yMax) * (H - pad.t - pad.b);
  const line = xs.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(ys[i]!).toFixed(1)}`).join(" ");
  const band = xs.filter((x) => x >= p.lower && x <= p.upper);
  const bandPath =
    band.length > 1
      ? `M${X(band[0]!)},${H - pad.b} ` + band.map((x) => `L${X(x).toFixed(1)},${Y(betaPdf(x, p.alpha, p.beta)).toFixed(1)}`).join(" ") + ` L${X(band[band.length - 1]!)},${H - pad.b} Z`
      : "";
  const above = p.lower >= bar;
  return (
    <Svg width="100%" height={H * 0.55} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <Line key={t} x1={X(t)} x2={X(t)} y1={pad.t} y2={H - pad.b} stroke={c.line} strokeDasharray="2 4" />
      ))}
      {[0, 0.5, 1].map((t) => (
        <SvgText key={`l${t}`} x={X(t)} y={H - 6} fontSize={18} fill={c.muted} textAnchor={t === 0 ? "start" : t === 1 ? "end" : "middle"}>
          {`${Math.round(t * 100)}%`}
        </SvgText>
      ))}
      {bandPath ? <Path d={bandPath} fill={above ? c.value : c.ochre} opacity={0.2} /> : null}
      <Path d={line} fill="none" stroke={above ? c.value : c.ink} strokeWidth={3} strokeLinejoin="round" />
      <Line x1={X(bar)} x2={X(bar)} y1={pad.t - 6} y2={H - pad.b} stroke={c.ember} strokeWidth={2} />
      <SvgText x={X(bar) + 8} y={pad.t + 8} fontSize={17} fill={c.ember}>{`PROMOTE ${Math.round(bar * 100)}%`}</SvgText>
      <Circle cx={X(p.lower)} cy={H - pad.b} r={6} fill={above ? c.value : c.ochre} />
      <Circle cx={X(p.upper)} cy={H - pad.b} r={6} fill={c.ink} />
    </Svg>
  );
}

export function RatingBars({ counts }: { counts: { wasted: number; meh: number; worth: number; changed: number } }) {
  const { c } = useTheme();
  const total = Math.max(1, counts.wasted + counts.meh + counts.worth + counts.changed);
  const rows = [
    { k: "changed", label: "Changed something", n: counts.changed, color: c.value, o: 1 },
    { k: "worth", label: "Worth it", n: counts.worth, color: c.value, o: 0.6 },
    { k: "meh", label: "Meh", n: counts.meh, color: c.ochre, o: 0.6 },
    { k: "wasted", label: "Wasted", n: counts.wasted, color: c.ember, o: 1 },
  ];
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <View key={r.k} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T v="small" style={{ width: 124 }}>{r.label}</T>
          <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.paper2, overflow: "hidden" }}>
            <View style={{ height: 10, width: `${(r.n / total) * 100}%`, backgroundColor: r.color, opacity: r.o, borderRadius: 5 }} />
          </View>
          <T v="mono" color={c.ink} style={{ width: 34, textAlign: "right" }}>{r.n}</T>
        </View>
      ))}
    </View>
  );
}

export function ProgressRing({ value, size = 92, stroke = 7, color, children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const { c } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} stroke={c.paper2} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} stroke={color ?? c.value} fill="none" strokeLinecap="round" strokeDasharray={`${circ}`} strokeDashoffset={circ * (1 - Math.min(1, value))} />
      </Svg>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>{children}</View>
    </View>
  );
}
