"use client";

import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  Bookmark,
  BookmarkCheck,
  MessageCircle,
  Plus,
  Leaf,
  ShieldCheck,
  Smile,
  CircleDot,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { QualityBadge } from "@/components/quality-review";
import { PostMedia, SparkThumb } from "@/components/media";
import {
  PeopleToFollow,
  CirclesRail,
  PollView,
  QuickRate,
  TopReply,
  captionFor,
} from "@/components/social";
import { Avatar } from "@/components/ui";
import { topicName } from "@/lib/seed";
import { authorFor, useStore } from "@/lib/store";
import type { FeedItem, Post } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import {
  SessionPlanner,
  FinishSessionButton,
  ReceiptCard,
} from "@/components/intentional-session";
import { LaterReflections } from "@/components/value-reflection";

function FeedCard({ post, item }: { post: Post; item?: FeedItem }) {
  const user = useStore((s) => s.user);
  const saved = useStore((s) => s.saved.includes(post.id));
  const planItem = useStore((s) =>
    s.session?.plan.find((i) => i.postId === post.id),
  );
  const author = authorFor(post.authorHandle, user);
  const destination =
    post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`;
  const visual = ["image", "youtube", "spark"].includes(post.media?.kind ?? "");
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="min-w-0"
    >
      <article
        data-feed-post={post.id}
        className="social-card overflow-hidden rounded-[22px] border border-line bg-card sm:rounded-[26px]"
      >
        <header className="flex items-center gap-3 px-4 py-4 sm:px-5">
          <Link
            href={`/u/${author.handle}`}
            aria-label={`${author.name}'s profile`}
          >
            <Avatar
              name={author.name}
              tone={author.tone}
              size={42}
              src={
                post.isSeed && author.handle === "nisha.design"
                  ? "/demo/nisha-portrait.webp"
                  : undefined
              }
            />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              href={`/u/${author.handle}`}
              className="block truncate text-[13px] font-semibold text-ink hover:underline"
            >
              {author.name}
            </Link>
            <p className="mt-0.5 text-[11px] text-muted">
              {topicName(post.topic)} <span className="px-1 opacity-60">·</span>{" "}
              {timeAgo(post.createdAt)}
            </p>
          </div>
          <QualityBadge post={post} />
        </header>
        {visual ? (
          <>
            <Link
              href={destination}
              className="relative mx-3 block overflow-hidden rounded-[18px] bg-paper-2 sm:mx-4"
            >
              {post.media?.kind === "spark" ? (
                <div className="mx-auto aspect-[4/3] max-h-[360px]">
                  <SparkThumb post={post} />
                  <span className="absolute bottom-4 left-4 rounded-full bg-ink/85 px-3 py-1.5 text-[10px] text-paper">
                    Open Spark · manual play
                  </span>
                </div>
              ) : (
                <PostMedia post={post} variant="card" />
              )}
            </Link>
            <div className="px-4 pt-4 sm:px-5">
              <Link
                href={destination}
                className="font-display text-[20px] leading-snug font-semibold tracking-[-.025em] text-ink"
              >
                {post.title}
              </Link>
              <p className="mt-2 text-[13px] leading-[1.7] text-body">
                {captionFor(post)}
              </p>
            </div>
          </>
        ) : post.type === "note" ? (
          <div className="px-4 pb-1 sm:px-5">
            <Link
              href={destination}
              className="block whitespace-pre-line text-[17px] leading-[1.7] tracking-[-.015em] text-ink sm:text-[18px]"
            >
              {post.body}
            </Link>
            {post.media?.kind === "poll" && (
              <div className="mt-4">
                <PollView post={post} />
              </div>
            )}
          </div>
        ) : (
          <Link
            href={destination}
            className="mx-4 flex items-start gap-3.5 rounded-2xl bg-paper p-4 sm:mx-5"
          >
            <span className="mt-0.5 rounded-xl bg-value-soft p-2.5">
              <FileText className="h-5 w-5 text-value" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[19px] leading-snug font-semibold tracking-tight text-ink">
                {post.title}
              </p>
              <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-body">
                {captionFor(post)}
              </p>
              <p className="mt-3 text-[11px] text-value">
                A longer thought · about {post.readMinutes} min{" "}
                <ArrowUpRight className="ml-1 inline h-3 w-3" />
              </p>
            </div>
          </Link>
        )}
        <footer className="mx-4 mt-4 flex flex-wrap items-center gap-0.5 border-t border-line py-2 sm:mx-5">
          <Link
            href={`${destination}${post.type === "spark" ? "" : "#replies"}`}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-[12px] text-body hover:bg-paper-2"
          >
            <MessageCircle className="h-[17px] w-[17px]" strokeWidth={1.7} />{" "}
            {post.replies.length
              ? `${post.replies.length} ${post.replies.length === 1 ? "reply" : "replies"}`
              : "Reply"}
          </Link>
          <QuickRate post={post} />
          <button
            onClick={() => void useStore.getState().toggleSave(post.id)}
            className="ml-auto rounded-full p-2 text-muted hover:bg-paper-2"
            aria-label={saved ? "Unsave post" : "Save post"}
          >
            {saved ? (
              <BookmarkCheck className="h-[18px] w-[18px] text-value" />
            ) : (
              <Bookmark className="h-[18px] w-[18px]" strokeWidth={1.7} />
            )}
          </button>
        </footer>
        {post.replies.length > 0 && <TopReply post={post} />}
        <details className="border-t border-line/75 px-5 py-2.5">
          <summary className="w-fit cursor-pointer text-[10px] text-muted">
            Why this is in your space
          </summary>
          <p className="mt-2 pb-1 text-[11px] leading-relaxed text-body">
            {planItem
              ? planItem.reasons.join(" ")
              : item
                ? "From your finite, topic-matched daily preview. Choose a session to shape its order."
                : "From people you explicitly follow, in chronological order."}
          </p>
        </details>
      </article>
    </motion.li>
  );
}

