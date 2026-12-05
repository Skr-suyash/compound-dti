// Moderation: review held and reported posts, tune the ranking thresholds, watch platform health.
import { router } from "expo-router";
import { Check, Flag, RotateCcw, ShieldAlert, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { DEFAULT_CONFIG, posteriorFor } from "@/lib/scoring";
import { PATTERN_LABELS, topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { AlgoConfig, Post } from "@/lib/types";
import { pct, timeAgo } from "@/lib/utils";
import { fonts, useTheme, type Tone } from "@m/theme";
import { Avatar, Button, Card, Chip, Empty, Segmented, T } from "@m/ui/core";
import { MiniLadder, VerdictBadge } from "@m/ui/domain";
import { PageTitle, Screen, StackHeader } from "@m/ui/layout";
import { QualityReview } from "@m/ui/review";
import { toast } from "@m/ui/toast";

type Tab = "queue" | "algorithm" | "health";
const TABS: { value: Tab; label: string }[] = [
  { value: "queue", label: "Queue" },
  { value: "algorithm", label: "Algorithm" },
  { value: "health", label: "Health" },
];

function QueueItem({ post }: { post: Post }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const adminDecide = useStore((s) => s.adminDecide);
  const author = authorFor(post.authorHandle, user);
  const p = posteriorFor(post.counts, 0.5);
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {post.status === "held" ? <Chip tone="ochre">Held for review</Chip> : null}
        {post.verdict === "junk" ? <Chip tone="ember">Junk verdict</Chip> : null}
        {post.reports > 0 ? (
          <Chip tone="muted">
            <Flag size={11} color={c.muted} /> {post.reports} reports
          </Chip>
        ) : null}
        <T v="tiny" color={c.muted} style={{ marginLeft: "auto" }}>{timeAgo(post.createdAt)}</T>
      </View>
      <Pressable onPress={() => router.push(`/p/${post.id}` as never)}>
        <T v="heading" style={{ fontSize: 17, lineHeight: 22 }}>{post.title}</T>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Avatar name={author.name} tone={author.tone} size={20} />
        <T v="small" color={c.body}>{author.name}</T>
        <T v="small" color={c.muted}>· {topicName(post.topic)}</T>
      </View>
      {post.body ? <T v="small" color={c.body} numberOfLines={4}>{post.body}</T> : null}
      <View style={{ borderRadius: 14, backgroundColor: c.paper2, padding: 12, gap: 8 }}>
        {post.ai.baitPatterns.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {post.ai.baitPatterns.map((b) => (
              <Chip key={b} tone="ember">{PATTERN_LABELS[b]}</Chip>
            ))}
          </View>
        ) : null}
        <T v="small" color={c.body}>{post.ai.explanation}</T>
        {p.n > 0 ? (
          <T v="tiny" color={c.muted}>
            {p.n} ratings · {pct(p.regret)} said wasted
          </T>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {post.status === "held" && post.quality?.outcome === "allow" ? (
          <Button
            size="sm"
            variant="outline"
            title="Approve"
            icon={<Check size={14} color={c.ink} />}
            onPress={() => {
              void adminDecide(post.id, "approve");
              toast({ title: "Approved", body: "The post now enters its first audience.", tone: "ink" });
            }}
          />
        ) : null}
        <Button
          size="sm"
          variant="danger"
          title="Remove"
          icon={<Trash2 size={14} color="#fff" />}
          onPress={() => {
            void adminDecide(post.id, "remove");
            toast({ title: "Removed", body: "The author can see the reason in their Studio.", tone: "ember" });
          }}
        />
      </View>
      <QualityReview key={post.quality?.revision} post={post} />
    </Card>
  );
}

function Slider({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(1);
  const fill = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const pick = (x: number) => {
    const raw = min + Math.max(0, Math.min(1, x / width)) * (max - min);
    const next = Math.round(raw / step) * step;
    const fixed = Number(next.toFixed(4));
    if (fixed !== value) onChange(fixed);
  };
  const nudge = (dir: 1 | -1) => onChange(Number(Math.max(min, Math.min(max, value + dir * step)).toFixed(4)));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="small" weight="semi" color={c.ink}>{label}</T>
          <T v="tiny" color={c.muted} style={{ marginTop: 2 }}>{hint}</T>
        </View>
        <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: c.ink }}>{format(value)}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => nudge(-1)} accessibilityLabel={`Decrease ${label}`} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 16, color: c.ink }}>−</Text>
        </Pressable>
        <View
          onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
          onResponderMove={(e) => pick(e.nativeEvent.locationX)}
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: format(value) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          style={{ flex: 1, height: 32, justifyContent: "center" }}
        >
          <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.paper2, overflow: "hidden" }}>
            <View style={{ width: `${fill * 100}%`, height: 6, backgroundColor: c.value }} />
          </View>
          <View pointerEvents="none" style={{ position: "absolute", left: fill * width - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: c.card, borderWidth: 2, borderColor: c.value }} />
        </View>
        <Pressable onPress={() => nudge(1)} accessibilityLabel={`Increase ${label}`} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 16, color: c.ink }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const CASES = [
  { label: "9-min explainer", counts: { worth: 17, changed: 0, meh: 0, wasted: 3 }, bait: false },
  { label: "“Secret trick” reel", counts: { worth: 6, changed: 0, meh: 0, wasted: 14 }, bait: true },
  { label: "Honest but thin", counts: { worth: 9, changed: 0, meh: 6, wasted: 5 }, bait: false },
];

