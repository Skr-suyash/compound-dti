import type {
  AppData,
  DayFeed,
  DayStat,
  Post,
  TopicId,
} from "@/lib/types";
import { DEFAULT_CONFIG } from "@/lib/scoring";
import { buildFeed, buildSparks } from "@/lib/feed";
import { randomUUID } from "node:crypto";
import { demoEnabled, type Account } from "./auth";
import { lock, type Db } from "./db";
import { sessionFor, receiptsFor, dueReflections } from "./intentional";
import { planSession } from "@/lib/intentions";
import { accountData, readerData } from "./state-query";

export const POST_SELECT = `SELECT p.author_id, jsonb_build_object(
  'id',p.id,'isSeed',p.is_seed,'authorHandle',u.handle,'topic',p.topic,'type',p.type,'title',p.title,'body',p.body,
  'quality',jsonb_build_object('outcome',p.quality_state,'reason',p.quality_reason,'policy',p.quality_policy,'revision',p.quality_revision,'jobId',p.quality_job_id,'humanReviewed',p.quality_reviewed_by IS NOT NULL),
  'valueEvidence',jsonb_build_object(
    'readers',(SELECT count(*) FROM ratings r WHERE r.post_id=p.id AND r.eligible),
    'reasons',coalesce((SELECT jsonb_object_agg(reason,n) FROM (SELECT reason,count(*) n FROM ratings r WHERE r.post_id=p.id AND r.eligible AND r.reason IS NOT NULL GROUP BY reason) reasons),'{}'::jsonb),
    'laterPositive',(SELECT count(*) FROM later_reflections l WHERE l.post_id=p.id AND l.value=1),
    'laterMixed',(SELECT count(*) FROM later_reflections l WHERE l.post_id=p.id AND l.value=0),
    'laterNegative',(SELECT count(*) FROM later_reflections l WHERE l.post_id=p.id AND l.value=-1),
    'simulated',p.simulated_ratings),
  'url',p.url,'site',p.site,'media',p.media,'createdAt',floor(extract(epoch from p.created_at)*1000),
  'readMinutes',p.read_minutes,'status',p.status,'stage',p.stage,'verdict',p.verdict,'ai',p.ai,
  'counts',p.counts,'stageRatings',p.stage_ratings,'stageShown',p.stage_shown,'stageTarget',p.stage_target,
  'impressions',p.impressions,'saves',p.base_saves+(SELECT count(*) FROM saves s WHERE s.post_id=p.id),
  'reports',p.base_reports+(SELECT count(*) FROM reports r WHERE r.post_id=p.id AND r.status='open'),
  'replies',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'authorHandle',a.handle,'body',r.body,
    'at',floor(extract(epoch from r.created_at)*1000),'helpful',r.base_helpful+(SELECT count(*) FROM reply_helpful h WHERE h.reply_id=r.id))
    ORDER BY r.created_at) FROM replies r JOIN users a ON a.id=r.author_id WHERE r.post_id=p.id),'[]'::jsonb),
  'events',coalesce((SELECT jsonb_agg(e.event ORDER BY e.created_at,e.id) FROM verdict_events e WHERE e.post_id=p.id),'[]'::jsonb)
) AS data FROM posts p JOIN users u ON u.id=p.author_id`;

export async function loadPosts(db: Db, user: Account) {
  const { rows } = await db.query<{ data: Post }>(
    `${POST_SELECT} WHERE ((p.status='screened' AND p.quality_state='allow') OR p.author_id=$1 OR $2) ORDER BY p.created_at DESC,p.id LIMIT 1000`,
    [user.id, user.role === "admin"],
  );
  return rows.map((row) => row.data);
}

export async function configFor(db: Db) {
  return (
    (
      await db.query<{ value: AppData["config"] }>(
        "SELECT value FROM app_config WHERE id=true",
      )
    ).rows[0]?.value ?? DEFAULT_CONFIG
  );
}