function SocialRail() {
  return (
    <aside className="hidden xl:block">
      <div className="sticky top-20 space-y-7">
        <section className="session-orbit relative overflow-hidden rounded-[26px] p-6 text-white">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-9 h-48 w-48 rounded-full border border-[#d5e8bf]/15"
          >
            <div className="absolute inset-5 rounded-full border border-[#d5e8bf]/15" />
            <div className="absolute inset-10 rounded-full border border-[#d5e8bf]/15" />
            <span className="absolute top-12 left-5 h-3 w-3 rounded-full bg-[#d8edb4]" />
          </div>
          <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-[#d8edb4]">
            <Leaf className="h-5 w-5" />
          </span>
          <p className="relative mt-7 font-display text-[27px] leading-[1.15] font-medium tracking-[-.04em]">
            More life.
            <br />
            Less feed.
          </p>
          <p className="relative mt-3 text-[12px] leading-[1.8] text-white/70">
            A few good moments. A real conversation. Then back to your world.
          </p>
          <div className="relative mt-5 flex items-center gap-2 border-t border-white/15 pt-4 text-[10px] text-[#d8edb4]">
            <CircleDot className="h-3.5 w-3.5" /> Finite by design. Always.
          </div>
        </section>
        <CirclesRail limit={3} />
        <section className="px-1">
          <Link
            href="/lens"
            className="flex items-center gap-2 text-[13px] font-semibold text-ink"
          >
            <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-value" />{" "}
            Brainrot filter
            <ArrowUpRight className="ml-auto h-4 w-4 text-muted" />
          </Link>
          <p className="mt-2 text-[12px] leading-[1.8] text-muted">
            Attention traps are checked before new posts reach people.
            Uncertain? A human reviews the context.
          </p>
          <details className="mt-3 text-[11px] text-value">
            <summary>Fun belongs here, too.</summary>
            <p className="mt-2 leading-relaxed text-body">
              Humor, art, slang and gaming are welcome. Lens looks for withheld
              payoffs, coercive engagement, empty repetition, manufactured
              urgency and outrage farming. Demo examples are labelled.
            </p>
          </details>
        </section>
        <p className="px-1 text-[10px] tracking-wide text-muted">
          A prototype for a more intentional internet.
        </p>
      </div>
    </aside>
  );
}

export default function FeedPage() {
  const feed = useStore((s) => s.feed),
    session = useStore((s) => s.session),
    posts = useStore((s) => s.posts),
    following = useStore((s) => s.following);
  const [tab, setTab] = useState<"selection" | "following">("selection");
  if (!feed) return null;
  if (session?.status === "ended" && session.receipt)
    return (
      <div className="mx-auto max-w-[780px] px-5 py-10">
        <ReceiptCard receipt={session.receipt} />
        <Link
          href="/session"
          className="mt-5 inline-block text-[12px] text-muted"
        >
          Receipt and unfinished selection{" "}
          <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
        </Link>
      </div>
    );
  const priority = (id: string) => {
    const p = posts.find((p) => p.id === id);
    return p?.media?.kind === "image"
      ? 0
      : p?.type === "note"
        ? 1
        : p?.type === "video"
          ? 2
          : 3;
  };
  const previewItems = [...feed.items]
    .sort((a, b) => priority(a.postId) - priority(b.postId))
    .slice(0, 6);
  const rows = (session?.plan ?? previewItems).flatMap((item) => {
    const post = posts.find(
      (p) =>
        p.id === item.postId &&
        p.status === "screened" &&
        p.quality?.outcome === "allow",
    );
    return post ? [{ item, post }] : [];
  });
  const followed = posts
    .filter(
      (p) =>
        following.includes(p.authorHandle) &&
        p.status === "screened" &&
        p.quality?.outcome === "allow" &&
        p.verdict !== "junk",
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 15);
  return (
    <div className="mx-auto grid max-w-[1120px] items-start gap-8 px-3 py-3 sm:px-7 sm:py-7 xl:grid-cols-[minmax(0,650px)_270px] xl:gap-10 xl:px-9">
      <div className="min-w-0">
        <header className="mb-3 flex items-center justify-between gap-3 px-1 sm:mb-5">
          <div>
            <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-.045em] text-ink sm:text-[32px]">
              Life, at your pace<span className="text-value">.</span>
            </h1>
            <p className="mt-1 hidden text-[12px] text-muted sm:block">
              Good people. Fresh perspectives. Room to breathe.
            </p>
          </div>
          <Link
            href="/create?kind=note"
            aria-label="Share a moment"
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-line-2 bg-card px-3 text-[12px] font-medium text-ink hover:border-value sm:h-10"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Share a moment</span>
          </Link>
        </header>
        <SessionPlanner />
        <div className="my-1">
          <LaterReflections />
        </div>
        <>
            <div className="mb-3 flex items-center gap-5 border-b border-line px-1 sm:mt-2 sm:mb-4">
              {(
                [
                  ["selection", "For your time"],
                  ["following", "Following"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={cn(
                    "-mb-px border-b-2 py-3 text-[12px] font-medium sm:py-3.5",
                    tab === id
                      ? "border-value text-ink"
                      : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto text-[10px] text-muted">
                {tab === "selection" ? rows.length : followed.length} posts · an
                ending
              </span>
            </div>
            <ol className="space-y-5">
              {tab === "selection"
                ? rows.map(({ item, post }) => (
                    <FeedCard key={post.id} post={post} item={item} />
                  ))
                : followed.map((post) => (
                    <FeedCard key={post.id} post={post} />
                  ))}
            </ol>
            {tab === "selection" && !rows.length && (
              <section aria-live="polite" className="rounded-2xl border border-line bg-card p-5 sm:p-6">
                <h2 className="font-display text-[21px] font-medium tracking-tight text-ink">
                  {session?.poolIds.length || feed.items.length || feed.sparks.length
                    ? "No posts fit this session yet."
                    : "No unread posts in your topics today."}
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-body">
                  {session?.poolIds.length || feed.items.length || feed.sparks.length
                    ? "Use Adjust above to try more time or all your chosen topics. Your selection stays within the same daily pool."
                    : "Your daily selection is finite. You can revisit something you saved or browse approved posts in Explore."}
                </p>
                <div className="mt-4 flex flex-wrap gap-4 text-[12px] font-medium text-value">
                  <Link href="/saved">Open Saved</Link>
                  <Link href="/explore">Explore posts</Link>
                </div>
              </section>
            )}
            {tab === "following" && !followed.length && (
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="mb-4 text-[13px] text-body">
                  Your people make this space yours. Follow someone to find
                  their posts here.
                </p>
                <PeopleToFollow limit={3} />
              </div>
            )}
            <section className="mt-6 flex flex-col items-center rounded-[26px] border border-dashed border-line-2 px-6 py-9 text-center">
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-value-soft text-value">
                <Smile className="h-6 w-6" strokeWidth={1.5} />
              </span>
              <h2 className="font-display text-[23px] font-medium tracking-tight text-ink">
                A good place to leave it.
              </h2>
              <p className="mt-2 max-w-xs text-[12px] leading-[1.8] text-muted">
                Your selection ends here. You don’t need to see it all to make
                your time worthwhile.
              </p>
              <FinishSessionButton className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[12px] font-medium text-paper" />
            </section>
        </>
      </div>
      <SocialRail />
    </div>
  );
}
