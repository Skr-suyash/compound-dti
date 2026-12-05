// Social pieces and reflections (port of src/components/social.tsx and value-reflection.tsx).
import { router } from "expo-router";
import { ArrowUpRight, Check, Clock, FileText, MessageCircle, ShieldCheck, ThumbsUp, Users, X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { VALUE_REASONS, type ValueReason } from "@/lib/intentions";
import { posteriorFor } from "@/lib/scoring";
import { AUTHORS, CIRCLES, topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { Post, RatingValue } from "@/lib/types";
import { excerpt, hashString, mulberry32, timeAgo } from "@/lib/utils";
import { fonts, toneColors, useTheme, type Tone } from "../theme";
import { Avatar, Button, Card, Input, T } from "./core";
import { CoverArt } from "./media";
import { toast } from "./toast";

const PEOPLE = AUTHORS.filter((a) => !["motivationking", "viral.facts"].includes(a.handle));

export function circleTone(cls: string): Tone {
  const m = /text-(value|ember|ochre|slate|ink|muted)/.exec(cls);
  return (m?.[1] as Tone) ?? "ink";
}

export function postHref(post: Post) {
  return post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`;
}

/* ------------------------------- Polls ------------------------------- */

export function PollView({ post }: { post: Post }) {
  const { c } = useTheme();
  const myVote = useStore((s) => s.votes[post.id]);
  const vote = useStore((s) => s.vote);
  if (post.media?.kind !== "poll") return null;
  const total = post.media.options.reduce((a, o) => a + o.votes, 0);
  const voted = myVote !== undefined;
  const max = Math.max(...post.media.options.map((o) => o.votes));
  return (
    <View style={{ gap: 8 }}>
      {post.media.options.map((o, i) => {
        const pct = total ? Math.round((o.votes / total) * 100) : 0;
        const mine = myVote === i;
        return (
          <Pressable
            key={o.label}
            onPress={() => vote(post.id, i)}
            style={{ height: 46, borderRadius: 12, borderWidth: 1, borderColor: voted ? (mine ? c.value : c.line) : c.line2, overflow: "hidden", justifyContent: "center", paddingHorizontal: 14 }}
          >
            {voted ? (
              <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${pct}%`, backgroundColor: mine ? c.valueSoft : c.paper2, opacity: mine || o.votes === max ? 1 : 0.7 }} />
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                {mine ? <Check size={15} color={c.value} strokeWidth={3} /> : null}
                <Text numberOfLines={1} style={{ fontFamily: mine ? fonts.sansSemi : fonts.sans, fontSize: 14, color: mine ? c.value : c.ink }}>
                  {o.label}
                </Text>
              </View>
              {voted ? <Text style={{ fontFamily: fonts.mono, fontSize: 12.5, color: c.ink }}>{pct}%</Text> : null}
            </View>
          </Pressable>
        );
      })}
      <T v="tiny" style={{ paddingTop: 2 }}>
        {total.toLocaleString("en-IN")} votes · {voted ? "you can change your vote" : "vote to see results"}
      </T>
    </View>
  );
}

/* ---------------------------- Social proof ---------------------------- */

function ratersFor(post: Post) {
  const rnd = mulberry32(hashString(post.id));
  const pool = PEOPLE.filter((a) => a.handle !== post.authorHandle);
  const picked: typeof pool = [];
  while (picked.length < 3 && pool.length) picked.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
  return picked;
}