export function dayFor(user: Account) {
  if (demoEnabled() && user.demo_date)
    return typeof user.demo_date === "string"
      ? user.demo_date.slice(0, 10)
      : user.demo_date.toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function ensureDailyFeed(db: Db, user: Account) {
  if (!user.handle) return null;
  const day = dayFor(user);
  // Most reads use an existing immutable daily pool. Do not serialize those
  // requests behind the account lock for the whole application snapshot.
  const ready = (await db.query<{ id: string; completed_at: Date | null }>(
    `SELECT f.id,f.completed_at FROM daily_feeds f WHERE f.user_id=$1 AND f.day=$2
      AND (f.completed_at IS NOT NULL OR EXISTS(SELECT 1 FROM feed_items i WHERE i.feed_id=f.id)
        OR EXISTS(SELECT 1 FROM reading_sessions s WHERE s.user_id=f.user_id AND s.day=f.day AND s.status='ended'))`,
    [user.id, day],
  )).rows[0];
  if (ready) return feedView(db, ready, day);
  // Empty-session repair writes state: follow the same lock order as mutations.
  await lock(db, `account:${user.id}`);
  await lock(db, `feed:${user.id}`);
  let feed = (
    await db.query<{ id: string; completed_at: Date | null }>(
      "SELECT id,completed_at FROM daily_feeds WHERE user_id=$1 AND day=$2",
      [user.id, day],
    )
  ).rows[0];
  const existingSession = feed ? await sessionFor(db, user, day) : null;
  const repairEmpty =
    feed &&
    !feed.completed_at &&
    (!existingSession ||
      (existingSession.status !== "ended" &&
        existingSession.poolIds.length === 0 &&
        existingSession.plan.length === 0)) &&
    !(await db.query("SELECT 1 FROM feed_items WHERE feed_id=$1 LIMIT 1", [feed.id])).rowCount;
  if (!feed || repairEmpty) {
    const config = await configFor(db);
    const posts = await loadPosts(db, user);
    const seen = new Set(
      (
        await db.query<{ post_id: string }>(
          // Being assigned a post is not the same as opening or skipping it.
          "SELECT DISTINCT post_id FROM reads WHERE user_id=$1 AND (opened OR skipped)",
          [user.id],
        )
      ).rows.map((r) => r.post_id),
    );
    const args = {
      posts,
      handle: user.handle,
      topics: user.topics,
      date: day,
      config,
      seen,
    };
    const items = buildFeed(args);
    const sparks = buildSparks(args);
    const id = feed?.id ?? randomUUID();
    if (!feed)
      await db.query("INSERT INTO daily_feeds(id,user_id,day) VALUES($1,$2,$3)", [
        id,
        user.id,
        day,
      ]);
    const feedRows = [
      ...items.map((item, position) => ({ ...item, position, spark: false })),
      ...sparks.map((postId, position) => ({ postId, position, slot: "discovery", spark: true })),
    ];
    if (feedRows.length)
      await db.query(
        `INSERT INTO feed_items(feed_id,post_id,position,slot,spark)
         SELECT $1,x."postId",x.position,x.slot,x.spark FROM jsonb_to_recordset($2::jsonb)
         AS x("postId" text,position int,slot text,spark boolean)`,
        [id, JSON.stringify(feedRows)],
      );
    if (repairEmpty && existingSession && items.length + sparks.length > 0) {
      const following = (
        await db.query<{ handle: string }>(
          "SELECT u.handle FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.follower_id=$1",
          [user.id],
        )
      ).rows.map((r) => r.handle);
      const pool = [...items, ...sparks.map((postId) => ({ postId, slot: "discovery" as const }))];
      const plan = planSession(posts, pool, existingSession, following);
      await db.query(
        "UPDATE reading_sessions SET pool_ids=$2,plan=$3 WHERE id=$1 AND cardinality(pool_ids)=0 AND status<>'ended'",
        [existingSession.id, pool.map((item) => item.postId), JSON.stringify(plan)],
      );
    }
    feed = { id, completed_at: null };
  }
  return feedView(db, feed, day);
}

async function feedView(db: Db, feed: { id: string; completed_at: Date | null }, day: string) {
  const rows = (
    await db.query<{
      post_id: string;
      slot: "ranked" | "discovery" | "canon";
      spark: boolean;
    }>(
      "SELECT i.post_id,i.slot,i.spark FROM feed_items i JOIN posts p ON p.id=i.post_id WHERE i.feed_id=$1 AND p.status='screened' AND p.quality_state='allow' ORDER BY i.spark,i.position",
      [feed.id],
    )
  ).rows;
  return {
    date: day,
    items: rows
      .filter((r) => !r.spark)
      .map((r) => ({ postId: r.post_id, slot: r.slot })),
    sparks: rows.filter((r) => r.spark).map((r) => r.post_id),
    ...(feed.completed_at ? { completedAt: feed.completed_at.getTime() } : {}),
  } satisfies DayFeed;
}

export async function historyFor(db: Db, user: Account): Promise<DayStat[]> {
  const rows = (
    await db.query<{
      day: string;
      seconds: number;
      rated: number;
      worth: number;
      caught_up: boolean;
      by_topic: Partial<Record<TopicId, number>>;
    }>(
      `
    WITH days AS (SELECT d::date AS day FROM generate_series($2::date-27,$2::date,interval '1 day') d),
    time_by_topic AS (SELECT r.day,p.topic,sum(r.seconds) seconds FROM reads r JOIN posts p ON p.id=r.post_id WHERE r.user_id=$1 GROUP BY r.day,p.topic),
    daily_time AS (SELECT day,sum(seconds)::int seconds,jsonb_object_agg(topic,round(seconds/60.0)) by_topic FROM time_by_topic GROUP BY day),
    daily_ratings AS (SELECT f.day,count(r.post_id)::int rated,count(r.post_id) FILTER(WHERE r.value>=1)::int worth
      FROM daily_feeds f JOIN feed_items i ON i.feed_id=f.id LEFT JOIN ratings r ON r.user_id=f.user_id AND r.post_id=i.post_id WHERE f.user_id=$1 GROUP BY f.day)
    SELECT d.day::text,greatest(coalesce(t.seconds,0),coalesce(rs.active_seconds,0))::int seconds,coalesce(r.rated,0)::int rated,coalesce(r.worth,0)::int worth,
      coalesce(f.completed_at IS NOT NULL,false) caught_up,coalesce(t.by_topic,'{}'::jsonb) by_topic
    FROM days d LEFT JOIN daily_time t USING(day) LEFT JOIN daily_ratings r USING(day)
    LEFT JOIN daily_feeds f ON f.day=d.day AND f.user_id=$1
    LEFT JOIN reading_sessions rs ON rs.day=d.day AND rs.user_id=$1 ORDER BY d.day DESC LIMIT 28`,
      [user.id, dayFor(user)],
    )
  ).rows;
  return rows.reverse().map((r) => ({
    date: r.day,
    minutes: Math.round(r.seconds / 60),
    worthRate: r.rated ? r.worth / r.rated : 0,
    ratingCount: r.rated,
    worthCount: r.worth,
    caughtUp: r.caught_up,
    byTopic: r.by_topic,
  }));
}

export async function trackingSnapshot(db: Db, user: Account, includeReads = true): Promise<Partial<AppData>> {
  const day = dayFor(user);
  const patch: Partial<AppData> = includeReads ? await readerData(db, user.id, day) : {};
  patch.session = await sessionFor(db, user, day);
  patch.history = await historyFor(db, user);
  return patch;
}

export async function snapshot(db: Db, user: Account): Promise<AppData> {
  const feed = await ensureDailyFeed(db, user);
  const posts = await loadPosts(db, user);
  const personal = await accountData(db, user.id, dayFor(user));
  return {
    ...personal,
    session: await sessionFor(db, user, dayFor(user)),
    receipts: await receiptsFor(db, user),
    laterQueue: await dueReflections(db, user, dayFor(user)),
    user: user.handle && user.name ? {
      id: user.id, role: user.role, handle: user.handle, name: user.name,
      bio: user.bio, topics: user.topics, joinedAt: user.joined_at.getTime(),
    } : null,
    authenticated: true,
    demoTools: demoEnabled(),
    posts,
    feed,
    activitySeenAt: user.activity_seen_at.getTime(),
    history: await historyFor(db, user),
  };
}
