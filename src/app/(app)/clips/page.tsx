"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bookmark, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clapperboard,
  Clock3, MessageCircle, ShieldCheck, Zap,
} from "lucide-react";
import { ClipVideo } from "@/components/clip-video";
import { FinishSessionButton, SessionPlanner, useSessionClock } from "@/components/intentional-session";
import { LocalClipPlayer, sparkBackground } from "@/components/media";
import { SceneView } from "@/components/spark-player";
import { Button, ButtonLink } from "@/components/ui";
import { ValueReflection } from "@/components/value-reflection";
import { topicName } from "@/lib/seed";
import { SESSION_ACTIVITY_EVENT } from "@/lib/session-clock";
import { useStore } from "@/lib/store";
import type { Media, Post } from "@/lib/types";
import { cn } from "@/lib/utils";

function subscribeToForeground(listener: () => void) {
  window.addEventListener("focus", listener);
  window.addEventListener("blur", listener);
  document.addEventListener("visibilitychange", listener);
  return () => {
    window.removeEventListener("focus", listener);
    window.removeEventListener("blur", listener);
    document.removeEventListener("visibilitychange", listener);
  };
}

const inForeground = () => document.visibilityState === "visible" && document.hasFocus();
const serverForeground = () => false;
const finishClass = "inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink-2";

