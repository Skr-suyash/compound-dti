// A post in a list (port of the web FeedCard): author, media or text, actions, top reply, why-it's-here.
import { router } from "expo-router";
import { ArrowUpRight, Bookmark, BookmarkCheck, FileText, MessageCircle } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { Post } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { fonts, useTheme } from "../theme";
import { T } from "./core";
import { PersonAvatar, PostMedia, PostThumb } from "./media";
import { Disclosure, QualityBadge } from "./review";
import { captionFor, PollView, QuickRate, TopReply } from "./social";

export function FeedCard({ post, item }: { post: Post; item?: unknown }) {
  const { c } = useTheme();
  const user = useStore((s) => s.user);
  const saved = useStore((s) => s.saved.includes(post.id));
  const planItem = useStore((s) => s.session?.plan.find((i) => i.postId === post.id));
  const author = authorFor(post.authorHandle, user);
  const destination = post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`;
  const open = (href = destination) => router.push(href as never);
  const visual = ["image", "youtube", "spark"].includes(post.media?.kind ?? "");
  return (
    <View style={{ overflow: "hidden", borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
        <Pressable onPress={() => open(`/u/${author.handle}`)} accessibilityLabel={`${author.name}'s profile`}>
          <PersonAvatar name={author.name} handle={author.handle} tone={author.tone} seed={post.isSeed ? undefined : false} />
        </Pressable>
        <Pressable onPress={() => open(`/u/${author.handle}`)} style={{ flex: 1, minWidth: 0 }}>
          <T v="body" weight="semi" numberOfLines={1} style={{ fontSize: 14 }}>{author.name}</T>
          <T v="tiny" color={c.muted} style={{ marginTop: 1 }}>
            {topicName(post.topic)} · {timeAgo(post.createdAt)}
          </T>
        </Pressable>
        <QualityBadge post={post} />
      </View>

      {visual ? (
        <>
          <Pressable onPress={() => open()} style={{ marginHorizontal: 12 }}>
            {post.media?.kind === "spark" ? (
              <View style={{ borderRadius: 18, overflow: "hidden" }}>
                <PostThumb post={post} bare style={{ width: "100%", aspectRatio: 4 / 3 }} />
                <View style={{ position: "absolute", left: 14, bottom: 14, borderRadius: 999, backgroundColor: "rgba(20,24,22,0.85)", paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ fontFamily: fonts.sans, fontSize: 11, color: "#fff" }}>Open Spark · manual play</Text>
                </View>
              </View>
            ) : (
              <PostMedia post={post} variant="card" />
            )}
          </Pressable>
          <Pressable onPress={() => open()} style={{ paddingHorizontal: 16, paddingTop: 14 }}>
            <T v="title" style={{ fontSize: 20, lineHeight: 25 }}>{post.title}</T>
            <T v="body" color={c.body} style={{ marginTop: 6, fontSize: 14, lineHeight: 22 }}>{captionFor(post)}</T>
          </Pressable>
        </>
      ) : post.type === "note" ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
          <Pressable onPress={() => open()}>
            <Text style={{ fontFamily: fonts.sans, fontSize: 17, lineHeight: 28, color: c.ink }}>{post.body}</Text>
          </Pressable>
          {post.media?.kind === "poll" ? (
            <View style={{ marginTop: 14 }}>
              <PollView post={post} />
            </View>
          ) : null}
        </View>
      ) : (
        <Pressable onPress={() => open()} style={({ pressed }) => ({ marginHorizontal: 16, flexDirection: "row", alignItems: "flex-start", gap: 14, borderRadius: 16, backgroundColor: pressed ? c.paper2 : c.paper, padding: 16 })}>
          <View style={{ marginTop: 2, borderRadius: 12, backgroundColor: c.valueSoft, padding: 10 }}>
            <FileText size={20} color={c.value} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="title" style={{ fontSize: 19, lineHeight: 24 }}>{post.title}</T>
            <T v="small" numberOfLines={2} color={c.body} style={{ marginTop: 6 }}>{captionFor(post)}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 }}>
              <T v="tiny" color={c.value}>A longer thought · about {post.readMinutes} min</T>
              <ArrowUpRight size={12} color={c.value} />
            </View>
          </View>
        </Pressable>
      )}

      <View style={{ marginHorizontal: 12, marginTop: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 6 }}>
        <Pressable onPress={() => open(post.type === "spark" ? destination : `${destination}?replies=1`)} hitSlop={4} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 8 }}>
          <MessageCircle size={17} color={c.body} strokeWidth={1.7} />
          <T v="small" color={c.body} style={{ fontSize: 12.5 }}>
            {post.replies.length ? `${post.replies.length} ${post.replies.length === 1 ? "reply" : "replies"}` : "Reply"}
          </T>
        </Pressable>
        <QuickRate post={post} />
        <Pressable onPress={() => void useStore.getState().toggleSave(post.id)} accessibilityLabel={saved ? "Unsave post" : "Save post"} hitSlop={6} style={{ marginLeft: "auto", padding: 8 }}>
          {saved ? <BookmarkCheck size={19} color={c.value} /> : <Bookmark size={19} color={c.muted} strokeWidth={1.7} />}
        </Pressable>
      </View>
      {post.replies.length > 0 ? <TopReply post={post} /> : null}
      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingVertical: 4 }}>
        <Disclosure label="Why this is in your space">
          <T v="small" color={c.body} style={{ paddingBottom: 8 }}>
            {planItem
              ? planItem.reasons.join(" ")
              : item
                ? "From your finite, topic-matched daily preview. Choose a session to shape its order."
                : "From people you explicitly follow, in chronological order."}
          </T>
        </Disclosure>
      </View>
    </View>
  );
}
