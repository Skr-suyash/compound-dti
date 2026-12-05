// The intentional daily session: planner, live timer bar, finish dialog, receipt
// (port of src/components/intentional-session.tsx).
import { router } from "expo-router";
import { ArrowRight, Check, Clock3, Coffee, Compass, DoorOpen, Pause, Play, SlidersHorizontal } from "lucide-react-native";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { BUDGETS, INTENTIONS, planSession, type Intention, type SessionChoice, type SessionReceipt } from "@/lib/intentions";
import { TOPICS, topicName } from "@/lib/seed";
import { emptyClockSnapshot, emptyClockSubscribe, flushSessionClock, localSessionClock, registerSessionFlush } from "@/lib/session-clock";
import { useStore } from "@/lib/store";
import { fonts, useTheme } from "../theme";
import { Button, Input, T } from "./core";
import { Sheet } from "./social";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

let lastActivity = Date.now();
/** Called from the root view on every touch; idle time stops counting after two minutes. */
export function markActivity() {
  lastActivity = Date.now();
}

export function SessionPlanner() {
  const session = useStore((s) => s.session);
  return (
    <Planner
      key={session ? `${session.id}:${session.intention}:${session.budgetMinutes}:${session.focusTopic}` : "new"}
      initial={session ?? { intention: "relax", budgetMinutes: 7, focusTopic: null }}
    />
  );
}

