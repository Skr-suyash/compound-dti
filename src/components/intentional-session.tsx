"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  Clock3,
  Coffee,
  Compass,
  DoorOpen,
  Pause,
  Play,
  SlidersHorizontal,
} from "lucide-react";
import {
  BUDGETS,
  INTENTIONS,
  planSession,
  type Intention,
  type SessionChoice,
  type SessionReceipt,
} from "@/lib/intentions";
import { TOPICS, topicName } from "@/lib/seed";
import { useStore } from "@/lib/store";
import {
  flushSessionClock, registerSessionFlush, localSessionClock,
  emptyClockSubscribe, emptyClockSnapshot,
  SESSION_ACTIVITY_EVENT,
} from "@/lib/session-clock";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function useSessionClock() {
  const session = useStore((s) => s.session);
  const account = useStore((s) => s.user?.id ?? s.user?.handle ?? "reader");
  const sessionId = session?.id;
  const initialSeconds = session?.activeSeconds ?? 0;
  const browserClock = useMemo(
    () => sessionId ? localSessionClock(account, sessionId, initialSeconds) : null,
    [account, sessionId, initialSeconds],
  );
  const elapsed = useSyncExternalStore(
    browserClock?.subscribe ?? emptyClockSubscribe,
    browserClock?.getSnapshot ?? emptyClockSnapshot,
    browserClock?.getServerSnapshot ?? emptyClockSnapshot,
  );
  return { session, browserClock, elapsed };
}

