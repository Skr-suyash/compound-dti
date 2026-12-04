"use client";

import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Search,
  X,
  Quote,
  FileText,
  Play,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PostMedia, SparkThumb } from "@/components/media";
import { Avatar } from "@/components/ui";
import { QualityBadge } from "@/components/quality-review";
import { captionFor } from "@/components/social";
import { TOPICS, topicName } from "@/lib/seed";
import { isHumorPost } from "@/lib/humor";
import { authorFor, useStore } from "@/lib/store";
import type { Post, TopicId } from "@/lib/types";
import { cn } from "@/lib/utils";

const FORMATS = [
  ["all", "A little of everything"],
  ["humor", "Just for a laugh"],
  ["note", "Conversations"],
  ["image", "In pictures"],
  ["read", "Longer thoughts"],
  ["watch", "Watch by choice"],
] as const;
type Format = (typeof FORMATS)[number][0];

function DiscoveryCard({ post }: { post: Post }) {
  const user = useStore((s) => s.user),
    saved = useStore((s) => s.saved.includes(post.id));
  const a = authorFor(post.authorHandle, user);
  const visual = ["image", "youtube", "spark"].includes(post.media?.kind ?? "");
  const destination =
    post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`;
  return (
    <article className="social-card flex h-full min-w-0 flex-col overflow-hidden rounded-[24px] border border-line bg-card">
      <Link
        href={destination}
        className={cn(
          "group relative block overflow-hidden",
          !visual && "m-3 mb-0 rounded-2xl bg-paper p-5",
          post.type === "note" && "bg-value-soft/45",
        )}
      >
        {visual ? (
          <div className="aspect-[4/3] overflow-hidden [&>div]:h-full [&>div]:max-h-none [&>div]:rounded-none [&>div]:border-0 [&_img]:h-full [&_img]:w-full [&_img]:object-cover">
            {post.media?.kind === "spark" ? (
              <SparkThumb
                post={post}
                className="w-full px-5 pt-4 pb-12 [&_p:last-child]:text-[22px]"
              />
            ) : (
              <PostMedia post={post} variant="card" />
            )}
          </div>
        ) : post.type === "note" ? (
          <>
            <Quote className="mb-5 h-6 w-6 text-value/45" strokeWidth={1.5} />
            <p className="line-clamp-5 min-h-28 text-[17px] leading-[1.65] tracking-[-.015em] text-ink">
              {post.body}
            </p>
            <span className="mt-5 inline-flex items-center gap-1 text-[10px] font-medium text-value">
              A conversation starter <ArrowUpRight className="h-3 w-3" />
            </span>
          </>
        ) : (
          <>
            <FileText
              className="mb-5 h-6 w-6 text-value/60"
              strokeWidth={1.5}
            />
            <h2 className="min-h-16 font-display text-[23px] leading-[1.2] font-semibold tracking-tight text-ink">
              {post.title}
            </h2>
            <p className="mt-3 line-clamp-3 text-[12px] leading-relaxed text-body">
              {captionFor(post)}
            </p>
            <span className="mt-5 block text-[10px] text-value">
              About {post.readMinutes} min · open when you choose
            </span>
          </>
        )}
        {(post.type === "video" || post.type === "spark") && (
          <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-ink/85 px-3 py-1.5 text-[10px] text-paper">
            <Play className="h-3 w-3" /> Manual play
          </span>
        )}
      </Link>
      {visual && (
        <Link
          href={destination}
          className="px-5 pt-4 font-display text-[19px] leading-snug font-semibold tracking-tight text-ink"
        >
          {post.title}
        </Link>
      )}
      <div className="flex-1" />
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <Link href={`/u/${a.handle}`}>
          <Avatar
            name={a.name}
            tone={a.tone}
            size={32}
            src={
              post.isSeed && a.handle === "nisha.design"
                ? "/demo/nisha-portrait.webp"
                : undefined
            }
          />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            href={`/u/${a.handle}`}
            className="block truncate text-[11px] font-semibold text-ink"
          >
            {a.name}
          </Link>
          <p className="mt-0.5 text-[10px] text-muted">
            {topicName(post.topic)}
          </p>
        </div>
        <button
          onClick={() => void useStore.getState().toggleSave(post.id)}
          aria-label={saved ? `Unsave ${post.title}` : `Save ${post.title}`}
          className="rounded-full p-2 text-muted hover:bg-paper-2"
        >
          {saved ? (
            <BookmarkCheck className="h-4 w-4 text-value" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
        <QualityBadge post={post} />
        <Link href={destination} className="text-[10px] text-muted">
          Take a look <ArrowUpRight className="ml-0.5 inline h-3 w-3" />
        </Link>
      </div>
    </article>
  );
}

function BrowseResults({ posts }: { posts: Post[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(posts.length / 12);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  function changePage(next: number) {
    setPage(next);
    document
      .getElementById("browse-results")
      ?.scrollIntoView({ block: "start" });
  }
  return (
    <section id="browse-results" className="mt-7 scroll-mt-28">
      <p aria-live="polite" className="mb-4 text-[11px] text-muted">
        {posts.length} posts · newest first · no watch-time ranking
      </p>
      <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {posts.slice(currentPage * 12, (currentPage + 1) * 12).map((post) => (
          <DiscoveryCard key={post.id} post={post} />
        ))}
      </div>
      {!posts.length && (
        <div className="rounded-3xl border border-dashed border-line-2 px-6 py-14 text-center">
          <Search
            className="mx-auto mb-4 h-7 w-7 text-value"
            strokeWidth={1.5}
          />
          <h2 className="font-display text-xl font-medium text-ink">
            A different direction, perhaps?
          </h2>
          <p className="mt-2 text-[13px] text-muted">
            Try another topic, format, or a simpler search.
          </p>
        </div>
      )}
      {pages > 1 && (
        <nav
          aria-label="Explore pages"
          className="mt-7 flex items-center justify-center gap-5"
        >
          <button
            disabled={currentPage === 0}
            onClick={() => changePage(currentPage - 1)}
            aria-label="Previous page"
            className="rounded-full border border-line-2 bg-card p-2.5 text-ink disabled:opacity-30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-[12px] text-muted">
            {currentPage + 1} of {pages}
          </span>
          <button
            disabled={currentPage + 1 === pages}
            onClick={() => changePage(currentPage + 1)}
            aria-label="Next page"
            className="rounded-full border border-line-2 bg-card p-2.5 text-ink disabled:opacity-30"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </nav>
      )}
      <p className="mt-8 text-center text-[11px] text-muted">
        Curiosity has its own pace. There’s no need to catch up.
      </p>
    </section>
  );
}

export default function ExplorePage() {
  const posts = useStore((s) => s.posts);
  const [q, setQ] = useState(""),
    [topic, setTopic] = useState<TopicId | "all">("all"),
    [format, setFormat] = useState<Format>("all");
  const visible = posts
    .filter(
      (p) =>
        p.status === "screened" &&
        p.quality?.outcome === "allow" &&
        p.verdict !== "junk" &&
        p.verdict !== "stopped" &&
        (topic === "all" || p.topic === topic) &&
        (format === "all" ||
          (format === "humor"
            ? isHumorPost(p.id)
            : format === "read"
            ? ["text", "link"].includes(p.type)
            : format === "watch"
              ? ["video", "spark"].includes(p.type)
              : p.type === format)) &&
        (!q.trim() ||
          `${p.title} ${p.body}`
            .toLowerCase()
            .includes(q.trim().toLowerCase())),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="mx-auto max-w-[1120px] px-4 py-7 sm:px-8 sm:py-9">
      <header className="mb-6">
        <p className="mb-2 text-[11px] font-medium text-value">
          A deliberate detour
        </p>
        <h1 className="font-display text-[32px] font-semibold tracking-[-.045em] text-ink sm:text-[40px]">
          Follow your curiosity<span className="text-value">.</span>
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-body">
          Find a new perspective, a creative spark, or someone who sees it
          differently.
        </p>
      </header>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
        <input
          aria-label="Search posts"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="What are you curious about?"
          className="h-12 w-full rounded-2xl border border-line-2 bg-card pr-12 pl-12 text-[14px] text-ink outline-none placeholder:text-muted focus:border-value"
        />
        {q && (
          <button
            onClick={() => setQ("")}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-2 text-muted"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div
        aria-label="Topics"
        className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1"
      >
        {[{ id: "all" as const, name: "All interests" }, ...TOPICS].map((t) => (
          <button
            key={t.id}
            onClick={() => setTopic(t.id)}
            aria-pressed={topic === t.id}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-2 text-[12px] transition-colors",
              topic === t.id
                ? "border-ink bg-ink text-paper"
                : "border-line bg-card text-body hover:border-value",
            )}
          >
            {t.name}
          </button>
        ))}
      </div>
      <div
        aria-label="Content formats"
        className="no-scrollbar mt-4 flex gap-5 overflow-x-auto border-b border-line"
      >
        {FORMATS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFormat(id)}
            aria-pressed={format === id}
            className={cn(
              "shrink-0 border-b-2 py-3 text-[11px]",
              format === id
                ? "border-value font-medium text-ink"
                : "border-transparent text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {format === "humor" && (
        <p className="mt-4 text-[12px] leading-relaxed text-body" role="status">
          Short skits, campus moments, and everyday laughs. Enjoyment counts as value.
        </p>
      )}
      <BrowseResults key={`${q}:${topic}:${format}`} posts={visible} />
    </div>
  );
}