function Preview({ cfg }: { cfg: AlgoConfig }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      {CASES.map((item) => {
        const p = posteriorFor(item.counts, 0.5);
        const n = p.n;
        const verdict =
          n < cfg.quorum
            ? "Not enough data"
            : p.upper < cfg.junkBar || (item.bait && p.upper < 0.55 && p.regret >= 0.3)
              ? "Junk"
              : p.lower >= cfg.promoteBar
                ? "Promoted"
                : p.upper < cfg.promoteBar
                  ? "Stopped"
                  : "Keep testing";
        const tone: Tone = verdict === "Promoted" ? "value" : verdict === "Junk" ? "ember" : verdict === "Stopped" ? "muted" : "ochre";
        return (
          <View key={item.label} style={{ borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, padding: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T v="small" weight="medium" color={c.ink} style={{ flex: 1 }}>{item.label}</T>
              <Chip tone={tone}>{verdict}</Chip>
            </View>
            <View style={{ marginTop: 12, height: 10, borderRadius: 5, backgroundColor: c.paper2 }}>
              <View style={{ position: "absolute", top: 0, bottom: 0, left: `${p.lower * 100}%`, width: `${(p.upper - p.lower) * 100}%`, borderRadius: 5, backgroundColor: c.value + "59" }} />
              <View style={{ position: "absolute", top: -3, bottom: -3, width: 2, left: `${cfg.promoteBar * 100}%`, backgroundColor: c.ember }} />
              <View style={{ position: "absolute", top: 1, width: 8, height: 8, marginLeft: -4, borderRadius: 4, left: `${p.mean * 100}%`, backgroundColor: c.ink }} />
            </View>
            <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted, marginTop: 8 }}>
              {item.counts.worth}/{n} worth it · range {pct(p.lower)}–{pct(p.upper)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const VERDICT_COLOR = { valuable: "value", testing: "slate", insufficient: "ochre", stopped: "line2", junk: "ember" } as const;

export default function AdminScreen() {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const posts = useStore((s) => s.posts);
  const config = useStore((s) => s.config);
  const setConfig = useStore((s) => s.setConfig);
  const [tab, setTab] = useState<Tab>("queue");

  if (user?.role !== "admin")
    return (
      <Screen header={<StackHeader title="Moderation" />}>
        <Empty title="Administrator access required" body="Only accounts listed as admins can review posts." action={<Button title="Back to today" variant="outline" onPress={() => router.replace("/feed" as never)} />} />
      </Screen>
    );

  const queue = posts
    .filter((p) => p.status === "held" || (p.status === "screened" && (p.reports > 0 || p.verdict === "junk")))
    .sort((a, b) => Number(b.status === "held") - Number(a.status === "held") || b.reports - a.reports);
  const removed = posts.filter((p) => p.status === "removed");
  const live = posts.filter((p) => p.status === "screened");
  const byVerdict = (["valuable", "testing", "insufficient", "stopped", "junk"] as const).map((v) => ({ v, n: live.filter((p) => p.verdict === v).length }));
  const byStage = ([0, 1, 2, 3] as const).map((s) => ({ s, n: live.filter((p) => p.stage === s).length }));
  const totals = live.reduce(
    (a, p) => ({
      r: a.r + p.counts.worth + p.counts.changed + p.counts.meh + p.counts.wasted,
      w: a.w + p.counts.worth + p.counts.changed,
      x: a.x + p.counts.wasted,
    }),
    { r: 0, w: 0, x: 0 },
  );
  const held = queue.filter((p) => p.status === "held").length;
  const share = (n: number) => `${(n / Math.max(1, live.length)) * 100}%` as const;

  return (
    <Screen header={<StackHeader title="Moderation" />}>
      <PageTitle eyebrow="Moderation" title="Keep it worth everyone’s time." sub="Review held and reported posts, tune the ranking thresholds, and watch the health of the platform." />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 }}>
        <ShieldAlert size={15} color={c.ochre} />
        <T v="small" color={c.body}>{held} awaiting review</T>
      </View>
      <Segmented options={TABS} value={tab} onChange={setTab} />

      {tab === "queue" ? (
        <View style={{ gap: 14, marginTop: 16 }}>
          {queue.map((p) => (
            <QueueItem key={p.id} post={p} />
          ))}
          {!queue.length ? (
            <Card>
              <T v="title" center style={{ fontSize: 20 }}>Queue is clear.</T>
              <T v="small" color={c.muted} center style={{ marginTop: 6 }}>Nothing needs a human decision right now.</T>
            </Card>
          ) : null}
          {removed.length ? (
            <View style={{ marginTop: 10 }}>
              <T v="eyebrow" style={{ marginBottom: 8 }}>Removed ({removed.length})</T>
              <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                {removed.map((p, i) => (
                  <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                    <T v="small" color={c.body} numberOfLines={1} style={{ flex: 1 }}>{p.title}</T>
                    <Pressable onPress={() => void useStore.getState().adminDecide(p.id, "restore")} style={{ flexDirection: "row", alignItems: "center", gap: 4 }} hitSlop={6}>
                      <RotateCcw size={13} color={c.value} />
                      <T v="tiny" weight="medium" color={c.value}>Restore</T>
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {tab === "algorithm" ? (
        <View style={{ gap: 16, marginTop: 16 }}>
          <Card style={{ gap: 22 }}>
            <Slider label="Promotion bar" hint="Pessimistic worth-it estimate needed to climb a stage" value={config.promoteBar} min={0.5} max={0.8} step={0.01} format={pct} onChange={(v) => void setConfig({ promoteBar: v })} />
            <Slider label="Quorum" hint="Minimum ratings before any verdict (protects new posts)" value={config.quorum} min={5} max={30} step={1} format={(v) => `${v} ratings`} onChange={(v) => void setConfig({ quorum: v })} />
            <Slider label="Junk bar" hint="Optimistic estimate below which a post is junk" value={config.junkBar} min={0.25} max={0.5} step={0.01} format={pct} onChange={(v) => void setConfig({ junkBar: v })} />
            <Slider label="Discovery share" hint="Slots in each feed reserved for untested posts" value={config.discoveryShare} min={0.1} max={0.6} step={0.01} format={pct} onChange={(v) => void setConfig({ discoveryShare: v })} />
            <Slider label="Daily feed size" hint="Posts per day before the feed ends" value={config.feedSize} min={6} max={20} step={1} format={(v) => `${v} posts`} onChange={(v) => void setConfig({ feedSize: v })} />
            <Slider label="Base posting limit" hint="Posts per day for a new account" value={config.dailyQuota} min={1} max={10} step={1} format={(v) => `${v} / day`} onChange={(v) => void setConfig({ dailyQuota: v })} />
            <Button variant="ghost" size="sm" title="Reset to defaults" icon={<RotateCcw size={14} color={c.ink} />} onPress={() => void setConfig(DEFAULT_CONFIG)} style={{ alignSelf: "flex-start" }} />
          </Card>
          <Card>
            <T v="eyebrow">Live preview</T>
            <T v="small" color={c.body} style={{ marginTop: 6 }}>How the current thresholds would judge three example posts. Bars show the 90% confidence range; the red line is the promotion bar.</T>
            <Preview cfg={config} />
          </Card>
        </View>
      ) : null}

      {tab === "health" ? (
        <View style={{ gap: 14, marginTop: 16 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Card style={{ flex: 1 }}>
              <T v="eyebrow">Worth-it rate</T>
              <T v="display" color={c.value} style={{ fontSize: 30, marginTop: 6 }}>{pct(totals.w / Math.max(1, totals.r))}</T>
              <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>{totals.r.toLocaleString("en-IN")} ratings across {live.length} live posts</T>
            </Card>
            <Card style={{ flex: 1 }}>
              <T v="eyebrow">Regret rate</T>
              <T v="display" color={c.ember} style={{ fontSize: 30, marginTop: 6 }}>{pct(totals.x / Math.max(1, totals.r))}</T>
              <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>of ratings were “wasted” — target under 10%</T>
            </Card>
          </View>
          <Card>
            <T v="eyebrow">Caught by moderation</T>
            <T v="display" style={{ fontSize: 30, marginTop: 6 }}>{posts.filter((p) => p.verdict === "junk" || p.status === "held" || p.status === "removed").length}</T>
            <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>junk, held or removed posts</T>
          </Card>
          <Card>
            <T v="eyebrow">Posts by verdict</T>
            <View style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", backgroundColor: c.paper2, marginTop: 12 }}>
              {byVerdict.map(({ v, n }) => (
                <View key={v} style={{ width: share(n), backgroundColor: c[VERDICT_COLOR[v]] }} />
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
              {byVerdict.map(({ v, n }) => (
                <View key={v} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <VerdictBadge verdict={v} />
                  <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: c.muted }}>{n}</Text>
                </View>
              ))}
            </View>
          </Card>
          <Card>
            <T v="eyebrow">Ladder distribution</T>
            <View style={{ gap: 10, marginTop: 12 }}>
              {byStage.map(({ s, n }) => (
                <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 70, flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MiniLadder stage={s} />
                    <T v="tiny" color={c.body}>{s === 3 ? "Canon" : `S${s}`}</T>
                  </View>
                  <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.paper2, overflow: "hidden" }}>
                    <View style={{ width: share(n), height: 8, backgroundColor: c.value }} />
                  </View>
                  <Text style={{ width: 28, textAlign: "right", fontFamily: fonts.mono, fontSize: 12, color: c.muted }}>{n}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={() => router.push("/explore" as never)} style={{ marginTop: 14 }}>
              <T v="small" weight="medium" color={c.value}>Browse the Canon →</T>
            </Pressable>
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