export function SessionPlanner() {
  const session = useStore((s) => s.session);
  return (
    <Planner
      key={
        session
          ? `${session.id}:${session.intention}:${session.budgetMinutes}:${session.focusTopic}`
          : "new"
      }
      initial={
        session ?? { intention: "relax", budgetMinutes: 7, focusTopic: null }
      }
    />
  );
}
function Planner({ initial }: { initial: SessionChoice }) {
  const session = useStore((s) => s.session),
    feed = useStore((s) => s.feed),
    posts = useStore((s) => s.posts),
    following = useStore((s) => s.following),
    user = useStore((s) => s.user);
  const [choice, setChoice] = useState<SessionChoice>({
    intention: initial.intention,
    budgetMinutes: initial.budgetMinutes,
    focusTopic: initial.focusTopic,
  });
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const pool = session?.poolIds.length ? session.poolIds : [
    ...(feed?.items.map((i) => i.postId) ?? []),
    ...(feed?.sparks ?? []),
  ];
  const items = pool.map(
    (postId) =>
      feed?.items.find((i) => i.postId === postId) ?? {
        postId,
        slot: "discovery" as const,
      },
  );
  const plan = planSession(posts, items, choice, following);
  const changed =
    !session ||
    session.intention !== choice.intention ||
    session.budgetMinutes !== choice.budgetMinutes ||
    session.focusTopic !== choice.focusTopic;
  async function apply() {
    setBusy(true);
    await flushSessionClock();
    await useStore.getState().setSessionPlan(choice);
    setBusy(false);
    if (!useStore.getState().syncError) setExpanded(false);
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-value/10 bg-value-soft/45">
      <div className="flex min-h-10 items-center justify-between gap-2 px-3 py-1.5 sm:min-h-14 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-card/80 text-value sm:flex">
            <Coffee className="h-4 w-4" />
          </span>
          <p className="text-[12px] font-medium text-ink">
            {session
              ? INTENTIONS[session.intention].short
              : "What brings you here?"}
            <span className="ml-2 font-normal text-body">
              {session
                ? `${session.budgetMinutes} min · ${session.plan.length} posts`
                : "You set the pace."}
            </span>
          </p>
        </div>
        {
          <button
            onClick={() => setExpanded(!expanded)}
            className="inline-flex shrink-0 items-center rounded-full bg-card/80 px-2.5 py-1.5 text-value hover:bg-card sm:py-2"
            aria-expanded={expanded}
            aria-label="Adjust your session"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="ml-2 text-[11px]">
              {session ? "Adjust" : "Choose"}
            </span>
          </button>
        }
      </div>
      {expanded && (
        <div className="border-t border-line p-5 sm:p-6">
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(INTENTIONS) as Intention[]).map((id, i) => {
              const Icon = [Compass, Coffee, Check][i];
              return (
                <button
                  key={id}
                  aria-pressed={choice.intention === id}
                  onClick={() => setChoice({ ...choice, intention: id })}
                  className={cn(
                    "rounded-2xl border p-4 text-left transition-colors",
                    choice.intention === id
                      ? "border-value bg-value-soft"
                      : "border-line hover:bg-paper-2",
                  )}
                >
                  <Icon className="mb-3 h-5 w-5 text-value" />
                  <p className="text-[13px] font-semibold text-ink">
                    {INTENTIONS[id].short}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {INTENTIONS[id].description}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <fieldset>
              <legend className="mb-2 text-[12px] font-medium text-ink">
                How much time feels right?
              </legend>
              <div className="flex gap-1.5">
                {BUDGETS.map((m) => (
                  <button
                    key={m}
                    aria-pressed={choice.budgetMinutes === m}
                    onClick={() => setChoice({ ...choice, budgetMinutes: m })}
                    className={cn(
                      "rounded-full px-3 py-2 text-[12px]",
                      choice.budgetMinutes === m
                        ? "bg-ink text-paper"
                        : "bg-paper-2 text-body",
                    )}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="text-[12px] font-medium text-ink">
              Focus
              <select
                value={choice.focusTopic ?? ""}
                onChange={(e) =>
                  setChoice({
                    ...choice,
                    focusTopic:
                      (e.target.value as SessionChoice["focusTopic"]) || null,
                  })
                }
                className="mt-2 block rounded-xl border border-line-2 bg-card px-3 py-2 text-[12px]"
              >
                <option value="">All my chosen topics</option>
                {TOPICS.filter((t) => user?.topics.includes(t.id)).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div aria-live="polite" className="mt-5 rounded-2xl bg-paper-2 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-ink">
                Your algorithm, in the open
              </p>
              <span className="font-mono text-[10px] text-muted">
                {plan.length} posts · ~
                {Math.round(
                  (plan.reduce((s, p) => s + p.estimatedSeconds, 0) / 60) * 10,
                ) / 10}{" "}
                min
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              65% format fit for your intention · 25% reader value · 10% people
              you follow. No watch-time or popularity signals. Format fit is a
              simple prototype rule.
            </p>
            <ol className="mt-3 space-y-2">
              {plan.slice(0, 4).map((item) => (
                <motion.li
                  layout
                  key={item.postId}
                  className="rounded-xl border border-line bg-card p-3"
                >
                  <p className="text-[12px] font-medium text-ink">
                    {posts.find((p) => p.id === item.postId)?.title}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    {item.reasons[1]} {item.reasons.at(-1)}
                  </p>
                </motion.li>
              ))}
            </ol>
            {!plan.length && (
              <p className="mt-3 text-[12px] text-muted">
                {pool.length
                  ? "Nothing in today's pool fits that combination. Try more time or all your chosen topics. Your current selection will stay as it is."
                  : "There are no unread posts in your topics today. You can revisit Saved or Explore; changing the time or intention won't add new posts."}
              </p>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xs text-[10px] leading-relaxed text-muted">
              Changing these controls reorders the same daily pool. It never
              loads an endless new feed.
            </p>
            <Button disabled={busy || !changed || !plan.length} onClick={() => void apply()}>
              {busy
                ? "Saving…"
                : session
                  ? "Apply these choices"
                  : "Start my session"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function FinishSessionButton({ className }: { className?: string }) {
  const router = useRouter();
  const session = useStore((s) => s.session);
  const dialog = useRef<HTMLDialogElement>(null);
  const [reflection, setReflection] = useState(""),
    [busy, setBusy] = useState(false);
  if (!session)
    return (
      <Link href="/feed" className={className}>
        Choose your session
      </Link>
    );
  if (session.status === "ended")
    return (
      <Link href="/session" className={className}>
        Your receipt
      </Link>
    );
  async function finish() {
    setBusy(true);
    const account = useStore.getState().user;
    const localClock = localSessionClock(account?.id ?? account?.handle ?? "reader", session!.id, session!.activeSeconds);
    localClock.pause();
    await flushSessionClock();
    await useStore.getState().sessionAction("finish", reflection);
    setBusy(false);
    if (!useStore.getState().syncError) {
      dialog.current?.close();
      router.push("/session");
    } else localClock.resume();
  }
  return (
    <>
      <button onClick={() => dialog.current?.showModal()} className={className}>
        <DoorOpen className="h-4 w-4" />
        Done for now
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(92vw,460px)] rounded-[28px] border border-line bg-card p-7 text-ink shadow-2xl backdrop:bg-ink/40"
        onCancel={() => {
          if (busy) return;
        }}
      >
        <h2 className="font-display text-2xl font-semibold">
          Leave with what you came for.
        </h2>
        <p className="mt-3 text-[13px] leading-relaxed text-body">
          One post, several, or none. You can stop here and keep everything
          unfinished for later.
        </p>
        <label className="mt-5 block text-[12px] text-muted">
          Anything you want to take away? Optional and private.
          <textarea
            maxLength={600}
            rows={3}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="An idea, a laugh, a connection…"
            className="mt-2 w-full rounded-xl border border-line-2 bg-card p-3 text-ink"
          />
        </label>
        <div className="mt-5 flex justify-end gap-3">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Keep reading
          </Button>
          <Button disabled={busy} onClick={() => void finish()}>
            {busy ? "Finishing…" : "Finish session"}
          </Button>
        </div>
      </dialog>
    </>
  );
}

export function SessionBar() {
  const { session, browserClock, elapsed } = useSessionClock();
  const sessionId = session?.id,
    sessionStatus = session?.status;
  const [controlling, setControlling] = useState(false);
  useEffect(() => {
    if (!sessionId || sessionStatus !== "active" || !browserClock) return;
    browserClock.resume();
    let pending = 0,
      lastActivity = performance.now(),
      lastSample = performance.now(),
      fraction = 0;
    let inFlight: Promise<void> | null = null;
    const awake = () =>
      !browserClock.isPaused &&
      document.visibilityState === "visible" &&
      document.hasFocus() &&
      performance.now() - lastActivity < 120000;
    const activity = () => {
      lastActivity = performance.now();
    };
    async function flush() {
      if (inFlight) await inFlight;
      if (!pending) return;
      const seconds = pending;
      pending = 0;
      inFlight = useStore.getState().sessionHeartbeat(sessionId!, seconds);
      await inFlight;
      inFlight = null;
    }
    const unregister = registerSessionFlush(flush);
    const timer = setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, (now - lastSample) / 1000);
      lastSample = now;
      if (awake()) {
        fraction += delta;
        const seconds = Math.floor(fraction);
        if (seconds > 0) {
          fraction -= seconds;
          pending = Math.min(30, pending + seconds);
          browserClock.advance(seconds);
        }
      }
      if (pending >= 15 && !inFlight) void flush();
    }, 250);
    const visibility = () => {
      lastSample = performance.now();
      void flush();
    };
    const focus = () => {
      lastSample = performance.now();
      lastActivity = performance.now();
    };
    const unload = () => {
      if (!pending) return;
      const seconds = pending;
      pending = 0;
      void fetch("/api/v1/session/heartbeat", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "X-Compound-Request": "1",
        },
        body: JSON.stringify({
          sessionId,
          eventId: crypto.randomUUID(),
          seconds,
        }),
      }).catch(() => {});
    };
    const activityEvents = ["pointerdown", "keydown", "scroll", "touchstart", SESSION_ACTIVITY_EVENT];
    for (const event of activityEvents)
      window.addEventListener(event, activity, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", focus);
    window.addEventListener("blur", visibility);
    window.addEventListener("pagehide", unload);
    return () => {
      clearInterval(timer);
      unregister();
      unload();
      for (const event of activityEvents)
        window.removeEventListener(event, activity);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", focus);
      window.removeEventListener("blur", visibility);
      window.removeEventListener("pagehide", unload);
    };
  }, [sessionId, sessionStatus, browserClock]);
  if (!session)
    return (
      <div className="border-b border-line bg-value-soft/40 px-5 py-3 text-[12px] text-body">
        <Link href="/feed" className="font-medium text-value">
          Choose your intention and time
        </Link>{" "}
        before starting a session.
      </div>
    );
  const over = elapsed >= session.budgetMinutes * 60;
  return (
    <div
      className={cn(
        "sticky top-14 z-30 flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 backdrop-blur-md lg:top-0 md:px-8",
        over ? "bg-ochre-soft/95" : "bg-paper/95",
      )}
    >
      <div
        title="Visible, focused app time. Idle time stops counting after two minutes without interaction."
        className="flex items-center gap-2 text-[11px] text-body"
      >
        <Clock3 className="h-3.5 w-3.5 text-value" />
        <span data-session-clock>
          {session.status === "ended"
            ? "Session finished"
            : `${INTENTIONS[session.intention].short} · ${clock(elapsed)} / ${session.budgetMinutes}:00`}
        </span>
        {session.status === "paused" && (
          <span className="text-muted">Paused</span>
        )}
        {over && session.status !== "ended" && (
          <span className="text-ochre" role="status">
            Your chosen time is up. It’s a good place to stop.
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        {session.status !== "ended" && (
          <button
            disabled={controlling}
            onClick={async () => {
              setControlling(true);
              if (browserClock && session.status === "active") browserClock.pause();
              await flushSessionClock();
              await useStore
                .getState()
                .sessionAction(
                  session.status === "active" ? "pause" : "resume",
                );
              if (browserClock && useStore.getState().session?.status === "active") browserClock.resume();
              setControlling(false);
            }}
            className="flex items-center gap-1 text-[11px] text-muted"
          >
            {session.status === "active" ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3" />
            )}
            {session.status === "active" ? "Pause" : "Resume"}
          </button>
        )}
        <FinishSessionButton className="inline-flex items-center gap-2 rounded-full bg-ink px-3 py-2 text-[11px] font-medium text-paper" />
      </div>
    </div>
  );
}

export function ReceiptCard({ receipt }: { receipt: SessionReceipt }) {
  return (
    <section className="overflow-hidden rounded-[28px] border border-line bg-card">
      <div className="bg-ink p-7 text-paper sm:p-10">
        <p className="font-mono text-[10px] tracking-[.18em] text-paper/55 uppercase">
          A completed session, on your terms
        </p>
        <h1 className="mt-4 font-display text-[38px] leading-tight font-semibold tracking-tight">
          You can leave here.
        </h1>
        <p className="mt-3 text-[13px] text-paper/70">
          {INTENTIONS[receipt.intention].label} · {receipt.day}
        </p>
        <div className="mt-7 grid grid-cols-3 gap-3 border-t border-paper/15 pt-6">
          {[
            [clock(receipt.activeSeconds), "active time"],
            [receipt.explored.length, "posts explored"],
            [receipt.saved.length, "saved this session"],
          ].map(([v, l]) => (
            <div key={l}>
              <p className="font-display text-[19px] font-semibold">{v}</p>
              <p className="mt-1 text-[10px] text-paper/50">{l}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="p-7 sm:p-10">
        {receipt.reflection && (
          <>
            <p className="text-[11px] font-medium text-value">
              Your private takeaway
            </p>
            <p className="mt-3 whitespace-pre-wrap font-serif text-[24px] leading-relaxed text-ink">
              “{receipt.reflection}”
            </p>
          </>
        )}
        {receipt.explored.length > 0 && (
          <details className="mt-5">
            <summary className="cursor-pointer text-[12px] text-body">
              What you explored
            </summary>
            <ul className="mt-3 space-y-2">
              {receipt.explored.map((p) => (
                <li key={p.id} className="text-[12px] text-muted">
                  {p.title} · {topicName(p.topic)}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="mt-6 text-[13px] leading-relaxed text-body">
          Your unfinished selection is preserved. There is no streak to protect,
          completion bonus to chase, or next post starting automatically.
        </p>
        <p className="mt-5 flex items-center gap-2 text-[13px] font-medium text-value">
          <Check className="h-4 w-4" />
          Session finished. Close this tab whenever you’re ready.
        </p>
      </div>
    </section>
  );
}