function SparkClip({
  media,
  onOpen,
}: {
  media: Extract<Media, { kind: "spark" }>;
  onOpen: () => void;
}) {
  const [scene, setScene] = useState<number | null>(null);
  function start() {
    onOpen();
    setScene(0);
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden text-white"
      style={{ background: sparkBackground(media.theme) }}
    >
      {scene === null ? (
        <div className="m-auto px-6 text-center">
          <Zap className="mx-auto mb-4 size-8 text-white/85" />
          <button
            type="button"
            onClick={start}
            className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#20372d] hover:bg-white/85"
          >
            Open Spark
          </button>
          <p className="mt-3 text-xs text-white/80">{media.scenes.length} scenes, at your pace</p>
        </div>
      ) : (
        <>
          <div className="flex gap-1.5 px-5 pt-5" aria-label={`Scene ${scene + 1} of ${media.scenes.length}`}>
            {media.scenes.map((_, index) => (
              <span key={index} className={cn("h-1 flex-1 rounded-full", index <= scene ? "bg-white" : "bg-white/25")} />
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
            <SceneView key={scene} scene={media.scenes[scene]!} theme={media.theme} />
          </div>
          <div className="flex items-center justify-between gap-2 px-5 pb-4">
            <button
              type="button"
              onClick={() => setScene(scene - 1)}
              disabled={scene === 0}
              aria-label="Previous scene"
              className="rounded-full bg-black/30 p-2.5 disabled:opacity-40"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setScene(scene + 1)}
              disabled={scene === media.scenes.length - 1}
              aria-label="Next scene"
              className="rounded-full bg-black/30 p-2.5 disabled:opacity-40"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function ClipCard({
  post,
  advance,
}: {
  post: Post;
  advance: (step: number) => void;
}) {
  const saved = useStore((s) => s.saved.includes(post.id));
  const foreground = useSyncExternalStore(subscribeToForeground, inForeground, serverForeground);
  const [opened, setOpened] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const lastSwipe = useRef(0);
  const media = post.media;

  function open() {
    if (!opened) {
      setOpened(true);
      void useStore.getState().openPost(post.id);
    }
  }

  return (
    <article className="overflow-hidden rounded-[26px] border border-line bg-card shadow-[0_18px_42px_-28px_rgba(18,48,34,.48)]">
      <div
        className="relative h-[clamp(270px,calc(100svh-25rem),550px)] touch-pan-x overflow-hidden bg-paper-2 lg:h-[clamp(340px,calc(100svh-19rem),550px)]"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          swipe.current = touch && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { swipe.current = null; }}
        onTouchEnd={(event) => {
          const start = swipe.current;
          swipe.current = null;
          const touch = event.changedTouches[0];
          if (!start || !touch) return;
          const dy = touch.clientY - start.y;
          if (Math.abs(dy) < 55 || Math.abs(dy) <= Math.abs(touch.clientX - start.x)) return;
          lastSwipe.current = performance.now();
          advance(dy < 0 ? 1 : -1);
        }}
        onClickCapture={(event) => {
          if (lastSwipe.current && performance.now() - lastSwipe.current < 350) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {media?.kind === "spark" && <SparkClip media={media} onOpen={open} />}
        {media?.kind === "clip" && foreground && (
          <LocalClipPlayer
            src={media.src}
            title={post.title}
            className="h-full"
            onPlay={open}
            onTimeUpdate={() => window.dispatchEvent(new Event(SESSION_ACTIVITY_EVENT))}
          />
        )}
        {media?.kind === "clip" && !foreground && (
          <p className="grid h-full place-items-center px-6 text-center text-sm text-body">Return to this tab to play the clip.</p>
        )}
        {media?.kind === "youtube" && (
          foreground
            ? <ClipVideo media={media} onOpen={open} />
            : <p className="grid h-full place-items-center px-6 text-center text-sm text-body">Return to this tab to play the clip.</p>
        )}
      </div>
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          {media?.kind === "spark" ? <Zap className="size-3.5 shrink-0 text-value" /> : <Clapperboard className="size-3.5 shrink-0 text-value" />}
          {media?.kind === "spark" ? "Spark" : "Short video"} · {topicName(post.topic)}
        </div>
        <h2 className="mt-2 font-display text-xl leading-tight font-semibold text-ink">{post.title}</h2>
        {post.isSeed && post.id.startsWith("clip-preview-") && post.url ? (
          <a href={post.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-muted hover:text-value">
            Source · {post.site}
          </a>
        ) : (
          <Link href={`/u/${post.authorHandle}`} className="mt-1 inline-block text-sm text-muted hover:text-value">
            @{post.authorHandle}
          </Link>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button size="sm" variant="ghost" aria-pressed={saved} onClick={() => void useStore.getState().toggleSave(post.id)}>
            <Bookmark className={cn("size-4", saved && "fill-current text-value")} />
            {saved ? "Saved" : "Save"}
          </Button>
          <ButtonLink
            size="sm"
            variant="ghost"
            href={`/${media?.kind === "spark" ? "sparks" : "p"}/${post.id}`}
          >
            <MessageCircle className="size-4" /> Open post
          </ButtonLink>
        </div>
        {opened && (
          <details className="mt-3 border-t border-line pt-3">
            <summary className="cursor-pointer text-sm font-medium text-value">Was it worth your time?</summary>
            <div className="mt-3"><ValueReflection post={post} /></div>
          </details>
        )}
      </div>
    </article>
  );
}

function ClipSelection({ clips }: { clips: Post[] }) {
  const { session, elapsed } = useSessionClock();
  const [selected, setSelected] = useState<string | null>();
  const index = Math.max(0, clips.findIndex((post) => post.id === selected));
  const post = clips[index];
  const over = !!session && elapsed >= session.budgetMinutes * 60;
  const ended = selected === null;
  const paused = session?.status === "paused";

  if (!session) return <SessionPlanner />;
  if (session.status === "ended" || over || paused || ended || !post) {
    const title = session.status === "ended" ? "Session finished"
      : over ? "Your time is up"
      : paused ? "Your session is paused"
      : ended ? "You’re caught up"
      : "No clips in this selection";
    const description = session.status === "ended" ? "Your private receipt is ready."
      : over ? "Playback has stopped at your chosen limit."
      : paused ? "Use Resume above when you’re ready to watch again."
      : ended ? "You’ve reached the end of this selection."
      : "Clips come from your current plan. A different intention or topic may include more.";
    return (
      <section className="rounded-[26px] border border-line bg-card p-7 sm:p-9" aria-live="polite">
        {over || paused ? <Clock3 className="size-6 text-value" /> : <Clapperboard className="size-6 text-value" />}
        <h2 className="mt-4 font-display text-2xl font-semibold text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-body">{description}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <FinishSessionButton className={finishClass} />
          <ButtonLink href="/feed" variant="outline">Back to Today</ButtonLink>
        </div>
      </section>
    );
  }

  function advance(step: number) {
    if (index + step < 0) return;
    setSelected(clips[index + step]?.id ?? null);
  }

  return (
    <>
      <nav aria-label="Clip navigation" className="mb-3 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => advance(-1)} disabled={index === 0}>
          <ChevronUp className="size-4" /> Previous
        </Button>
        <div className="text-center text-[11px] text-muted">
          <p aria-live="polite" className="font-mono">{index + 1} / {clips.length}</p>
          {index < clips.length - 1 && <p className="lg:hidden">Swipe up for next</p>}
        </div>
        <Button size="sm" onClick={() => advance(1)}>
          {index === clips.length - 1 ? "End of clips" : "Next clip"} <ChevronDown className="size-4" />
        </Button>
      </nav>
      <div
        tabIndex={0}
        role="group"
        aria-label="Clip player. Use the up and down arrow keys to change clips."
        className="rounded-[26px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-value"
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            advance(event.key === "ArrowDown" ? 1 : -1);
          }
        }}
      >
        <ClipCard key={post.id} post={post} advance={advance} />
      </div>
    </>
  );
}

export default function ClipsPage() {
  const session = useStore((s) => s.session);
  const feed = useStore((s) => s.feed);
  const posts = useStore((s) => s.posts);
  const [showSamples, setShowSamples] = useState(true);
  useEffect(() => { void useStore.getState().refresh(); }, []);

  function eligible(post: Post | undefined): post is Post {
    if (
      !post || post.status !== "screened" || post.quality?.outcome !== "allow" ||
      post.verdict === "junk" || post.verdict === "stopped"
    ) return false;
    if (post.media?.kind === "spark") return post.media.scenes.length > 0;
    if (post.media?.kind === "clip") return !!post.isSeed || !!post.quality.humanReviewed;
    return post.media?.kind === "youtube" && !!post.media.short && post.quality.humanReviewed;
  }
  const planned = (session?.plan ?? []).map(({ postId }) => posts.find((post) => post.id === postId)).filter(eligible);
  const samples = posts.filter((post) => post.isSeed && post.id.startsWith("clip-preview-") && eligible(post))
    .sort((a, b) => a.id.localeCompare(b.id));
  const viewingSamples = showSamples && samples.length > 0;
  const starterLessons = planned.some((post) => post.media?.kind === "clip")
    ? []
    : posts.filter((post) => post.isSeed && post.media?.kind === "clip" && !post.id.startsWith("clip-preview-") && eligible(post))
      .sort((a, b) => a.id.localeCompare(b.id));
  const clips = viewingSamples ? samples : [...starterLessons, ...planned];

  return (
    <div className="mx-auto max-w-[540px] px-3 py-4 sm:px-6 sm:py-7">
      <header className="mb-4 flex items-center justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-[30px] leading-none font-semibold tracking-[-.045em] text-ink sm:text-[36px]">Clips<span className="text-value">.</span></h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="size-3.5 shrink-0 text-value" />
            {viewingSamples ? "Curated demo videos · NASA" : starterLessons.length ? "Starter lessons and clips from your plan" : "Reviewed short videos and Sparks from your plan"}
          </p>
        </div>
        <ButtonLink href="/create?kind=video" size="sm" variant="outline" className="shrink-0">Share a video</ButtonLink>
      </header>
      {samples.length > 0 && (
        <div className="mb-3 flex gap-2" role="group" aria-label="Clip selection">
          <Button size="sm" variant={viewingSamples ? "accent" : "outline"} aria-pressed={viewingSamples} onClick={() => setShowSamples(true)}>
            Sample videos
          </Button>
          <Button size="sm" variant={viewingSamples ? "outline" : "accent"} aria-pressed={!viewingSamples} onClick={() => setShowSamples(false)}>
            Your plan
          </Button>
        </div>
      )}
      {feed ? <ClipSelection key={`${session?.id ?? "new"}:${viewingSamples}`} clips={clips} /> : (
        <p className="rounded-2xl border border-line bg-card p-5 text-sm text-body" role="status">Loading today’s selection…</p>
      )}
    </div>
  );
}
