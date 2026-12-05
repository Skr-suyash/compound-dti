// Studio detail: reasons, reach ladder, confidence, ratings, history, screening, and the reader simulator.
import { router, useLocalSearchParams } from "expo-router";
import { Bookmark, Eye, Play, Square, Users } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { posteriorFor, STAGE_NAMES, STAGE_QUORUM } from "@/lib/scoring";
import { PATTERN_LABELS, topicName } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { RatingValue } from "@/lib/types";
import { pct, timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "@m/theme";
import { Button, Chip, Empty, Meter, T } from "@m/ui/core";
import { ConfidenceChart, RatingBars, StageLadder, VerdictBadge } from "@m/ui/domain";
import { Screen, StackHeader } from "@m/ui/layout";
import { PostMedia, PostThumb } from "@m/ui/media";
import { QualityReview } from "@m/ui/review";
import { ValueEvidenceCard } from "@m/ui/social";
import { toast } from "@m/ui/toast";

const MOODS = [
  { id: "loved", label: "Readers love it", weights: [0.04, 0.08, 0.58, 0.3] },
  { id: "mixed", label: "Mixed reactions", weights: [0.2, 0.3, 0.38, 0.12] },
  { id: "disliked", label: "Readers feel baited", weights: [0.62, 0.2, 0.15, 0.03] },
] as const;
const VALUES: RatingValue[] = [-1, 0, 1, 2];

function pick(weights: readonly number[]): RatingValue {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]!;
    if (r <= acc) return VALUES[i]!;
  }
  return 1;
}

function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T v="eyebrow" style={{ flex: 1 }}>{title}</T>
        {right}
      </View>
      {children}
    </View>
  );
}

