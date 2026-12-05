"use client";

import { create } from "zustand";
import { api, RequestError } from "./api";
import type { SessionChoice, ValueReason } from "./intentions";
import { DEFAULT_CONFIG, type Decision } from "./scoring";
import type {
  AppData,
  Author,
  CurrentUser,
  DayStat,
  Draft,
  LedgerEntry,
  RatingValue,
  TopicId,
} from "./types";

export type { Draft } from "./types";
type ProfileInput = {
  name: string;
  handle: string;
  topics: TopicId[];
  bio?: string;
};

interface Actions {
  setSessionPlan: (choice: SessionChoice) => Promise<void>;
  sessionAction: (
    action: "pause" | "resume" | "finish" | "reset",
    reflection?: string,
  ) => Promise<void>;
  sessionHeartbeat: (
    sessionId: string,
    seconds: number,
    eventId?: string,
  ) => Promise<void>;
  reflectLater: (id: string, value: -1 | 0 | 1, note?: string) => Promise<void>;
  ready: boolean;
  pending: number;
  syncError: string | null;
  refresh: () => Promise<void>;
  clearError: () => void;
  completeOnboarding: (u: ProfileInput) => Promise<boolean>;
  updateProfile: (
    u: Partial<Pick<CurrentUser, "name" | "bio" | "topics">>,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  resetDemo: () => Promise<void>;
  ensureFeed: () => Promise<void>;
  startNewDay: () => Promise<void>;
  completeFeed: () => Promise<void>;
  openPost: (id: string) => Promise<void>;
  addReadSeconds: (id: string, seconds: number) => Promise<void>;
  skipPost: (id: string) => Promise<void>;
  ratePost: (
    id: string,
    value: RatingValue,
    feedback?: { reason?: ValueReason | null; note?: string },
  ) => Promise<Decision | null>;
  simulateRating: (id: string, value: RatingValue) => Promise<Decision | null>;
  createPost: (d: Draft) => Promise<string | null>;
  finishScreening: (id: string) => Promise<void>;
  toggleSave: (id: string) => Promise<void>;
  addReply: (postId: string, body: string) => Promise<void>;
  toggleHelpful: (postId: string, replyId: string) => Promise<void>;
  toggleFollow: (handle: string) => Promise<void>;
  markWatched: (id: string) => Promise<void>;
  markActivitySeen: () => Promise<void>;
  vote: (postId: string, option: number) => Promise<void>;
  toggleCircle: (id: string) => Promise<void>;
  reportPost: (id: string) => Promise<void>;
  adminDecide: (
    id: string,
    action: "approve" | "remove" | "restore",
  ) => Promise<void>;
  setConfig: (c: Partial<AppData["config"]>) => Promise<void>;
}

export type StoreState = AppData & Actions;
const emptyData = (): AppData => ({
  session: null,
  receipts: [],
  myFeedback: {},
  laterQueue: [],
  user: null,
  authenticated: false,
  demoTools: false,
  authors: [],
  posts: [],
  myRatings: {},
  reads: {},
  saved: [],
  reported: [],
  seen: [],
  helpful: [],
  following: [],
  watched: [],
  activitySeenAt: 0,
  votes: {},
  circles: [],
  circleStats: {},
  feed: null,
  history: [],
  ledger: [],
  config: DEFAULT_CONFIG,
});
let queue: Promise<unknown> = Promise.resolve();

export const useStore = create<StoreState>()((set, get) => {
  async function run<T>(
    path: string,
    method = "POST",
    input: unknown = {},
    headers?: Record<string, string>,
  ): Promise<T | null> {
    set((s) => ({ pending: s.pending + 1 }));
    const task = queue.then(async () => {
      try {
        const response = await api<{ state?: AppData | null; patch?: Partial<AppData>; result: T }>(
          path,
          method,
          method === "GET" ? undefined : input,
          headers,
        );
        set({ syncError: null });
        if (response.state)
          set({ ...response.state, syncError: null, ready: true });
        else if (response.state === null) set({ ...emptyData(), ready: true });
        else if (response.patch)
          set({ ...response.patch, syncError: null, ready: true });
        return response.result ?? null;
      } catch (error) {
        if (error instanceof RequestError && error.status === 401)
          set(emptyData());
        set({
          syncError:
            error instanceof Error
              ? error.message
              : "Could not reach the server.",
          ready: true,
        });
        return null;
      } finally {
        set((s) => ({ pending: Math.max(0, s.pending - 1) }));
      }
    });
    queue = task;
    return task;
  }
  const mutation = async (
    path: string,
    method = "POST",
    input: unknown = {},
  ) => {
    await run(path, method, input);
  };
  return {
    ...emptyData(),
    ready: false,
    pending: 0,
    syncError: null,
    clearError: () => set({ syncError: null }),
    refresh: async () => {
      await run("state", "GET");
    },
    completeOnboarding: async (u) => {
      await run("profile", "POST", { ...u, adult: true });
      return !!get().user;
    },
    updateProfile: (u) => mutation("profile", "PATCH", u),
    signOut: async () => {
      await mutation("auth/logout");
      if (!get().syncError) set(emptyData());
    },
    resetDemo: () => mutation("demo/reset"),
    ensureFeed: async () => {
      if (!get().feed) await get().refresh();
    },
    startNewDay: () => mutation("feed/next-day"),
    setSessionPlan: (choice) => mutation("session/plan", "PUT", choice),
    sessionAction: (action, reflection = "") =>
      mutation(
        `session/${action}`,
        "POST",
        action === "finish" ? { reflection } : {},
      ),
    sessionHeartbeat: (sessionId, seconds, eventId = crypto.randomUUID()) =>
      mutation("session/heartbeat", "POST", { sessionId, seconds, eventId }),
    reflectLater: (id, value, note = "") =>
      mutation(`posts/${id}/later-reflection`, "PUT", { value, note }),
    completeFeed: () => mutation("feed/complete"),
    openPost: (id) => mutation(`posts/${id}/read`),
    addReadSeconds: (id, seconds) =>
      mutation(`posts/${id}/read`, "POST", { seconds }),
    skipPost: (id) => mutation(`posts/${id}/read`, "POST", { skipped: true }),
    ratePost: async (id, value, feedback = {}) => {
      const state = get();
      const assigned =
        state.feed?.items.some((item) => item.postId === id) ||
        state.feed?.sparks.includes(id);
      if (assigned && !state.reads[id]?.opened)
        await mutation(`posts/${id}/read`);
      const result = await run<{
        decision: Decision | null;
        eligible: boolean;
      }>(`posts/${id}/rating`, "PUT", { value, ...feedback });
      return result?.decision ?? null;
    },
    simulateRating: async (id, value) => {
      const result = await run<{ decision: Decision | null }>(
        `posts/${id}/simulate`,
        "POST",
        { value },
      );
      return result?.decision ?? null;
    },
    createPost: async (d) => {
      const result = await run<{ id: string }>("posts", "POST", d, {
        "Idempotency-Key": crypto.randomUUID(),
      });
      return result?.id ?? null;
    },
    finishScreening: async (id) => {
      if (get().posts.find((p) => p.id === id)?.status === "screening")
        await mutation(`posts/${id}/screen`);
    },
    toggleSave: (id) =>
      mutation(`posts/${id}/save`, "PUT", {
        enabled: !get().saved.includes(id),
      }),
    addReply: (id, body) => mutation(`posts/${id}/replies`, "POST", { body }),
    toggleHelpful: (id, replyId) =>
      mutation(`posts/${id}/replies/${replyId}/helpful`, "PUT", {
        enabled: !get().helpful.includes(replyId),
      }),
    toggleFollow: (handle) =>
      mutation(`users/${handle}/follow`, "PUT", {
        enabled: !get().following.includes(handle),
      }),
    markWatched: (id) =>
      mutation(`posts/${id}/read`, "POST", { watched: true }),
    markActivitySeen: () => mutation("activity/seen", "PUT"),
    vote: (id, option) => mutation(`posts/${id}/vote`, "PUT", { option }),
    toggleCircle: (id) =>
      mutation(`circles/${id}/membership`, "PUT", {
        enabled: !get().circles.includes(id),
      }),
    reportPost: (id) =>
      mutation(`posts/${id}/report`, "POST", { reason: "other" }),
    adminDecide: (id, action) =>
      mutation(`admin/posts/${id}`, "PATCH", { action }),
    setConfig: (c) => mutation("admin/config", "PATCH", c),
  };
});

export function useHydrated() {
  return useStore((s) => s.ready);
}

export function authorFor(handle: string, user: CurrentUser | null): Author {
  if (user && handle === user.handle)
    return { handle, name: user.name, bio: user.bio, tone: "value" };
  return (
    useStore.getState().authors.find((a) => a.handle === handle) ?? {
      handle,
      name: handle,
      bio: "",
      tone: "ink",
    }
  );
}

export function quotaFor(s: Pick<AppData, "posts" | "user" | "config">) {
  const day =
    useStore.getState().feed?.date ??
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date(),
    );
  const mine = s.posts.filter((p) => p.authorHandle === s.user?.handle);
  const used = mine.filter(
    (p) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
        new Date(p.createdAt),
      ) === day,
  ).length;
  const recentJunk = mine.some(
    (p) =>
      p.verdict === "junk" &&
      p.events.some((e) => e.to === "junk" && Date.now() - e.at < 7 * 864e5),
  );
  const valuable = mine.filter((p) => p.stage >= 1).length;
  const limit = Math.max(
    1,
    Math.min(10, s.config.dailyQuota + Math.floor(valuable / 3)) -
      (recentJunk ? 2 : 0),
  );
  return {
    used,
    limit,
    left: Math.max(0, limit - used),
    penalised: recentJunk,
  };
}

