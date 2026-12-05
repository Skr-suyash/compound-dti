// A post: full content, why you're seeing it, reflection, reach, replies.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ArrowRight, Bookmark, BookmarkCheck, ExternalLink, Flag, ScanLine, Share2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Pressable, ScrollView, Share, Text, View, type ScrollViewInstance } from "react-native";
import { posteriorFor } from "@/lib/scoring";
import { topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import { excerpt, pct, timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "@m/theme";
import { Chip, Empty, IconButton, T } from "@m/ui/core";
import { Markdown, StageLadder, VerdictBadge } from "@m/ui/domain";
import { StackHeader } from "@m/ui/layout";
import { PersonAvatar, PostMedia } from "@m/ui/media";
import { QualityBadge, QualityReview, Replies } from "@m/ui/review";
import { FinishSessionButton } from "@m/ui/session";
import { PollView, ValueEvidenceCard, ValueReflection } from "@m/ui/social";
import { toast } from "@m/ui/toast";

export default function PostScreen() {
  const { c } = useTheme();
  const { id, replies } = useLocalSearchParams<{ id: string; replies?: string }>();
  const post = useStore((s) => s.posts.find((p) => p.id === id));
  const user = useStore((s) => s.user);
  const feed = useStore((s) => s.feed);
  const saved = useStore((s) => s.saved.includes(id));
  const reported = useStore((s) => s.reported.includes(id));
  const planItem = useStore((s) => s.session?.plan.find((i) => i.postId === id));
  const scroller = useRef<ScrollViewInstance>(null);
  const [repliesY, setRepliesY] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const jumped = useRef(false);

  useEffect(() => {
    if (!post || post.type === "spark") return;
    const { openPost, addReadSeconds } = useStore.getState();
    void openPost(id);
    const t = setInterval(() => {
      if (AppState.currentState === "active") void addReadSeconds(id, 5);
    }, 5000);
    return () => clearInterval(t);
  }, [id, post?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (replies && repliesY != null && !jumped.current) {
      jumped.current = true;
      setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, repliesY - 12), animated: true }), 250);
    }
  }, [replies, repliesY]);

  if (!post)
    return (
      <View style={{ flex: 1, backgroundColor: c.paper }}>
        <StackHeader title="Post" />
        <Empty title="This post isn’t available." action={<T v="small" color={c.value} onPress={() => router.replace("/feed")}>Back to today</T>} />
      </View>
    );
  if (post.type === "spark") return <Redirect href={`/sparks/${post.id}`} />;

  const own = post.authorHandle === user?.handle;
  const author = authorFor(post.authorHandle, user);
  const p = posteriorFor(post.counts, 0.5);
  const slot = feed?.items.find((i) => i.postId === post.id)?.slot;
  const why = planItem
    ? planItem.reasons.join(" ")
    : slot === "discovery"
      ? "This is a new post getting its fair first audience. Your rating is one of the first ~20 that decide whether it climbs."
      : slot === "canon"
        ? `This post is in the Canon · ${pct(p.worthPct)} of ${p.n} readers found it worth their time.`
        : slot === "ranked"
          ? `Reached Stage ${post.stage}: ${pct(p.worthPct)} of ${p.n} readers found it worth their time.`
          : own
            ? "This is your post. Readers' ratings appear in your Studio."
            : "Opened from outside your daily feed. Ratings here are saved but don't affect its reach.";

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <StackHeader
        title={topicName(post.topic)}
        right={
          <>
            <IconButton
              label={saved ? "Unsave" : "Save"}
              onPress={() => {
                void useStore.getState().toggleSave(post.id);
                toast({ title: saved ? "Removed from saved" : "Saved for later", tone: "ink" });
              }}
            >
              {saved ? <BookmarkCheck size={20} color={c.value} /> : <Bookmark size={20} color={c.body} />}
            </IconButton>
            <IconButton label="Share" onPress={() => void Share.share({ title: post.title, message: `${post.title}\n\n${excerpt(post.body, 280)}\n\n— shared from Compound` })}>
              <Share2 size={19} color={c.body} />
            </IconButton>
          </>
        }
      />
      <View style={{ height: 2, backgroundColor: c.line }}>
        <View style={{ height: 2, width: `${Math.round(progress * 100)}%`, backgroundColor: c.value }} />
      </View>
      <ScrollView
        ref={scroller}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const max = Math.max(1, contentSize.height - layoutMeasurement.height);
          setProgress(Math.min(1, Math.max(0, contentOffset.y / max)));
        }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 48 }}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <QualityBadge post={post} />
          <T v="eyebrow">{topicName(post.topic)}</T>
          <T v="tiny" color={c.muted}>
            · {post.type === "video" ? "Video" : post.type === "note" ? (post.media?.kind === "poll" ? "Poll" : "Note") : `${post.readMinutes} min read`}
          </T>
          {slot === "discovery" ? <Chip tone="ochre">New voice</Chip> : null}
          {slot === "canon" ? <Chip tone="ink">Canon</Chip> : null}
        </View>
        {post.type !== "note" ? <T v="display" style={{ marginTop: 12, fontSize: 30, lineHeight: 35 }}>{post.title}</T> : null}
        <Pressable onPress={() => router.push(`/u/${author.handle}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 }}>
          <PersonAvatar name={author.name} handle={author.handle} tone={author.tone} size={42} seed={post.isSeed ? undefined : false} />
          <View style={{ flex: 1 }}>
            <T v="body" weight="semi" color={c.ink} style={{ fontSize: 14 }}>{author.name}</T>
            <T v="tiny" color={c.muted}>@{author.handle} · {timeAgo(post.createdAt)}</T>
          </View>
        </Pressable>

        <View style={{ flexDirection: "row", gap: 10, marginTop: 18, borderRadius: 16, backgroundColor: c.paper2, padding: 14 }}>
          <View style={{ width: 3, borderRadius: 2, backgroundColor: c.value }} />
          <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 20, color: c.body }}>
            <Text style={{ fontFamily: fonts.sansSemi, color: c.ink }}>Why you’re seeing this. </Text>
            {why}
          </Text>
        </View>
        <Pressable onPress={() => router.push(`/lens?post=${post.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
          <ScanLine size={15} color={c.value} />
          <T v="small" weight="medium" color={c.value}>Inspect this content with Compound Lens</T>
          <ArrowRight size={14} color={c.value} />
        </Pressable>

        {post.media?.kind === "youtube" || post.media?.kind === "image" ? (
          <View style={{ marginTop: 22 }}>
            <PostMedia post={post} variant="full" onPlay={() => void useStore.getState().markWatched(post.id)} />
            {post.media.kind === "youtube" ? (
              <T v="tiny" color={c.muted} style={{ marginTop: 8 }}>
                Video by <T v="tiny" weight="medium" color={c.ink}>{post.media.channel}</T> · shared by {author.name} with the take below
              </T>
            ) : null}
          </View>
        ) : null}
        {post.type === "link" && post.url ? (
          <Pressable onPress={() => void Linking.openURL(post.url!)} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 14 }}>
            <View style={{ flex: 1 }}>
              <T v="eyebrow" style={{ fontSize: 10 }}>Shared link</T>
              <T v="small" color={c.ink} numberOfLines={1}>{post.site ?? post.url}</T>
            </View>
            <ExternalLink size={17} color={c.muted} />
          </Pressable>
        ) : null}

        <View style={{ marginTop: 22 }}>
          {post.type === "note" ? (
            <>
              <Text selectable style={{ fontFamily: fonts.sans, fontSize: 19, lineHeight: 31, color: c.ink }}>{post.body}</Text>
              {post.media?.kind === "poll" ? (
                <View style={{ marginTop: 18 }}>
                  <PollView post={post} />
                </View>
              ) : null}
            </>
          ) : (
            <Markdown>{post.body}</Markdown>
          )}
        </View>

        {post.quality?.outcome !== "allow" ? (
          <View style={{ marginTop: 24 }}>
            <QualityReview key={post.quality?.revision} post={post} />
          </View>
        ) : null}

        <View style={{ marginTop: 30, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18 }}>
          {own || post.quality?.outcome !== "allow" ? (
            <Pressable onPress={() => router.push(`/studio/${post.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <T v="body" weight="medium" color={c.value}>See reader feedback in Studio</T>
              <ArrowRight size={15} color={c.value} />
            </Pressable>
          ) : (
            <>
              <T v="title" style={{ fontSize: 21, marginBottom: 14 }}>Was this worthwhile for you?</T>
              <ValueReflection key={post.id} post={post} />
              <T v="tiny" color={c.muted} style={{ marginTop: 12 }}>Reflection is optional. You can leave without rating.</T>
            </>
          )}
        </View>

        <View style={{ marginTop: 18, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T v="eyebrow" style={{ flex: 1 }}>Reach</T>
            <VerdictBadge verdict={post.verdict} />
          </View>
          <StageLadder stage={post.stage} verdict={post.verdict} shown={post.stageShown} target={post.stageTarget} />
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.ink }}>{p.n ? pct(p.worthPct) : "–"}</Text>
              <T v="tiny" color={c.muted}>worth it</T>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.ink }}>{p.n}</Text>
              <T v="tiny" color={c.muted}>ratings</T>
            </View>
          </View>
        </View>

        <View style={{ marginTop: 18 }}>
          <ValueEvidenceCard post={post} />
        </View>

        <View style={{ marginTop: 18, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 18 }}>
          <T v="eyebrow">About the author</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
            <PersonAvatar name={author.name} handle={author.handle} tone={author.tone} size={36} seed={post.isSeed ? undefined : false} />
            <T v="body" weight="semi" color={c.ink}>{author.name}</T>
          </View>
          {author.bio ? <T v="small" color={c.body} style={{ marginTop: 10 }}>{author.bio}</T> : null}
          <Pressable onPress={() => router.push(`/u/${author.handle}`)} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 12 }}>
            <T v="small" weight="medium" color={c.value}>View profile</T>
            <ArrowRight size={13} color={c.value} />
          </Pressable>
        </View>

        <View style={{ alignItems: "center", marginTop: 26 }}>
          <FinishSessionButton />
        </View>

        <View onLayout={(e) => setRepliesY(e.nativeEvent.layout.y)} style={{ marginTop: 26 }}>
          <Replies post={post} />
        </View>

        {!own ? (
          <Pressable
            disabled={reported}
            onPress={async () => {
              await useStore.getState().reportPost(post.id);
              if (useStore.getState().syncError) return;
              toast({ title: "Report received", body: "A moderator will review this post.", tone: "ink" });
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 26, opacity: reported ? 0.5 : 1 }}
          >
            <Flag size={14} color={c.muted} />
            <T v="small" color={c.muted}>{reported ? "Reported" : "Report this post"}</T>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