export function SocialProof({ post, discovery }: { post: Post; discovery?: boolean }) {
  const { c } = useTheme();
  const p = posteriorFor(post.counts, 0.5);
  const worth = post.counts.worth + post.counts.changed;
  if (discovery && p.n < 10) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.ochre }} />
        <T v="small" color={c.ochre} style={{ flex: 1, fontSize: 12.5 }}>
          New voice — be one of the first 20 to say if it was worth it
        </T>
      </View>
    );
  }
  if (!worth) return null;
  if (!post.isSeed)
    return (
      <T v="small" style={{ fontSize: 12.5 }}>
        {worth} reader{worth === 1 ? "" : "s"} found this worth their time.
      </T>
    );
  const raters = ratersFor(post);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flexDirection: "row" }}>
        {raters.map((r, i) => (
          <View key={r.handle} style={{ marginLeft: i ? -8 : 0, borderRadius: 14, borderWidth: 2, borderColor: c.card }}>
            <Avatar name={r.name} tone={r.tone} size={22} />
          </View>
        ))}
      </View>
      <T v="small" style={{ flex: 1, fontSize: 12.5 }}>
        <Text style={{ fontFamily: fonts.sansMedium, color: c.ink }}>{raters[0]?.name.split(" ")[0]}</Text>,{" "}
        <Text style={{ fontFamily: fonts.sansMedium, color: c.ink }}>{raters[1]?.name.split(" ")[0]}</Text> and {Math.max(0, worth - 2)} others found this worth their time
      </T>
    </View>
  );
}

/* ----------------------------- Reflection ----------------------------- */

const POSITIVE = ["understood", "laughed", "connected", "useful"];

export function ValueReflection({ post, onRated }: { post: Post; onRated?: () => void }) {
  const { c } = useTheme();
  const stored = useStore((s) => s.myRatings[post.id]);
  const feedback = useStore((s) => s.myFeedback[post.id]);
  const [value, setValue] = useState<RatingValue | null>(stored ?? null);
  const [reason, setReason] = useState<ValueReason | null>(feedback?.reason ?? null);
  const [note, setNote] = useState(feedback?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const positive = value !== null && value >= 1;
  const reasons = (Object.keys(VALUE_REASONS) as ValueReason[]).filter((k) => k === "other" || positive === POSITIVE.includes(k));
  async function submit() {
    if (value === null) return;
    setBusy(true);
    await useStore.getState().ratePost(post.id, value, { reason, note });
    setBusy(false);
    if (!useStore.getState().syncError) {
      setSaved(true);
      onRated?.();
    }
  }
  const choice = (active: boolean) => ({
    borderRadius: 12,
    borderWidth: 1,
    borderColor: active ? c.value : c.line,
    backgroundColor: active ? c.valueSoft : "transparent",
    paddingHorizontal: 12,
    paddingVertical: 12,
  });
  return (
    <View>
      <T v="small">A useful explanation, a laugh, or a connection can all make this worthwhile. Your note stays private.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {(
          [
            [-1, "Not worthwhile"],
            [0, "Mixed"],
            [1, "Worthwhile"],
            [2, "Made a difference"],
          ] as const
        ).map(([v, label]) => (
          <Pressable
            key={v}
            accessibilityState={{ selected: value === v }}
            onPress={() => {
              setValue(v);
              setReason(null);
              setSaved(false);
            }}
            style={[choice(value === v), { width: "48%" }]}
          >
            <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: value === v ? c.value : c.ink, textAlign: "center" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {value !== null ? (
        <View style={{ marginTop: 16 }}>
          <T v="small" style={{ fontSize: 12.5 }}>
            What was behind that? <Text style={{ color: c.muted }}>Optional</Text>
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {reasons.map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  setReason(reason === k ? null : k);
                  setSaved(false);
                }}
                style={{ borderRadius: 999, borderWidth: 1, borderColor: reason === k ? c.value : c.line2, backgroundColor: reason === k ? c.valueSoft : c.card, paddingHorizontal: 12, paddingVertical: 7 }}
              >
                <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: reason === k ? c.value : c.ink }}>{VALUE_REASONS[k]}</Text>
              </Pressable>
            ))}
          </View>
          <Input
            multiline
            maxLength={600}
            value={note}
            onChangeText={(t) => {
              setNote(t);
              setSaved(false);
            }}
            placeholder="Optional private reflection"
            style={{ marginTop: 10, minHeight: 64 }}
          />
        </View>
      ) : null}
      {reason === "not_relevant" ? <T v="tiny" style={{ marginTop: 8 }}>Personal taste stays personal. This choice will not reduce the post’s reach.</T> : null}
      <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          {saved ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Check size={12} color={c.value} />
              <T v="tiny" color={c.value}>
                {useStore.getState().myFeedback[post.id]?.eligible ? "Saved as one reader’s reach evidence." : "Personal reflection saved."}
              </T>
            </View>
          ) : (
            <T v="tiny">One reflection per reader. Editing never adds another vote.</T>
          )}
        </View>
        <Button size="sm" title={busy ? "Saving…" : saved ? "Saved" : "Save reflection"} disabled={value === null || busy || saved} onPress={() => void submit()} />
      </View>
      {feedback?.laterValue !== null && feedback?.laterValue !== undefined ? (
        <T v="tiny" style={{ marginTop: 10 }}>
          Your later reflection supplies your current reach evidence. The immediate reaction remains separate.
        </T>
      ) : null}
    </View>
  );
}