export function balances(ledger: LedgerEntry[]) {
  const merit = ledger
    .filter((e) => e.currency === "merit")
    .reduce((a, e) => a + e.amount, 0);
  const cred: Partial<Record<TopicId, number>> = {};
  for (const e of ledger)
    if (e.currency === "cred" && e.topic)
      cred[e.topic] = (cred[e.topic] ?? 0) + e.amount;
  return { merit, cred };
}

export function todayStat(s: AppData): DayStat | null {
  if (!s.feed) return null;
  return (
    s.history.find((day) => day.date === s.feed!.date) ?? {
      date: s.feed.date,
      minutes: 0,
      worthRate: 0,
      caughtUp: !!s.feed.completedAt,
      byTopic: {},
    }
  );
}

export interface ActivityItem {
  id: string;
  at: number;
  kind: "reply" | "reward" | "verdict" | "penalty";
  actor?: string;
  title: string;
  body?: string;
  href: string;
}

export function activityFor(
  s: Pick<AppData, "posts" | "user" | "ledger">,
): ActivityItem[] {
  const handle = s.user?.handle;
  if (!handle) return [];
  const items: ActivityItem[] = [];
  for (const p of s.posts.filter((p) => p.authorHandle === handle)) {
    for (const r of p.replies)
      if (r.authorHandle !== handle)
        items.push({
          id: `reply-${r.id}`,
          at: r.at,
          kind: "reply",
          actor: r.authorHandle,
          title: `replied to “${p.title}”`,
          body: r.body,
          href: `/p/${p.id}#replies`,
        });
    for (const e of p.events)
      if (
        ["confident_value", "below_bar", "clear_negative", "admin"].includes(
          e.rule,
        )
      )
        items.push({
          id: `ev-${p.id}-${e.at}`,
          at: e.at,
          kind: e.to === "junk" ? "penalty" : "verdict",
          title:
            e.to === "junk"
              ? `“${p.title}” was marked as junk`
              : e.to === "stopped"
                ? `“${p.title}” stopped climbing`
                : `“${p.title}” was updated`,
          body: e.message,
          href: `/studio/${p.id}`,
        });
  }
  for (const e of s.ledger)
    if (!e.postId)
      items.push({
        id: `led-${e.id}`,
        at: e.at,
        kind: e.amount < 0 ? "penalty" : "reward",
        title: e.reason,
        body: `${e.amount > 0 ? "+" : ""}${e.amount} ${e.currency}`,
        href: "/rewards",
      });
  return items.sort((a, b) => b.at - a.at);
}
