import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  planSession,
  type IntentionalSession,
  type PlanItem,
  type SessionReceipt,
} from "@/lib/intentions";
import type { DayFeed, Post, TopicId } from "@/lib/types";
import type { Account } from "./auth";
import type { Db } from "./db";
import { requireCondition } from "./errors";

export const choiceSchema = z
  .object({
    intention: z.enum(["learn", "relax", "connect"]),
    budgetMinutes: z.union([
      z.literal(3),
      z.literal(5),
      z.literal(7),
      z.literal(10),
      z.literal(15),
    ]),
    focusTopic: z
      .enum([
        "coding",
        "careers",
        "design",
        "science",
        "finance",
        "life",
        "arts",
      ])
      .nullable()
      .default(null),
  })
  .strict();
interface Row {
  id: string;
  day: string;
  intention: IntentionalSession["intention"];
  budget_minutes: number;
  focus_topic: TopicId | null;
  status: IntentionalSession["status"];
  pool_ids: string[];
  plan: PlanItem[];
  active_seconds: number;
  started_at: Date;
  receipt: SessionReceipt | null;
}
const view = (r: Row): IntentionalSession => ({
  id: r.id,
  day: r.day,
  intention: r.intention,
  budgetMinutes: r.budget_minutes,
  focusTopic: r.focus_topic,
  status: r.status,
  poolIds: r.pool_ids,
  plan: r.plan,
  activeSeconds: r.active_seconds,
  startedAt: r.started_at.toISOString(),
  receipt: r.receipt,
});
export async function sessionFor(db: Db, user: Account, day: string) {
  const row = (
    await db.query<Row>(
      "SELECT *,day::text FROM reading_sessions WHERE user_id=$1 AND day=$2",
      [user.id, day],
    )
  ).rows[0];
  return row ? view(row) : null;
}
export async function receiptsFor(
  db: Db,
  user: Account,
): Promise<SessionReceipt[]> {
  return (
    await db.query<{ receipt: SessionReceipt }>(
      "SELECT receipt FROM reading_sessions WHERE user_id=$1 AND receipt IS NOT NULL ORDER BY ended_at DESC LIMIT 14",
      [user.id],
    )
  ).rows.map((r) => r.receipt);
}
export async function setPlan(
  db: Db,
  user: Account,
  day: string,
  feed: DayFeed,
  posts: Post[],
  input: unknown,
) {
  const choice = choiceSchema.parse(input);
  requireCondition(
    !choice.focusTopic || user.topics.includes(choice.focusTopic),
    400,
    "TOPIC_NOT_SELECTED",
    "Choose a topic from your profile interests.",
  );
  const old = await sessionFor(db, user, day);
  requireCondition(
    !old || old.status !== "ended",
    409,
    "SESSION_ENDED",
    "Your session has ended. Resume the same selection before adjusting it.",
  );
  const poolIds = old?.poolIds.length ? old.poolIds : [
    ...feed.items.map((i) => i.postId),
    ...feed.sparks,
  ];
  const items = poolIds.map(
    (postId) =>
      feed.items.find((i) => i.postId === postId) ?? {
        postId,
        slot: "discovery" as const,
      },
  );
  const following = (
    await db.query<{ handle: string }>(
      "SELECT u.handle FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.follower_id=$1",
      [user.id],
    )
  ).rows.map((r) => r.handle);
  const plan = planSession(posts, items, choice, following);
  requireCondition(
    plan.length > 0,
    409,
    "NO_MATCHING_POSTS",
    poolIds.length
      ? "No posts in today's selection fit these choices. Try more time or all your chosen topics."
      : "There are no unread posts in your topics today. You can revisit Saved or Explore.",
  );
  await db.query(
    `INSERT INTO reading_sessions(id,user_id,day,intention,budget_minutes,focus_topic,pool_ids,plan)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(user_id,day) DO UPDATE SET intention=EXCLUDED.intention,budget_minutes=EXCLUDED.budget_minutes,focus_topic=EXCLUDED.focus_topic,pool_ids=EXCLUDED.pool_ids,plan=EXCLUDED.plan`,
    [
      old?.id ?? randomUUID(),
      user.id,
      day,
      choice.intention,
      choice.budgetMinutes,
      choice.focusTopic,
      poolIds,
      JSON.stringify(plan),
    ],
  );
}
export async function tick(db: Db, user: Account, day: string, input: unknown) {
  const data = z
    .object({
      sessionId: z.uuid(),
      eventId: z.uuid(),
      seconds: z.number().int().min(1).max(30),
    })
    .strict()
    .parse(input);
  const row = (
    await db.query<{ id: string; status: string; last_heartbeat: Date }>(
      "SELECT id,status,last_heartbeat FROM reading_sessions WHERE user_id=$1 AND day=$2 AND id=$3 FOR UPDATE",
      [user.id, day, data.sessionId],
    )
  ).rows[0];
  requireCondition(row, 404, "SESSION_NOT_FOUND", "Session not found.");
  if (row.status !== "active") return;
  const added = await db.query(
    "INSERT INTO session_ticks(event_id,session_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING event_id",
    [data.eventId, row.id],
  );
  if (!added.rowCount) return;
  const accepted = Math.min(
    data.seconds,
    Math.max(0, Math.floor((Date.now() - row.last_heartbeat.getTime()) / 1000)),
  );
  await db.query(
    "UPDATE reading_sessions SET active_seconds=least(86400,active_seconds+$2),last_heartbeat=now() WHERE id=$1",
    [row.id, accepted],
  );
}
export async function sessionAction(
  db: Db,
  user: Account,
  day: string,
  action: "pause" | "resume" | "finish" | "reset",
  input: unknown,
) {
  const row = await sessionFor(db, user, day);
  requireCondition(
    row,
    409,
    "NO_SESSION",
    "Choose your intention and time first.",
  );
  if (action === "pause") {
    await db.query(
      "UPDATE reading_sessions SET status='paused',last_heartbeat=now() WHERE id=$1 AND status='active'",
      [row.id],
    );
    return;
  }
  if (action === "resume") {
    await db.query(
      "UPDATE reading_sessions SET status='active',last_heartbeat=now() WHERE id=$1 AND status<>'active'",
      [row.id],
    );
    return;
  }
  if (action === "reset") {
    requireCondition(
      row.status !== "ended",
      409,
      "SESSION_ENDED",
      "Start a new session to reset its time.",
    );
    await db.query(
      "UPDATE reading_sessions SET active_seconds=0,status='active',last_heartbeat=now() WHERE id=$1",
      [row.id],
    );
    return;
  }
  const data = z
    .object({ reflection: z.string().trim().max(600).default("") })
    .strict()
    .parse(input);
  if (row.status === "ended") return;
  const explored = (
    await db.query<{ id: string; title: string; topic: TopicId }>(
      "SELECT p.id,p.title,p.topic FROM session_visits v JOIN posts p ON p.id=v.post_id WHERE v.session_id=$1 ORDER BY v.opened_at",
      [row.id],
    )
  ).rows;
  const saved = (
    await db.query<{ id: string; title: string }>(
      "SELECT p.id,p.title FROM saves s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1 AND s.created_at >= $2 ORDER BY s.created_at",
      [user.id, row.startedAt],
    )
  ).rows;
  const receipt: SessionReceipt = {
    sessionId: row.id,
    day,
    intention: row.intention,
    budgetMinutes: row.budgetMinutes,
    activeSeconds: row.activeSeconds,
    explored,
    saved,
    reflection: data.reflection,
    endedAt: new Date().toISOString(),
  };
  await db.query(
    "UPDATE reading_sessions SET status='ended',ended_at=now(),reflection=$2,receipt=$3 WHERE id=$1",
    [row.id, data.reflection, JSON.stringify(receipt)],
  );
}
export async function dueReflections(db: Db, user: Account, day: string) {
  return (
    await db.query<{ postId: string; title: string }>(
      `SELECT s.post_id "postId",p.title FROM saves s JOIN posts p ON p.id=s.post_id
    WHERE s.user_id=$1 AND s.saved_day<$2::date AND p.status='screened' AND p.author_id<>$1
    AND EXISTS(SELECT 1 FROM reads r WHERE r.user_id=s.user_id AND r.post_id=s.post_id AND r.day<$2::date)
    AND NOT EXISTS(SELECT 1 FROM later_reflections l WHERE l.user_id=s.user_id AND l.post_id=s.post_id)
    ORDER BY s.created_at LIMIT 5`,
      [user.id, day],
    )
  ).rows;
}