export function ValueEvidenceCard({ post }: { post: Post }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const e = post.valueEvidence;
  if (!e) return null;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <ShieldCheck size={16} color={c.value} />
        <T v="label">What readers valued</T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {(["understood", "laughed", "connected", "useful"] as const).map((k) => (
          <View key={k} style={{ width: "48%", backgroundColor: c.paper2, borderRadius: 12, padding: 12 }}>
            <T v="title" style={{ fontSize: 20 }}>{e.reasons[k] ?? 0}</T>
            <T v="tiny" style={{ marginTop: 2 }}>{VALUE_REASONS[k]}</T>
          </View>
        ))}
      </View>
      <T v="small" style={{ marginTop: 14 }}>
        {e.readers} eligible reader{e.readers === 1 ? "" : "s"} · {e.reasons.misleading ?? 0} explicit missing-payoff report{e.reasons.misleading === 1 ? "" : "s"}.
      </T>
      <T v="tiny" style={{ marginTop: 6 }}>
        Later reflections: {e.laterPositive} still worthwhile · {e.laterMixed} mixed · {e.laterNegative} did not last. An eligible reader’s later reflection replaces their immediate reach vote. Other reflections stay personal.
      </T>
      {post.isSeed || e.simulated > 0 ? (
        <View style={{ marginTop: 10, backgroundColor: c.ochreSoft, borderRadius: 8, padding: 8 }}>
          <T v="tiny" color={c.ochre}>
            {post.isSeed ? "The reach totals include illustrative seed data. " : ""}
            {e.simulated > 0 ? `${e.simulated} simulated reader reactions are included.` : ""} The reason counts above come from submitted reflections.
          </T>
        </View>
      ) : null}
      <Pressable onPress={() => setOpen(!open)} style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10 }}>
        <T v="tiny" color={c.value} weight="medium">{open ? "▾" : "▸"} How distribution works</T>
        {open ? (
          <T v="tiny" style={{ marginTop: 6 }}>
            Eligible readers must open an assigned post. A neutral prior and the configured evidence thresholds determine reach. Time spent, repeat plays, saves, and comment counts do not earn distribution. Personal relevance alone causes no penalty. Lens is separate supporting evidence.
          </T>
        ) : null}
      </Pressable>
    </Card>
  );
}