function Planner({ initial }: { initial: SessionChoice }) {
  const { c } = useTheme();
  const session = useStore((s) => s.session);
  const feed = useStore((s) => s.feed);
  const posts = useStore((s) => s.posts);
  const following = useStore((s) => s.following);
  const user = useStore((s) => s.user);
  const [choice, setChoice] = useState<SessionChoice>({ intention: initial.intention, budgetMinutes: initial.budgetMinutes, focusTopic: initial.focusTopic });
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(!session);
  const pool = session?.poolIds.length ? session.poolIds : [...(feed?.items.map((i) => i.postId) ?? []), ...(feed?.sparks ?? [])];
  const items = pool.map((postId) => feed?.items.find((i) => i.postId === postId) ?? { postId, slot: "discovery" as const });
  const plan = planSession(posts, items, choice, following);
  const changed = !session || session.intention !== choice.intention || session.budgetMinutes !== choice.budgetMinutes || session.focusTopic !== choice.focusTopic;
  async function apply() {
    setBusy(true);
    await flushSessionClock();
    await useStore.getState().setSessionPlan(choice);
    setBusy(false);
    if (!useStore.getState().syncError) setExpanded(false);
  }
  const icons = [Compass, Coffee, Check];
  return (
    <View style={{ overflow: "hidden", borderRadius: 18, borderWidth: 1, borderColor: c.value + "1a", backgroundColor: c.valueSoft + "73" }}>
      <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.card + "cc", alignItems: "center", justifyContent: "center" }}>
          <Coffee size={16} color={c.value} />
        </View>
        <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 13, color: c.ink }}>
          {session ? INTENTIONS[session.intention].short : "What brings you here?"}
          <Text style={{ fontFamily: fonts.sans, color: c.body }}>{"  "}{session ? `${session.budgetMinutes} min · ${session.plan.length} posts` : "You set the pace."}</Text>
        </Text>
        <Pressable onPress={() => setExpanded(!expanded)} accessibilityLabel="Adjust your session" style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.card + "cc", borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 }}>
          <SlidersHorizontal size={15} color={c.value} />
          <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: c.value }}>{session ? "Adjust" : "Choose"}</Text>
        </Pressable>
      </View>
      {expanded ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.line, padding: 16, gap: 16 }}>
          <View style={{ gap: 8 }}>
            {(Object.keys(INTENTIONS) as Intention[]).map((id, i) => {
              const Icon = icons[i]!;
              const on = choice.intention === id;
              return (
                <Pressable key={id} onPress={() => setChoice({ ...choice, intention: id })} style={{ flexDirection: "row", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: on ? c.value : c.line, backgroundColor: on ? c.valueSoft : c.card, padding: 14 }}>
                  <Icon size={20} color={c.value} />
                  <View style={{ flex: 1 }}>
                    <T v="label">{INTENTIONS[id].short}</T>
                    <T v="tiny" style={{ marginTop: 2 }}>{INTENTIONS[id].description}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View>
            <T v="label" weight="medium" style={{ fontSize: 12.5, marginBottom: 8 }}>How much time feels right?</T>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {BUDGETS.map((m) => {
                const on = choice.budgetMinutes === m;
                return (
                  <Pressable key={m} onPress={() => setChoice({ ...choice, budgetMinutes: m })} style={{ flex: 1, alignItems: "center", borderRadius: 999, paddingVertical: 9, backgroundColor: on ? c.ink : c.paper2 }}>
                    <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: on ? c.paper : c.body }}>{m}m</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View>
            <T v="label" weight="medium" style={{ fontSize: 12.5, marginBottom: 8 }}>Focus</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {[{ id: null, name: "All my chosen topics" }, ...TOPICS.filter((t) => user?.topics.includes(t.id))].map((t) => {
                const on = choice.focusTopic === t.id;
                return (
                  <Pressable key={t.id ?? "all"} onPress={() => setChoice({ ...choice, focusTopic: t.id as SessionChoice["focusTopic"] })} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? c.value : c.line2, backgroundColor: on ? c.valueSoft : c.card, paddingHorizontal: 12, paddingVertical: 7 }}>
                    <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: on ? c.value : c.ink }}>{t.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={{ borderRadius: 16, backgroundColor: c.paper2, padding: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <T v="label" style={{ flex: 1, fontSize: 12.5 }}>Your algorithm, in the open</T>
              <T v="mono" style={{ fontSize: 10 }}>
                {plan.length} posts · ~{Math.round((plan.reduce((s, p) => s + p.estimatedSeconds, 0) / 60) * 10) / 10} min
              </T>
            </View>
            <T v="tiny" style={{ marginTop: 6 }}>65% format fit for your intention · 25% reader value · 10% people you follow. No watch-time or popularity signals. Format fit is a simple prototype rule.</T>
            <View style={{ gap: 8, marginTop: 10 }}>
              {plan.slice(0, 4).map((item) => (
                <View key={item.postId} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 11 }}>
                  <T v="small" weight="medium" color={c.ink}>{posts.find((p) => p.id === item.postId)?.title}</T>
                  <T v="tiny" style={{ marginTop: 3, fontSize: 10.5 }}>{item.reasons[1]} {item.reasons.at(-1)}</T>
                </View>
              ))}
            </View>
            {!plan.length ? (
              <T v="small" color={c.muted} style={{ marginTop: 10 }}>
                {pool.length
                  ? "Nothing in today's pool fits that combination. Try more time or all your chosen topics. Your current selection will stay as it is."
                  : "There are no unread posts in your topics today. You can revisit Saved or Explore; changing the time or intention won't add new posts."}
              </T>
            ) : null}
          </View>
          <T v="tiny">Changing these controls reorders the same daily pool. It never loads an endless new feed.</T>
          <Button
            full
            title={busy ? "Saving…" : session ? "Apply these choices" : "Start my session"}
            iconRight={<ArrowRight size={16} color={c.paper} />}
            disabled={busy || !changed || !plan.length}
            onPress={() => void apply()}
          />
        </View>
      ) : null}
    </View>
  );
}

export function FinishSessionButton({ compact }: { compact?: boolean }) {
  const { c } = useTheme();
  const session = useStore((s) => s.session);
  const [open, setOpen] = useState(false);
  const [reflection, setReflection] = useState("");
  const [busy, setBusy] = useState(false);
  const pill = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, borderRadius: 999, backgroundColor: c.ink, paddingHorizontal: compact ? 11 : 14, paddingVertical: compact ? 7 : 10 };
  const label = { fontFamily: fonts.sansMedium, fontSize: compact ? 11.5 : 13, color: c.paper };
  if (!session)
    return (
      <Pressable onPress={() => router.push("/feed" as never)} style={pill}>
        <Text style={label}>Choose your session</Text>
      </Pressable>
    );
  if (session.status === "ended")
    return (
      <Pressable onPress={() => router.push("/session" as never)} style={pill}>
        <Text style={label}>Your receipt</Text>
      </Pressable>
    );
  async function finish() {
    setBusy(true);
    const account = useStore.getState().user;
    const local = localSessionClock(account?.id ?? account?.handle ?? "reader", session!.id, session!.activeSeconds);
    local.pause();
    await flushSessionClock();
    await useStore.getState().sessionAction("finish", reflection);
    setBusy(false);
    if (!useStore.getState().syncError) {
      setOpen(false);
      router.push("/session" as never);
    } else local.resume();
  }
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={pill}>
        <DoorOpen size={compact ? 13 : 15} color={c.paper} />
        <Text style={label}>Done for now</Text>
      </Pressable>
      <Sheet open={open} onClose={() => !busy && setOpen(false)}>
        <T v="title">Leave with what you came for.</T>
        <T v="small" style={{ marginTop: 10 }}>One post, several, or none. You can stop here and keep everything unfinished for later.</T>
        <Input
          label="Anything you want to take away? Optional and private."
          multiline
          maxLength={600}
          value={reflection}
          onChangeText={setReflection}
          placeholder="An idea, a laugh, a connection…"
          style={{ minHeight: 84 }}
        />
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
          <Button variant="ghost" title="Keep reading" disabled={busy} onPress={() => setOpen(false)} />
          <Button title={busy ? "Finishing…" : "Finish session"} disabled={busy} onPress={() => void finish()} />
        </View>
      </Sheet>
    </>
  );
}

/** The session's locally counted seconds (display only). */
export function useSessionClock() {
  const session = useStore((s) => s.session);
  const account = useStore((s) => s.user?.id ?? s.user?.handle ?? "reader");
  const sessionId = session?.id;
  const initial = session?.activeSeconds ?? 0;
  const local = useMemo(() => (sessionId ? localSessionClock(account, sessionId, initial) : null), [account, sessionId, initial]);
  const elapsed = useSyncExternalStore(local?.subscribe ?? emptyClockSubscribe, local?.getSnapshot ?? emptyClockSnapshot, local?.getServerSnapshot ?? emptyClockSnapshot);
  return { session, elapsed, local };
}

/** Counts visible, foreground, non-idle time and sends heartbeats. Mount once (signed-in layout). */
export function useSessionTimer() {
  const { session, elapsed, local } = useSessionClock();
  const sessionId = session?.id;
  const status = session?.status;
  useEffect(() => {
    if (!sessionId || status !== "active" || !local) return;
    local.resume();
    let pending = 0;
    let lastSample = Date.now();
    let fraction = 0;
    let foreground = AppState.currentState === "active";
    let inFlight: Promise<void> | null = null;
    const awake = () => !local.isPaused && foreground && Date.now() - lastActivity < 120000;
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
      const now = Date.now();
      const delta = Math.max(0, (now - lastSample) / 1000);
      lastSample = now;
      if (awake()) {
        fraction += delta;
        const seconds = Math.floor(fraction);
        if (seconds > 0) {
          fraction -= seconds;
          pending = Math.min(30, pending + seconds);
          local.advance(seconds);
        }
      }
      if (pending >= 15 && !inFlight) void flush();
    }, 250);
    const sub = AppState.addEventListener("change", (state) => {
      foreground = state === "active";
      lastSample = Date.now();
      if (foreground) lastActivity = Date.now();
      else void flush();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      unregister();
      void flush();
    };
  }, [sessionId, status, local]);
  return { session, elapsed, local };
}

