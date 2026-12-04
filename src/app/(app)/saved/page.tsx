"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, BookmarkCheck } from "lucide-react";
import { Avatar } from "@/components/ui";
import { QualityBadge } from "@/components/quality-review";
import { authorFor, useStore } from "@/lib/store";
import { captionFor } from "@/components/social";
import { topicName } from "@/lib/seed";

export default function SavedPage() {
  const posts = useStore((s) => s.posts),
    saved = useStore((s) => s.saved),
    user = useStore((s) => s.user);
  const selection = saved.flatMap((id) => {
    const p = posts.find(
      (p) =>
        p.id === id &&
        p.status === "screened" &&
        p.quality?.outcome === "allow",
    );
    return p ? [p] : [];
  });
  return (
    <div className="mx-auto max-w-[800px] px-4 py-8 sm:px-8 sm:py-10">
      <header className="mb-7">
        <p className="mb-3 flex items-center gap-2 text-[11px] font-medium text-value">
          <Bookmark className="h-4 w-4" /> A little shelf of good things
        </p>
        <h1 className="font-display text-[36px] font-semibold tracking-[-.045em] text-ink">
          For another moment<span className="text-value">.</span>
        </h1>
        <p className="mt-2 text-[13px] text-muted">
          Saved by you. Revisit when the time feels right.
        </p>
      </header>
      <div className="space-y-4">
        {selection.map((post) => {
          const a = authorFor(post.authorHandle, user);
          return (
            <article
              key={post.id}
              className="social-card rounded-[22px] border border-line bg-card p-5"
            >
              <div className="flex items-center gap-2.5">
                <Avatar name={a.name} tone={a.tone} size={32} />
                <span className="flex-1 text-[12px] font-medium text-ink">
                  {a.name}
                </span>
                <QualityBadge post={post} />
              </div>
              <Link
                href={
                  post.type === "spark" ? `/sparks/${post.id}` : `/p/${post.id}`
                }
                className="mt-4 block"
              >
                <h2 className="font-display text-[21px] font-semibold tracking-tight text-ink">
                  {post.title}
                </h2>
                <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-body">
                  {captionFor(post)}
                </p>
              </Link>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                <span className="text-[11px] text-muted">
                  {topicName(post.topic)}
                </span>
                <button
                  onClick={() => void useStore.getState().toggleSave(post.id)}
                  className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[11px] text-value"
                  aria-label={`Unsave ${post.title}`}
                >
                  <BookmarkCheck className="h-4 w-4" /> Saved
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!selection.length && (
        <section className="rounded-[26px] border border-dashed border-line-2 px-6 py-14 text-center">
          <Bookmark
            className="mx-auto mb-5 h-9 w-9 text-value"
            strokeWidth={1.2}
          />
          <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
            Keep what stays with you.
          </h2>
          <p className="mx-auto mt-3 max-w-xs text-[13px] leading-relaxed text-muted">
            Tap the bookmark on a post to give it a place here. There’s no
            reading target to catch up on.
          </p>
          <Link
            href="/feed"
            className="mt-6 inline-flex items-center gap-1.5 text-[12px] font-medium text-value"
          >
            Back to your space <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}
    </div>
  );
}