export function LaterReflections() {
  const { c } = useTheme();
  const queue = useStore((s) => s.laterQueue);
  const [busy, setBusy] = useState<string | null>(null);
  if (!queue.length) return null;
  return (
    <View style={{ borderRadius: 24, borderWidth: 1, borderColor: c.value + "33", backgroundColor: c.valueSoft + "88", padding: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <MessageCircle size={16} color={c.value} />
        <T v="label" style={{ fontSize: 14 }}>Still worthwhile?</T>
      </View>
      <T v="small" style={{ marginTop: 4, fontSize: 12.5 }}>An optional second look at content you read and saved on an earlier day.</T>
      <View style={{ marginTop: 14, gap: 14 }}>
        {queue.slice(0, 2).map((item) => (
          <View key={item.postId}>
            <T v="label" weight="medium">{item.title}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {(
                [
                  [1, "Still worthwhile"],
                  [0, "Mixed"],
                  [-1, "Didn’t last"],
                ] as const
              ).map(([v, label]) => (
                <Pressable
                  key={v}
                  disabled={busy !== null}
                  onPress={async () => {
                    setBusy(item.postId);
                    await useStore.getState().reflectLater(item.postId, v);
                    setBusy(null);
                  }}
                  style={{ borderRadius: 999, borderWidth: 1, borderColor: c.line2, backgroundColor: c.card, paddingHorizontal: 12, paddingVertical: 8, opacity: busy ? 0.5 : 1 }}
                >
                  <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: c.ink }}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ----------------------------- Quick rate ----------------------------- */

export function QuickRate({ post, onRated }: { post: Post; onRated?: () => void }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const rating = useStore((s) => s.myRatings[post.id]);
  const [open, setOpen] = useState(false);
  if (post.authorHandle === user?.handle) return <T v="tiny" style={{ paddingHorizontal: 10 }}>Your post</T>;
  const link = ["text", "link", "video", "spark"].includes(post.type);
  return (
    <>
      <Pressable
        onPress={() => (link ? router.push(postHref(post) as never) : setOpen(true))}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, borderRadius: 999, paddingHorizontal: 12, backgroundColor: pressed ? c.paper2 : "transparent" })}
      >
        <ThumbsUp size={16} color={rating === undefined ? c.body : c.value} />
        <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: c.body }}>
          {link ? (rating === undefined ? "Open & reflect" : "Your reflection") : rating === undefined ? "Worthwhile?" : "Reflection saved"}
        </Text>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="Your private reflection">
        <ValueReflection key={post.id} post={post} onRated={onRated} />
      </Sheet>
    </>
  );
}

/** Bottom sheet used for reflections, reports and pickers. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} />
      <View style={{ backgroundColor: c.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 34, borderWidth: 1, borderColor: c.line, maxHeight: "88%" }}>
        <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.line2, marginBottom: 14 }} />
        {title ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
            <T v="label" style={{ flex: 1 }}>{title}</T>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={18} color={c.ink} />
            </Pressable>
          </View>
        ) : null}
        {children}
      </View>
    </Modal>
  );
}

/* ----------------------------- Top reply ----------------------------- */

export function TopReply({ post }: { post: Post }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  if (!post.replies.length) return null;
  const top = [...post.replies].sort((a, b) => b.helpful - a.helpful)[0]!;
  const a = authorFor(top.authorHandle, user);
  return (
    <Pressable onPress={() => router.push(`/p/${post.id}?replies=1` as never)} style={{ borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 18, paddingVertical: 14 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Avatar name={a.name} tone={a.tone} size={26} />
        <View style={{ flex: 1, backgroundColor: c.paper2, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 9 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: c.muted }}>
            <Text style={{ fontFamily: fonts.sansSemi, color: c.ink }}>{a.name}</Text>
            {top.authorHandle === post.authorHandle ? <Text style={{ color: c.value, fontSize: 11 }}>  Author</Text> : null} · {timeAgo(top.at)}
          </Text>
          <Text numberOfLines={2} style={{ fontFamily: fonts.sans, fontSize: 13.5, lineHeight: 19, color: c.ink2, marginTop: 2 }}>
            {top.body}
          </Text>
        </View>
      </View>
      {post.replies.length > 1 ? (
        <T v="small" weight="medium" color={c.muted} style={{ marginTop: 8, paddingLeft: 36, fontSize: 12.5 }}>
          View all {post.replies.length} replies
        </T>
      ) : null}
    </Pressable>
  );
}

/* ---------------------------- Article card ---------------------------- */

export function ArticleCard({ post }: { post: Post }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => router.push(`/p/${post.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", overflow: "hidden", borderRadius: 16, borderWidth: 1, borderColor: pressed ? c.line2 : c.line, backgroundColor: c.paper })}>
      <CoverArt seed={post.id} topic={post.topic} style={{ width: 112, minHeight: 112 }} />
      <View style={{ flex: 1, justifyContent: "center", gap: 6, padding: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <FileText size={11} color={c.muted} />
          <T v="eyebrow" numberOfLines={1} style={{ fontSize: 9.5, flex: 1 }}>
            {post.type === "link" ? (post.site ?? "Link") : "Article"} · {topicName(post.topic)}
          </T>
        </View>
        <T v="heading" numberOfLines={2} style={{ fontSize: 16, lineHeight: 20 }}>
          {post.title}
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Clock size={11} color={c.muted} />
          <T v="tiny">{post.readMinutes} min read</T>
        </View>
      </View>
    </Pressable>
  );
}

export function captionFor(post: Post) {
  const firstPara = post.body.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith("|") && !p.trim().startsWith("```")) ?? post.body;
  return excerpt(firstPara, 220);
}

/* ------------------------------- Rails ------------------------------- */

export function PeopleToFollow({ limit = 4 }: { limit?: number }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const following = useStore((s) => s.following);
  const toggleFollow = useStore((s) => s.toggleFollow);
  const authors = useStore((s) => s.authors);
  const people = authors.filter((a) => !["motivationking", "viral.facts"].includes(a.handle) && a.handle !== user?.handle && !following.includes(a.handle)).slice(0, limit);
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <Users size={16} color={c.value} />
        <T v="label" style={{ fontSize: 14 }}>People worth following</T>
      </View>
      <View style={{ gap: 14 }}>
        {people.map((a) => (
          <View key={a.handle} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => router.push(`/u/${a.handle}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
              <Avatar name={a.name} tone={a.tone} size={38} />
              <View style={{ flex: 1 }}>
                <T v="label" numberOfLines={1}>{a.name}</T>
                <T v="tiny" numberOfLines={1}>{a.bio}</T>
              </View>
            </Pressable>
            <Button
              size="sm"
              title="Follow"
              onPress={() => {
                toggleFollow(a.handle);
                toast({ title: `Following ${a.name}`, tone: "ink" });
              }}
            />
          </View>
        ))}
        {people.length === 0 ? <T v="small">You’re following everyone we’d suggest.</T> : null}
      </View>
    </Card>
  );
}

export function CircleBadge({ cls, short, size = 40 }: { cls: string; short: string; size?: number }) {
  const { c } = useTheme();
  const t = toneColors(c, circleTone(cls));
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.4, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.3, color: t.fg }}>{short}</Text>
    </View>
  );
}

export function CircleRow({ id }: { id: string }) {
  const { c } = useTheme();
  const stats = useStore((s) => s.circleStats);
  const joined = useStore((s) => s.circles);
  const toggleCircle = useStore((s) => s.toggleCircle);
  const circle = CIRCLES.find((x) => x.id === id);
  if (!circle) return null;
  const on = joined.includes(circle.id);
  const members = stats[circle.id]?.members ?? 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable onPress={() => router.push(`/circles/${circle.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
        <CircleBadge cls={circle.cls} short={circle.short} />
        <View style={{ flex: 1 }}>
          <T v="label" numberOfLines={1}>{circle.name}</T>
          <T v="tiny">{members > 0 ? `${members} ${members === 1 ? "member" : "members"}` : "Be part of the beginning"}</T>
        </View>
      </Pressable>
      <Pressable
        onPress={() => {
          toggleCircle(circle.id);
          if (!on) toast({ title: `Joined ${circle.name}`, body: "Your Circle membership is saved to your account.", tone: "ink" });
        }}
        style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? c.value : c.line2, backgroundColor: on ? c.valueSoft : "transparent", paddingHorizontal: 13, paddingVertical: 6 }}
      >
        <Text style={{ fontFamily: fonts.sansMedium, fontSize: 12.5, color: on ? c.value : c.ink }}>{on ? "Joined" : "Join"}</Text>
      </Pressable>
    </View>
  );
}

export function CirclesRail({ limit }: { limit?: number } = {}) {
  const { c } = useTheme();
  const topics = useStore((s) => s.user?.topics);
  const suggestions = [...CIRCLES].sort((a, b) => Number(topics?.includes(b.topic)) - Number(topics?.includes(a.topic))).slice(0, limit);
  return (
    <Card>
      <Pressable onPress={() => router.push("/circles" as never)} style={{ flexDirection: "row", alignItems: "center" }}>
        <T v="label" style={{ flex: 1, fontSize: 14 }}>Find your people</T>
        <ArrowUpRight size={16} color={c.muted} />
      </Pressable>
      <T v="tiny" style={{ marginBottom: 14 }}>Small circles. Shared interests.</T>
      <View style={{ gap: 12 }}>
        {suggestions.map((x) => (
          <CircleRow key={x.id} id={x.id} />
        ))}
      </View>
    </Card>
  );
}