export function SessionBar() {
  const { c } = useTheme();
  const { session, elapsed, local } = useSessionClock();
  const [controlling, setControlling] = useState(false);
  if (!session)
    return (
      <Pressable onPress={() => router.push("/feed" as never)} style={{ borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.valueSoft + "66", paddingHorizontal: 18, paddingVertical: 10 }}>
        <T v="small" style={{ fontSize: 12.5 }}>
          <Text style={{ fontFamily: fonts.sansMedium, color: c.value }}>Choose your intention and time</Text> before starting a session.
        </T>
      </Pressable>
    );
  const over = elapsed >= session.budgetMinutes * 60;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: over ? c.ochreSoft : c.paper, paddingHorizontal: 14, paddingVertical: 8, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Clock3 size={14} color={c.value} />
        <Text style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11.5, color: c.body }} numberOfLines={1}>
          {session.status === "ended" ? "Session finished" : `${INTENTIONS[session.intention].short} · ${clock(elapsed)} / ${session.budgetMinutes}:00`}
          {session.status === "paused" ? <Text style={{ color: c.muted }}>  Paused</Text> : null}
        </Text>
        {session.status !== "ended" ? (
          <Pressable
            disabled={controlling}
            hitSlop={8}
            onPress={async () => {
              setControlling(true);
              if (local && session.status === "active") local.pause();
              await flushSessionClock();
              await useStore.getState().sessionAction(session.status === "active" ? "pause" : "resume");
              if (local && useStore.getState().session?.status === "active") local.resume();
              setControlling(false);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4 }}
          >
            {session.status === "active" ? <Pause size={12} color={c.muted} /> : <Play size={12} color={c.muted} />}
            <Text style={{ fontFamily: fonts.sans, fontSize: 11.5, color: c.muted }}>{session.status === "active" ? "Pause" : "Resume"}</Text>
          </Pressable>
        ) : null}
        <FinishSessionButton compact />
      </View>
      {over && session.status !== "ended" ? (
        <T v="tiny" color={c.ochre} accessibilityRole="alert">Your chosen time is up. It’s a good place to stop.</T>
      ) : null}
    </View>
  );
}

