import type { AppData } from "@/lib/types";
import { DEFAULT_CONFIG } from "@/lib/scoring";
import type { Db } from "./db";

type ReaderData = Pick<AppData, "reads" | "seen" | "watched">;
type AccountData = ReaderData & Pick<AppData,
  "authors" | "myRatings" | "saved" | "reported" | "helpful" | "following" |
  "votes" | "circles" | "circleStats" | "ledger" | "myFeedback" | "config"
>;

// One statement avoids a network round trip for every preference collection.
// Keep these reads on the caller's transaction and connection.
const readerFields = `
  'reads',coalesce((SELECT jsonb_object_agg(post_id,jsonb_build_object(
    'opened',opened,'seconds',seconds,'skipped',skipped))
    FROM reads WHERE user_id=$1 AND day=$2::date),'{}'::jsonb),
  'seen',coalesce((SELECT jsonb_agg(post_id) FROM impressions WHERE user_id=$1),'[]'::jsonb),
  'watched',coalesce((SELECT jsonb_agg(post_id) FROM
    (SELECT DISTINCT post_id FROM reads WHERE user_id=$1 AND watched) w),'[]'::jsonb)`;

export async function readerData(db: Db, userId: string, day: string): Promise<ReaderData> {
  return (await db.query<{ data: ReaderData }>(
    `SELECT jsonb_build_object(${readerFields}) AS data`, [userId, day],
  )).rows[0].data;
}

export async function accountData(db: Db, userId: string, day: string): Promise<AccountData> {
  return (await db.query<{ data: AccountData }>(`
    SELECT jsonb_build_object(
      ${readerFields},
      'authors',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'handle',handle,'name',name,'bio',bio,'tone',tone) ORDER BY joined_at)
        FROM users WHERE handle IS NOT NULL),'[]'::jsonb),
      'myRatings',coalesce((SELECT jsonb_object_agg(post_id,value) FROM ratings WHERE user_id=$1),'{}'::jsonb),
      'saved',coalesce((SELECT jsonb_agg(post_id) FROM saves WHERE user_id=$1),'[]'::jsonb),
      'reported',coalesce((SELECT jsonb_agg(post_id) FROM reports WHERE user_id=$1),'[]'::jsonb),
      'helpful',coalesce((SELECT jsonb_agg(reply_id) FROM reply_helpful WHERE user_id=$1),'[]'::jsonb),
      'following',coalesce((SELECT jsonb_agg(u.handle) FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.follower_id=$1),'[]'::jsonb),
      'votes',coalesce((SELECT jsonb_object_agg(post_id,option_index) FROM poll_votes WHERE user_id=$1),'{}'::jsonb),
      'circles',coalesce((SELECT jsonb_agg(circle_id) FROM circle_members WHERE user_id=$1),'[]'::jsonb),
      'circleStats',coalesce((SELECT jsonb_object_agg(c.id,jsonb_build_object(
        'members',(SELECT count(*)::int FROM circle_members m WHERE m.circle_id=c.id),
        'active',(SELECT count(DISTINCT m.user_id)::int FROM circle_members m
          JOIN reads r ON r.user_id=m.user_id JOIN posts p ON p.id=r.post_id
          WHERE m.circle_id=c.id AND p.topic=c.topic AND r.updated_at>now()-interval '1 day')))
        FROM circles c),'{}'::jsonb),
      'ledger',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id',id,'at',floor(extract(epoch from created_at)*1000),'currency',currency,
        'topic',topic,'amount',amount,'reason',reason,'postId',post_id) ORDER BY created_at)
        FROM ledger_entries WHERE user_id=$1),'[]'::jsonb),
      'myFeedback',coalesce((SELECT jsonb_object_agg(r.post_id,jsonb_build_object(
        'reason',r.reason,'note',r.note,'eligible',r.eligible,'laterValue',l.value))
        FROM ratings r LEFT JOIN later_reflections l ON l.user_id=r.user_id AND l.post_id=r.post_id
        WHERE r.user_id=$1),'{}'::jsonb),
      'config',coalesce((SELECT value FROM app_config WHERE id=true),$3::jsonb)
    ) AS data`, [userId, day, JSON.stringify(DEFAULT_CONFIG)],
  )).rows[0].data;
}
