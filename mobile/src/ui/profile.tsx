// A person's page: who they are, what readers thought of their work, and a grid of posts.
import { router } from "expo-router";
import { CalendarDays, Check, FileText, Image as ImageIcon, PenLine, Play, Settings, UserPlus, Zap } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { posteriorFor } from "@/lib/scoring";
import { TOPICS, topicName } from "@/lib/seed";
import { authorFor, balances, useStore } from "@/lib/store";
import { pct, timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "../theme";
import { Button, Chip, T } from "./core";
import { PersonAvatar, PostThumb } from "./media";
import { toast } from "./toast";

type Tab = "all" | "text" | "video" | "spark" | "image";

export function ProfileView({ handle }: { handle: string }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const posts = useStore((s) => s.posts);
  const ledger = useStore((s) => s.ledger);
  const author = authorFor(handle, user);
  const own = user?.handle === author.handle;
  const following = useStore((s) => s.following.includes(author.handle));
  const toggleFollow = useStore((s) => s.toggleFollow);
  const [tab, setTab] = useState<Tab>("all");
  const theirs = posts
    .filter((p) => p.authorHandle === author.handle && p.status === "screened" && p.quality?.outcome === "allow" && (own || p.verdict !== "junk"))
    .sort((a, b) => b.stage - a.stage || b.createdAt - a.createdAt);
  const canon = theirs.filter((p) => p.stage === 3).length;
  const rated = theirs.map((p) => posteriorFor(p.counts, 0.5)).filter((p) => p.n > 0);
  const worth = rated.length ? rated.reduce((a, p) => a + p.worthPct, 0) / rated.length : 0;
  const topics = [...new Set(theirs.map((p) => p.topic))];
  const myBalances = own ? balances(ledger) : null;
  const counts: Record<Tab, number> = {
    all: theirs.length,
    text: theirs.filter((p) => p.type === "text" || p.type === "link").length,
    video: theirs.filter((p) => p.type === "video").length,
    spark: theirs.filter((p) => p.type === "spark").length,
    image: theirs.filter((p) => p.type === "image").length,
  };
  const shown = theirs.filter((p) => tab === "all" || p.type === tab || (tab === "text" && p.type === "link"));
  const stats: [string, string | number][] = [
    ["Posts", theirs.length],
    ["In the Canon", canon],
    ["Worth-it rate", rated.length ? pct(worth) : "–"],
    [own ? "Merit" : "Readers", own ? (myBalances?.merit ?? 0) : rated.reduce((a, p) => a + p.n, 0)],
  ];
  return (
    <View>
      <View style={{ height: 110, backgroundColor: c.valueSoft, overflow: "hidden" }}>
        <View style={{ position: "absolute", width: 220, height: 220, borderRadius: 110, borderWidth: 1, borderColor: c.value + "26", top: -80, right: -50 }} />
        <View style={{ position: "absolute", width: 140, height: 140, borderRadius: 70, borderWidth: 1, borderColor: c.value + "26", top: -40, right: -10 }} />
      </View>
      <View style={{ paddingHorizontal: 18, marginTop: -52 }}>
        <View style={{ alignSelf: "flex-start", borderRadius: 60, borderWidth: 4, borderColor: c.paper }}>
          <PersonAvatar name={author.name} handle={author.handle} tone={author.tone} size={100} seed={theirs.some((p) => p.isSeed) ? undefined : false} />
        </View>
        <T v="display" style={{ marginTop: 12, fontSize: 28, lineHeight: 32 }}>{author.name}</T>
        <T v="small" color={c.muted}>@{author.handle}</T>
        {author.bio ? <T v="body" color={c.body} style={{ marginTop: 10 }}>{author.bio}</T> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 12 }}>
          {topics.map((t) => (
            <Chip key={t}>{topicName(t)}</Chip>
          ))}
          {own && user ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <CalendarDays size={13} color={c.muted} />
              <T v="tiny" color={c.muted}>Joined {new Date(user.joinedAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</T>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
          {own ? (
            <>
              <Button variant="outline" size="sm" title="Settings" icon={<Settings size={15} color={c.ink} />} onPress={() => router.push("/settings")} />
              <Button size="sm" title="Write" icon={<PenLine size={15} color={c.paper} />} onPress={() => router.push("/create")} />
            </>
          ) : (
            <Button
              size="sm"
              variant={following ? "outline" : "primary"}
              title={following ? "Following" : "Follow"}
              icon={following ? <Check size={15} color={c.ink} /> : <UserPlus size={15} color={c.paper} />}
              onPress={() => {
                void toggleFollow(author.handle);
                if (!following) toast({ title: `Following ${author.name}`, body: "Find their posts in your Following tab.", tone: "ink" });
              }}
            />
          )}
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 20, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line }}>
          {stats.map(([label, value], i) => (
            <View key={label} style={{ width: "50%", paddingVertical: 14, paddingLeft: i % 2 ? 14 : 0, borderLeftWidth: i % 2 ? 1 : 0, borderTopWidth: i > 1 ? 1 : 0, borderColor: c.line }}>
              <T v="eyebrow" style={{ fontSize: 10 }}>{label}</T>
              <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.ink, marginTop: 4 }}>{value}</Text>
            </View>
          ))}
        </View>
        {own && myBalances ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            {TOPICS.filter((t) => (myBalances.cred[t.id] ?? 0) > 0).map((t) => (
              <View key={t.id} style={{ flexDirection: "row", gap: 4, borderRadius: 999, backgroundColor: c.paper2, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T v="tiny" color={c.body}>{t.name} cred</T>
                <T v="tiny" weight="semi" color={c.ink}>{myBalances.cred[t.id]}</T>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 18, paddingVertical: 18 }}>
        {(
          [
            ["all", "All", null],
            ["text", "Posts", FileText],
            ["video", "Videos", Play],
            ["spark", "Sparks", Zap],
            ["image", "Images", ImageIcon],
          ] as const
        ).map(([k, label, Icon]) =>
          counts[k] || k === "all" ? (
            <Pressable key={k} onPress={() => setTab(k)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, borderRadius: 999, paddingHorizontal: 14, backgroundColor: tab === k ? c.ink : "transparent" }}>
              {Icon ? <Icon size={14} color={tab === k ? c.paper : c.body} /> : null}
              <Text style={{ fontFamily: fonts.sans, fontSize: 13.5, color: tab === k ? c.paper : c.body }}>{label}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: tab === k ? c.paper + "99" : c.muted }}>{counts[k]}</Text>
            </Pressable>
          ) : null,
        )}
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 18 }}>
        {shown.map((post) => {
          const p = posteriorFor(post.counts, 0.5);
          const href = post.type === "spark" ? `/sparks/${post.id}` : own ? `/studio/${post.id}` : `/p/${post.id}`;
          return (
            <Pressable key={post.id} onPress={() => router.push(href as never)} style={{ width: "48.4%", aspectRatio: 3 / 4, borderRadius: 18, overflow: "hidden", backgroundColor: c.paper2 }}>
              <PostThumb post={post} bare style={{ width: "100%", height: "100%" }} />
              <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "60%", backgroundColor: "rgba(10,14,12,0.55)" }} />
              {post.stage === 3 ? (
                <View style={{ position: "absolute", top: 8, left: 8 }}>
                  <Chip tone="ink">Canon</Chip>
                </View>
              ) : null}
              <View style={{ position: "absolute", left: 10, right: 10, bottom: 10 }}>
                <Text numberOfLines={3} style={{ fontFamily: fonts.displayMedium, fontSize: 14, lineHeight: 18, color: "#fff" }}>{post.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 10.5, color: "rgba(255,255,255,0.75)", marginTop: 4 }}>
                  {topicName(post.topic)} · {p.n ? `${pct(p.worthPct)} worth it` : timeAgo(post.createdAt)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {shown.length === 0 ? <T v="small" color={c.muted} center style={{ paddingVertical: 30 }}>No posts yet.</T> : null}
    </View>
  );
}