export function ReceiptCard({ receipt }: { receipt: SessionReceipt }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const onInk = c.paper;
  return (
    <View style={{ overflow: "hidden", borderRadius: 28, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
      <View style={{ backgroundColor: c.ink, padding: 24 }}>
        <T v="eyebrow" color={onInk + "8c"}>A completed session, on your terms</T>
        <T v="display" color={onInk} style={{ marginTop: 12 }}>You can leave here.</T>
        <T v="small" color={onInk + "b3"} style={{ marginTop: 8 }}>{INTENTIONS[receipt.intention].label} · {receipt.day}</T>
        <View style={{ flexDirection: "row", marginTop: 22, borderTopWidth: 1, borderTopColor: onInk + "26", paddingTop: 18 }}>
          {(
            [
              [clock(receipt.activeSeconds), "active time"],
              [receipt.explored.length, "posts explored"],
              [receipt.saved.length, "saved this session"],
            ] as const
          ).map(([v, l]) => (
            <View key={l} style={{ flex: 1 }}>
              <T v="heading" color={onInk}>{String(v)}</T>
              <T v="tiny" color={onInk + "80"} style={{ marginTop: 2 }}>{l}</T>
            </View>
          ))}
        </View>
      </View>
      <View style={{ padding: 24 }}>
        {receipt.reflection ? (
          <>
            <T v="tiny" color={c.value} weight="medium">Your private takeaway</T>
            <T v="serif" style={{ fontSize: 23, lineHeight: 34, marginTop: 8 }}>“{receipt.reflection}”</T>
          </>
        ) : null}
        {receipt.explored.length > 0 ? (
          <Pressable onPress={() => setOpen(!open)} style={{ marginTop: 16 }}>
            <T v="small">{open ? "▾" : "▸"} What you explored</T>
            {open
              ? receipt.explored.map((p) => (
                  <T key={p.id} v="tiny" style={{ marginTop: 6 }}>
                    {p.title} · {topicName(p.topic)}
                  </T>
                ))
              : null}
          </Pressable>
        ) : null}
        <T v="small" style={{ marginTop: 18 }}>Your unfinished selection is preserved. There is no streak to protect, completion bonus to chase, or next post starting automatically.</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 }}>
          <Check size={16} color={c.value} />
          <T v="small" weight="medium" color={c.value} style={{ flex: 1 }}>Session finished. Close the app whenever you’re ready.</T>
        </View>
      </View>
    </View>
  );
}
