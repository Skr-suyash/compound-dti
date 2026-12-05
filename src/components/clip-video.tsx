"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { SESSION_ACTIVITY_EVENT } from "@/lib/session-clock";
import type { Media } from "@/lib/types";
import { Button } from "./ui";
import { VideoPoster } from "./media";

type Player = {
  destroy: () => void;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  pauseVideo: () => void;
  playVideo: () => void;
};

type PlayerEvent = { target: Player; data: number };
type YouTube = {
  Player: new (frame: HTMLIFrameElement, options: {
    events: {
      onReady: (event: PlayerEvent) => void;
      onStateChange: (event: PlayerEvent) => void;
      onError: () => void;
      onAutoplayBlocked: () => void;
    };
  }) => Player;
};

let loading: Promise<YouTube> | null = null;

function loadPlayer() {
  const api = window as Window & {
    YT?: YouTube;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (api.YT?.Player) return Promise.resolve(api.YT);
  loading ??= new Promise<YouTube>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = api.onYouTubeIframeAPIReady;
    function finish() {
      clearTimeout(timeout);
      api.onYouTubeIframeAPIReady = previous;
      if (api.YT?.Player) resolve(api.YT);
      else {
        script.remove();
        reject(new Error("Video player unavailable"));
      }
    }
    const timeout = window.setTimeout(finish, 10000);
    api.onYouTubeIframeAPIReady = () => {
      try { previous?.(); } finally { finish(); }
    };
    script.onerror = finish;
    script.src = "https://www.youtube.com/iframe_api";
    document.head.append(script);
  }).catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

type Playback = "idle" | "loading" | "ready" | "playing" | "paused" | "ended" | "unavailable" | "too-long";

export function ClipVideo({
  media,
  onOpen,
}: {
  media: Extract<Media, { kind: "youtube" }>;
  onOpen: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const onOpenRef = useRef(onOpen);
  const [state, setState] = useState<Playback>("idle");
  const [muted, setMuted] = useState(true);
  const [thumbFailed, setThumbFailed] = useState(false);
  const connected = ["loading", "ready", "playing", "paused"].includes(state);

  useEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);

  useEffect(() => {
    const container = host.current;
    if (!connected || !container) return;
    let cancelled = false;
    let opened = false;
    let durationTimer: number | undefined;
    const frame = document.createElement("iframe");
    const url = new URL(`https://www.youtube-nocookie.com/embed/${media.id}`);
    for (const [key, value] of Object.entries({
      enablejsapi: "1", origin: location.origin, controls: "0", disablekb: "1",
      playsinline: "1", fs: "0", rel: "0", cc_load_policy: "1",
    })) url.searchParams.set(key, value);
    frame.src = url.href;
    frame.title = media.title;
    frame.allow = "autoplay; encrypted-media";
    frame.tabIndex = -1;
    frame.className = "pointer-events-none absolute inset-0 h-full w-full";
    container.append(frame);

    const timeout = window.setTimeout(() => setState("unavailable"), 15000);
    void loadPlayer().then((api) => {
      if (cancelled) return;
      player.current = new api.Player(frame, {
        events: {
          onReady: ({ target }) => {
            if (cancelled) return;
            clearTimeout(timeout);
            target.mute();
            setState("ready");
          },
          onAutoplayBlocked: () => {
            if (!cancelled) setState("ready");
          },
          onError: () => {
            if (!cancelled) setState("unavailable");
          },
          onStateChange: ({ target, data }) => {
            if (cancelled) return;
            clearTimeout(durationTimer);
            if (data === 0) setState("ended");
            if (data === 2) setState("paused");
            if (data !== 1) return;

            const verifyDuration = (attempts: number) => {
              const duration = target.getDuration();
              if (duration <= 0 && attempts > 0) {
                durationTimer = window.setTimeout(() => verifyDuration(attempts - 1), 100);
                return;
              }
              if (!Number.isFinite(duration) || duration <= 0 || duration > 180) {
                target.mute();
                target.pauseVideo();
                setState(duration > 180 ? "too-long" : "unavailable");
                return;
              }
              if (!opened) {
                opened = true;
                onOpenRef.current();
              }
              setState("playing");
            };
            verifyDuration(20);
          },
        },
      });
    }).catch(() => {
      if (!cancelled) setState("unavailable");
    });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      clearTimeout(durationTimer);
      player.current?.destroy();
      player.current = null;
      frame.remove();
    };
  }, [connected, media.id, media.title]);

  useEffect(() => {
    if (state !== "playing") return;
    const activity = () => window.dispatchEvent(new Event(SESSION_ACTIVITY_EVENT));
    activity();
    const id = window.setInterval(activity, 15000);
    return () => clearInterval(id);
  }, [state]);

  const canSeePlayer = state === "playing" || state === "paused";
  return (
    <div className="relative flex h-full w-full items-center overflow-hidden bg-[#101d18] text-white">
      <div
        ref={host}
        className={`absolute inset-0 ${canSeePlayer ? "" : "opacity-0"}`}
      />
      {state === "idle" && (
        <button
          type="button"
          onClick={() => setState("loading")}
          className="group absolute inset-0"
          aria-label={`Load ${media.title}`}
        >
          <VideoPoster media={media} large failed={thumbFailed} onFail={() => setThumbFailed(true)} />
        </button>
      )}
      {state !== "idle" && (
        <div className={`relative mx-auto flex max-w-xs flex-col items-center gap-3 px-5 text-center ${canSeePlayer ? "mt-auto pb-4" : ""}`}>
          {state === "loading" && <p role="status">Loading clip…</p>}
          {state === "ready" && (
            <Button onClick={() => player.current?.playVideo()} className="bg-white! text-[#20372d]!">
              <Play className="size-4" /> Play video
            </Button>
          )}
          {canSeePlayer && (
            <div className="flex gap-2 rounded-full bg-black/70 p-1.5">
              <button
                type="button"
                className="rounded-full p-2.5 hover:bg-white/20"
                aria-label={state === "playing" ? "Pause video" : "Resume video"}
                onClick={() => state === "playing" ? player.current?.pauseVideo() : player.current?.playVideo()}
              >
                {state === "playing" ? <Pause className="size-4" /> : <Play className="size-4" />}
              </button>
              <button
                type="button"
                className="rounded-full p-2.5 hover:bg-white/20"
                aria-label={muted ? "Unmute video" : "Mute video"}
                onClick={() => {
                  if (muted) player.current?.unMute();
                  else player.current?.mute();
                  setMuted(!muted);
                }}
              >
                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
            </div>
          )}
          {state === "ended" && <p role="status">Clip finished.</p>}
          {state === "too-long" && <p>This video is longer than three minutes.</p>}
          {state === "unavailable" && (
            <>
              <p role="status">This video couldn’t play here.</p>
              <Button variant="outline" className="text-white! hover:bg-white/10!" onClick={() => setState("idle")}>
                Try again
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