export default function StudioPostScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const post = useStore((s) => s.posts.find((p) => p.id === id));
  const config = useStore((s) => s.config);
  const simulateRating = useStore((s) => s.simulateRating);
  const demoTools = useStore((s) => s.demoTools);
  const user = useStore((s) => s.user);
  const [mood, setMood] = useState<(typeof MOODS)[number]["id"]>("loved");
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<RatingValue[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);

  if (!post || (post.authorHandle !== user?.handle && user?.role !== "admin"))
    return (
      <Screen header={<StackHeader title="Studio" />}>
        <Empty title="Post not found." action={<Button size="sm" variant="outline" title="Back to Studio" onPress={() => router.replace("/studio")} />} />
      </Screen>
    );

  const p = posteriorFor(post.counts, 0.5);
  const latest = [...post.events].reverse().find((e) => e.rule !== "screened") ?? post.events[post.events.length - 1];
  const finalState = post.verdict === "stopped" || post.verdict === "junk" || post.stage === 3;
  const stageQuorum = Math.min(STAGE_QUORUM[post.stage], config.quorum);
  const pending = post.ai.engine === "pending";
  const run = () => {
    if (!demoTools || running || finalState || post.status !== "screened") return;
    setRunning(true);
    setLog([]);
    const weights = MOODS.find((m) => m.id === mood)!.weights;
    let n = 0;
    let inFlight = false;
    timer.current = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      const v = pick(weights);
      const d = await simulateRating(post.id, v);
      inFlight = false;
      setLog((l) => [...l.slice(-23), v]);
      n++;
      if (d?.action === "promote") toast({ title: d.stage === 3 ? "Entered the Canon" : `Reached Stage ${d.stage}`, body: "Readers' confidence cleared the bar." });
      else if (d?.action === "stop") {
        toast({ title: "Stopped climbing", body: "Not enough readers found it worth their time. No penalty.", tone: "ink" });
        stop();
      } else if (d?.action === "junk") {
        toast({ title: "Marked as junk", body: "Readers clearly said it wasted their time.", tone: "ember" });
        stop();
      }
      if (n >= 12) stop();
    }, 260);
  };
  const toneOf = post.verdict === "junk" ? { bg: c.emberSoft, dot: c.ember } : post.verdict === "stopped" ? { bg: c.paper2, dot: c.muted } : { bg: c.valueSoft, dot: c.value };
  const big = { fontFamily: fonts.display, fontSize: 22, color: c.ink } as const;

  return (
    <Screen header={<StackHeader title="Studio" />}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <T v="eyebrow">{topicName(post.topic)}</T>
        <T v="tiny" color={c.muted}>Published {timeAgo(post.createdAt)}</T>
        <VerdictBadge verdict={post.verdict} />
      </View>
      <T v="display" style={{ marginTop: 10, fontSize: 28, lineHeight: 33 }}>{post.title}</T>
      <Pressable onPress={() => router.push((post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`) as never)} style={{ marginTop: 10 }}>
        <T v="small" weight="medium" color={c.value}>View as a reader →</T>
      </Pressable>

      {latest && latest.rule !== "screened" ? (
        <View style={{ flexDirection: "row", gap: 12, marginTop: 20, borderRadius: 18, backgroundColor: toneOf.bg, padding: 16 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: toneOf.dot, marginTop: 6 }} />
          <View style={{ flex: 1 }}>
            <T v="body" color={c.ink}>{latest.message}</T>
            <T v="tiny" color={c.muted} style={{ marginTop: 4 }}>
              {timeAgo(latest.at)} · rule: {latest.rule.replace("_", " ")}
            </T>
          </View>
        </View>
      ) : null}

      <View style={{ gap: 16, marginTop: 20 }}>
        <QualityReview key={post.quality?.revision} post={post} />
        <ValueEvidenceCard post={post} />

        {demoTools ? (
          <View style={{ borderRadius: 22, backgroundColor: "#0f1b2a", padding: 18, gap: 12 }}>
            <T v="eyebrow" color="#3CC7A4">Live demo</T>
            <T v="title" color="#ede8dd" style={{ fontSize: 21 }}>Simulate readers</T>
            <T v="small" color="#ede8ddb3">Sends simulated ratings through the real scoring engine. Watch the curve tighten and the verdict update.</T>
            {MOODS.map((m) => (
              <Pressable key={m.id} onPress={() => setMood(m.id)} style={{ flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, borderColor: mood === m.id ? "#3CC7A4" : "#ede8dd26", backgroundColor: mood === m.id ? "#3CC7A41a" : "transparent", paddingHorizontal: 14, paddingVertical: 12 }}>
                <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13.5, color: mood === m.id ? "#ede8dd" : "#ede8ddb3" }}>{m.label}</Text>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: mood === m.id ? "#3CC7A4" : "#ede8dd33" }} />
              </Pressable>
            ))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, minHeight: 18 }}>
              {log.map((v, i) => (
                <View key={i} style={{ width: 18, height: 18, borderRadius: 5, backgroundColor: v === -1 ? "#F08A4B" : v === 0 ? "#ede8dd40" : v === 1 ? "#3CC7A499" : "#3CC7A4" }} />
              ))}
            </View>
            {running ? (
              <Button variant="outline" title="Stop" icon={<Square size={14} color={c.ink} />} onPress={stop} />
            ) : (
              <Button variant="accent" title="Send 12 readers" icon={<Play size={14} color="#fff" />} disabled={finalState || post.status !== "screened"} onPress={run} />
            )}
            {finalState ? <T v="tiny" color="#ede8dd99">{post.stage === 3 ? "This post is in the Canon — its climb is complete." : "This post has a final verdict at this stage."}</T> : null}
          </View>
        ) : null}

        {post.media ? (
          <Panel
            title={post.type === "spark" ? "Your Spark" : post.type === "video" ? "Video" : "Image"}
            right={
              post.type === "spark" ? (
                <Pressable onPress={() => router.push(`/sparks/${post.id}`)}>
                  <T v="small" weight="medium" color={c.value}>Play →</T>
                </Pressable>
              ) : undefined
            }
          >
            {post.media.kind === "spark" ? (
              <>
                <Pressable onPress={() => router.push(`/sparks/${post.id}`)}>
                  <PostThumb post={post} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 16 }} />
                </Pressable>
                {post.media.scenes.map((sc, i) => (
                  <View key={i} style={{ flexDirection: "row", gap: 10 }}>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: c.muted, marginTop: 2 }}>{String(i + 1).padStart(2, "0")}</Text>
                    <T v="small" color={c.body} style={{ flex: 1 }}>{sc.text}</T>
                  </View>
                ))}
              </>
            ) : (
              <PostMedia post={post} variant="full" />
            )}
          </Panel>
        ) : null}

        <Panel title="Reach ladder" right={<T v="tiny" color={c.muted}>{post.stage === 3 ? "Canon" : `Stage ${post.stage} · ${STAGE_NAMES[post.stage]}`}</T>}>
          <StageLadder stage={post.stage} verdict={post.verdict} shown={post.stageShown} target={post.stageTarget} />
          {post.stage < 3 ? (
            <View style={{ gap: 12 }}>
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: "row" }}>
                  <T v="small" color={c.body} style={{ flex: 1 }}>Readers reached this stage</T>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: c.ink }}>{post.stageShown}/{post.stageTarget}</Text>
                </View>
                <Meter value={post.stageShown / Math.max(1, post.stageTarget)} tone="ink" />
              </View>
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: "row" }}>
                  <T v="small" color={c.body} style={{ flex: 1 }}>Ratings needed for a verdict</T>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: c.ink }}>{Math.min(post.stageRatings, stageQuorum)}/{stageQuorum}</Text>
                </View>
                <Meter value={Math.min(1, post.stageRatings / Math.max(1, stageQuorum))} />
              </View>
            </View>
          ) : null}
        </Panel>

        <Panel title="Confidence in its worth-it rate" right={<Chip tone={p.lower >= config.promoteBar ? "value" : "muted"}>{p.lower >= config.promoteBar ? "Above bar" : "Below bar"}</Chip>}>
          <ConfidenceChart p={p} bar={config.promoteBar} />
          <View style={{ flexDirection: "row" }}>
            {(
              [
                [p.lower, "Pessimistic estimate"],
                [p.mean, "Best estimate"],
                [p.upper, "Optimistic estimate"],
              ] as const
            ).map(([v, l]) => (
              <View key={l} style={{ flex: 1 }}>
                <Text style={big}>{pct(v)}</Text>
                <T v="tiny" color={c.muted}>{l}</T>
              </View>
            ))}
          </View>
          <T v="small" color={c.body}>
            A post climbs only when the <Text style={{ fontFamily: fonts.sansSemi, color: c.ink }}>pessimistic</Text> estimate clears {pct(config.promoteBar)}. With few ratings the curve is wide, so uncertain posts keep being shown instead of buried.
          </T>
        </Panel>

        <Panel title="How readers rated it" right={<T v="tiny" color={c.muted}>{p.n} ratings</T>}>
          <RatingBars counts={post.counts} />
        </Panel>

        <Panel title="History">
          {[...post.events].reverse().map((e, i) => (
            <View key={`${e.at}-${i}`} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 11, height: 11, borderRadius: 6, marginTop: 4, backgroundColor: e.to === "junk" ? c.ember : e.to === "stopped" ? c.muted : e.rule === "screened" ? c.line2 : c.value }} />
              <View style={{ flex: 1 }}>
                <T v="small" color={c.ink}>{e.message}</T>
                <T v="tiny" color={c.muted}>{timeAgo(e.at)}</T>
              </View>
            </View>
          ))}
          {post.events.length === 0 ? <T v="small" color={c.muted}>Screening in progress…</T> : null}
        </Panel>

        <Panel
          title="Screening"
          right={
            pending ? (
              <Chip tone="ochre">{post.quality?.outcome === "pending" ? "Checking" : "Needs review"}</Chip>
            ) : (
              <Chip tone={post.quality?.outcome === "flag" ? "ember" : post.quality?.outcome === "review" ? "ochre" : "value"}>
                {post.isSeed ? "Illustrative" : post.quality?.outcome === "flag" ? "Flagged" : post.quality?.outcome === "review" ? "Needs review" : "Reviewed"}
              </Chip>
            )
          }
        >
          {pending ? (
            <T v="small" color={c.body}>{post.quality?.reason ?? "Waiting for the configured quality reviewer. The creator review panel above shows the actual job status."}</T>
          ) : (
            <>
              {(
                [
                  ["Promise vs. delivery", post.ai.promiseDelivery],
                  ["Information density", post.ai.infoDensity],
                  ["Originality", post.ai.originality],
                ] as const
              ).map(([label, v]) => (
                <View key={label} style={{ gap: 6 }}>
                  <View style={{ flexDirection: "row" }}>
                    <T v="small" color={c.body} style={{ flex: 1 }}>{label}</T>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: c.ink }}>{v.toFixed(2)}</Text>
                  </View>
                  <Meter value={v} tone={v < 0.35 ? "ember" : v < 0.6 ? "ochre" : "value"} />
                </View>
              ))}
              {post.ai.baitPatterns.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {post.ai.baitPatterns.map((b) => (
                    <Chip key={b} tone="ember">{PATTERN_LABELS[b]}</Chip>
                  ))}
                </View>
              ) : null}
              <Text style={{ fontFamily: fonts.serifItalic, fontSize: 15, lineHeight: 22, color: c.body }}>“{post.ai.explanation}”</Text>
            </>
          )}
        </Panel>

        <Panel title="Engagement">
          <View style={{ flexDirection: "row" }}>
            {(
              [
                [Eye, post.impressions, "shown"],
                [Users, p.n, "rated"],
                [Bookmark, post.saves, "saved"],
              ] as const
            ).map(([Icon, n, l]) => (
              <View key={l} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                <Icon size={16} color={c.muted} />
                <Text style={big}>{n}</Text>
                <T v="tiny" color={c.muted}>{l}</T>
              </View>
            ))}
          </View>
          <T v="small" color={c.muted}>There are no like counts or follower numbers on Compound. Reach depends only on whether readers found it worth their time.</T>
        </Panel>

        <Button variant="outline" title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace("/studio"))} />
      </View>
    </Screen>
  );
}
