"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, MessageCircle, Users } from "lucide-react";
import { CIRCLES } from "@/lib/seed";
import { useStore, authorFor } from "@/lib/store";
import { Avatar, Button } from "@/components/ui";
import { QualityBadge } from "@/components/quality-review";
import { FinishSessionButton } from "@/components/intentional-session";
import { PostMedia } from "@/components/media";
import { cn } from "@/lib/utils";
export default function CirclePage() {
  const { id } = useParams<{ id: string }>(),
    circle = CIRCLES.find((c) => c.id === id);
  const posts = useStore((s) => s.posts),
    user = useStore((s) => s.user),
    joined = useStore((s) => s.circles.includes(id)),
    stats = useStore((s) => s.circleStats[id]);
  if (!circle)
    return <p className="p-8 text-body">This Circle is unavailable.</p>;
  const selection = posts
    .filter(
      (p) =>
        p.topic === circle.topic &&
        p.status === "screened" &&
        p.quality?.outcome === "allow" &&
        p.verdict !== "junk",
    )
    .slice(0, 10);
  return (
    <div className="mx-auto max-w-[800px] px-5 py-8">
      <Link
        href="/circles"
        className="flex items-center gap-2 text-[12px] text-muted"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Circles
      </Link>
      <div className="mt-6 rounded-[28px] border border-line bg-card p-7">
        <span
          className={cn(
            "mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl font-display text-lg font-semibold",
            circle.cls,
          )}
        >
          {circle.short}
        </span>
        <p className="font-mono text-[10px] tracking-widest text-value uppercase">
          A small place to connect
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">
          {circle.name}
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-body">
          Share what you’re working on, ask a real question, or offer a useful
          perspective. Humor is welcome. Withheld payoffs and engagement traps
          are reviewed before distribution.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-2 text-[12px] text-muted">
            <Users className="h-4 w-4" />
            {stats?.members ?? 0} members
          </span>
          <Button
            size="sm"
            variant={joined ? "outline" : "accent"}
            onClick={() => void useStore.getState().toggleCircle(id)}
          >
            {joined ? "Leave Circle" : "Join Circle"}
          </Button>
          <Link
            href={`/create?kind=note&topic=${circle.topic}`}
            className="text-[12px] font-medium text-value"
          >
            Start a conversation
          </Link>
        </div>
      </div>
      <p className="my-5 text-[12px] text-muted">
        Today’s conversation starters · {selection.length} posts, then an
        ending. Seed examples are labelled.
      </p>
      <div className="space-y-3">
        {selection.map((p) => {
          const author = authorFor(p.authorHandle, user);
          return (
            <Link
              key={p.id}
              href={`/p/${p.id}#replies`}
              className="social-card block overflow-hidden rounded-[24px] border border-line bg-card p-5 transition-colors hover:border-line-2"
            >
              <div className="flex items-center gap-3">
                <Avatar
                  name={author.name}
                  tone={author.tone}
                  size={36}
                  src={
                    p.isSeed && author.handle === "nisha.design"
                      ? "/demo/nisha-portrait.webp"
                      : undefined
                  }
                />
                <p className="flex-1 text-[12px] font-medium text-ink">
                  {author.name}
                </p>
                <QualityBadge post={p} />
              </div>
              {p.media?.kind === "image" && (
                <div className="mt-4 overflow-hidden rounded-2xl">
                  <PostMedia post={p} variant="card" />
                </div>
              )}
              <p className="mt-3 text-[16px] leading-relaxed text-ink">
                {p.type === "note" ? p.body : p.title}
              </p>
              <p className="mt-3 flex items-center gap-2 text-[11px] text-value">
                <MessageCircle className="h-3.5 w-3.5" />
                Open the conversation
              </p>
            </Link>
          );
        })}
      </div>
      <div className="mt-6 rounded-2xl border border-dashed border-line-2 p-5">
        <p className="mb-3 text-[13px] text-body">
          That’s this Circle’s selection. You can leave here.
        </p>
        <FinishSessionButton className="inline-flex items-center gap-2 text-[12px] font-medium text-value" />
      </div>
    </div>
  );
}
