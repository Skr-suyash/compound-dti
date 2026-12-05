import { randomUUID } from "node:crypto";
import { clipDuration } from "./clip-duration";
import { decide, STAGE_TARGETS, type Decision } from "@/lib/scoring";
import type {
  AiScores,
  AlgoConfig,
  Draft,
  Post,
  RatingValue,
  VerdictEvent,
} from "@/lib/types";
import { ApiError, requireCondition } from "./errors";
import { demoEnabled, requireAdmin, type Account } from "./auth";
import { lock, type Db } from "./db";
import { configFor, dayFor, POST_SELECT } from "./state";
import type { ValueReason } from "@/lib/intentions";

const KEY = { [-1]: "wasted", 0: "meh", 1: "worth", 2: "changed" } as const;
const MERIT = [0, 10, 15, 25];
const CRED = [0, 2, 3, 5];

export async function getPost(
  db: Db,
  user: Account,
  id: string,
  forUpdate = false,
) {
  if (forUpdate)
    await db.query("SELECT id FROM posts WHERE id=$1 FOR UPDATE", [id]);
  const row = (
    await db.query<{ author_id: string; data: Post }>(
      `${POST_SELECT} WHERE p.id=$1`,
      [id],
    )
  ).rows[0];
  requireCondition(
    row &&
      ((row.data.status === "screened" &&
        row.data.quality?.outcome === "allow") ||
        row.author_id === user.id ||
        user.role === "admin"),
    404,
    "NOT_FOUND",
    "This post is not available.",
  );
  return { post: row.data, authorId: row.author_id };
}

export async function audit(
  db: Db,
  user: Account,
  action: string,
  target: string | null,
  detail: unknown = {},
) {
  await db.query(
    "INSERT INTO audit_log(id,actor_id,action,target,detail) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), user.id, action, target, JSON.stringify(detail)],
  );
}

export async function quota(db: Db, user: Account) {
  const cfg = await configFor(db);
  const { rows } = await db.query<{
    used: number;
    valuable: number;
    junk: boolean;
  }>(
    `SELECT
    count(*) FILTER(WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date=$2::date)::int used,
    count(*) FILTER(WHERE stage>=1)::int valuable,
    coalesce(bool_or(verdict='junk' AND EXISTS(SELECT 1 FROM verdict_events e WHERE e.post_id=posts.id AND e.event->>'to'='junk' AND e.created_at>now()-interval '7 days')),false) junk
    FROM posts WHERE author_id=$1`,
    [user.id, dayFor(user)],
  );
  const r = rows[0];
  const limit = Math.max(
    1,
    Math.min(10, cfg.dailyQuota + Math.floor(r.valuable / 3)) -
      (r.junk ? 2 : 0),
  );
  return {
    used: r.used,
    limit,
    left: Math.max(0, limit - r.used),
    penalised: r.junk,
  };
}

async function storeImage(db: Db, user: Account, src: string) {
  if (src.startsWith("/api/v1/media/")) {
    const id = src.split("/").pop();
    requireCondition(
      /^[0-9a-f-]{36}$/.test(id ?? ""),
      400,
      "INVALID_IMAGE",
      "Invalid uploaded image.",
    );
    const exists = await db.query(
      "SELECT id FROM media_assets WHERE id=$1 AND owner_id=$2 AND content_type IN ('image/jpeg','image/png','image/webp')",
      [id, user.id],
    );
    requireCondition(
      exists.rowCount,
      403,
      "FORBIDDEN",
      "This image belongs to another account.",
    );
    return src;
  }
  const match = src.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/,
  );
  requireCondition(
    match,
    400,
    "INVALID_IMAGE",
    "Upload a JPEG, PNG, or WebP image.",
  );
  const data = Buffer.from(match[2], "base64");
  requireCondition(
    data.length > 0 && data.length <= 4194304,
    413,
    "IMAGE_TOO_LARGE",
    "Images must be no larger than 4 MB.",
  );
  const jpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const png = data
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    data.subarray(0, 4).toString() === "RIFF" &&
    data.subarray(8, 12).toString() === "WEBP";
  requireCondition(
    (match[1] === "image/jpeg" && jpeg) ||
      (match[1] === "image/png" && png) ||
      (match[1] === "image/webp" && webp),
    400,
    "INVALID_IMAGE",
    "Image contents do not match its format.",
  );
  const id = randomUUID();
  await db.query(
    "INSERT INTO media_assets(id,owner_id,content_type,data) VALUES($1,$2,$3,$4)",
    [id, user.id, match[1], data],
  );
  return `/api/v1/media/${id}`;
}

export async function createPost(
  db: Db,
  user: Account,
  draft: Draft,
  clientKey: string | null,
) {
  await lock(db, `publish:${user.id}`);
  if (clientKey) {
    requireCondition(
      clientKey.length <= 120,
      400,
      "INVALID_KEY",
      "Idempotency key is too long.",
    );
    const existing = (
      await db.query<{ id: string }>(
        "SELECT id FROM posts WHERE author_id=$1 AND client_key=$2",
        [user.id, clientKey],
      )
    ).rows[0];
    if (existing) return existing.id;
  }
  const allowance = await quota(db, user);
  requireCondition(
    allowance.left > 0,
    429,
    "QUOTA_EXCEEDED",
    `You have used today's ${allowance.limit} posts. Your limit resets at midnight IST.`,
  );
  const media = draft.media ? structuredClone(draft.media) : undefined;
  if (media?.kind === "image")
    media.src = await storeImage(db, user, media.src);
  if (media?.kind === "clip") {
    const match = /^data:video\/mp4;base64,([A-Za-z0-9+/=]+)$/.exec(media.src);
    const data = Buffer.from(match?.[1] ?? "", "base64");
    requireCondition(
      data.length >= 16 && data.length <= 4194304 && data.toString("ascii", 4, 8) === "ftyp",
      400, "INVALID_CLIP", "Upload an MP4 video no larger than 4 MB.",
    );
    const duration = clipDuration(data);
    requireCondition(duration > 0 && duration <= 180, 400, "INVALID_CLIP_DURATION", "The MP4 must be playable and at most three minutes long.");
    media.duration = duration;
    const assetId = randomUUID();
    await db.query(
      "INSERT INTO media_assets(id,owner_id,content_type,data) VALUES($1,$2,'video/mp4',$3)",
      [assetId, user.id, data],
    );
    media.src = `/api/v1/media/${assetId}`;
  }
  if (media?.kind === "poll")
    media.options = media.options.map((o) => ({ label: o.label, votes: 0 }));
  const id = `${
    draft.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "post"
  }-${randomUUID().slice(0, 8)}`;
  const ai: AiScores = {
    originality: 0.5,
    promiseDelivery: 0.5,
    infoDensity: 0.5,
    baitPatterns: [],
    safetyFlag: false,
    aiQuality: 0.5,
    engine: "pending",
    explanation:
      "Basic format checks are complete. Waiting for the quality review before distribution.",
  };
  const now =
    demoEnabled() && user.demo_date
      ? new Date(`${dayFor(user)}T12:00:00+05:30`)
      : new Date();
  const minutes =
    draft.type === "spark" || draft.type === "note"
      ? 1
      : Math.max(1, Math.ceil(draft.body.split(/\s+/).length / 200));
  await db.query(
    `INSERT INTO posts(id,author_id,topic,type,title,body,url,site,media,read_minutes,ai,client_key,created_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      id,
      user.id,
      draft.topic,
      draft.type,
      draft.title,
      draft.body,
      draft.url ?? null,
      draft.url ? new URL(draft.url).hostname.replace(/^www\./, "") : null,
      media ? JSON.stringify(media) : null,
      minutes,
      JSON.stringify(ai),
      clientKey,
      now,
    ],
  );
  await screenPost(db, user, id);
  return id;
}

/** Deterministic format/duplicate screening, explicitly not an AI judgement. */
export async function screenPost(db: Db, user: Account, id: string) {
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    authorId === user.id || user.role === "admin",
    403,
    "FORBIDDEN",
    "Only the author or a moderator can screen this post.",
  );
  if (post.status !== "screening") return;
  const duplicate = (
    await db.query(
      "SELECT id FROM posts WHERE id<>$1 AND status<>'removed' AND md5(regexp_replace(lower(body),'\\s+',' ','g'))=md5(regexp_replace(lower($2),'\\s+',' ','g')) LIMIT 1",
      [id, post.body],
    )
  ).rowCount;
  const flags: AiScores["baitPatterns"] = [];
  if (duplicate) flags.push("duplicate");
  if (
    /comment\s+(yes|done)|like\s+and\s+share|follow\s+for\s+part\s+2/i.test(
      `${post.title} ${post.body}`,
    )
  )
    flags.push("engagement_bait");
  const ai = {
    ...post.ai,
    baitPatterns: flags,
    explanation: duplicate
      ? "An exact text duplicate was found. Held for human review; no quality penalty has been applied."
      : "Basic format checks complete. Private until the Lens quality gate or a moderator approves distribution.",
  };
  const event: VerdictEvent = {
    at: Date.now(),
    from: post.verdict,
    to: post.verdict,
    fromStage: post.stage,
    toStage: post.stage,
    rule: "screened",
    message: duplicate
      ? "Held for duplicate review. No penalty."
      : "Waiting for the evidence-based quality gate. Not in public distribution.",
  };
  await db.query(
    "UPDATE posts SET status=$2,ai=$3,quality_state=$4,quality_reason=$5 WHERE id=$1",
    [
      id,
      "held",
      JSON.stringify(ai),
      duplicate ? "review" : "pending",
      ai.explanation,
    ],
  );
  await db.query(
    "INSERT INTO verdict_events(id,post_id,event) VALUES($1,$2,$3)",
    [randomUUID(), id, JSON.stringify(event)],
  );
}

async function assigned(db: Db, user: Account, id: string) {
  return !!(
    await db.query(
      "SELECT 1 FROM daily_feeds f JOIN feed_items i ON i.feed_id=f.id WHERE f.user_id=$1 AND f.day=$2 AND i.post_id=$3",
      [user.id, dayFor(user), id],
    )
  ).rowCount;
}

export async function recordRead(
  db: Db,
  user: Account,
  id: string,
  input: { seconds?: number; skipped?: boolean; watched?: boolean },
) {
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    post.status === "screened",
    409,
    "POST_UNAVAILABLE",
    "This post is awaiting review or is no longer available.",
  );
  const previous = (
    await db.query<{ updated_at: Date }>(
      "SELECT updated_at FROM reads WHERE user_id=$1 AND post_id=$2 AND day=$3 FOR UPDATE",
      [user.id, id, dayFor(user)],
    )
  ).rows[0];
  const seconds = previous
    ? Math.min(
        input.seconds ?? 0,
        Math.max(
          0,
          Math.floor((Date.now() - previous.updated_at.getTime()) / 1000),
        ),
      )
    : 0;
  await db.query(
    `INSERT INTO reads(user_id,post_id,day,skipped,watched) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(user_id,post_id,day) DO UPDATE SET seconds=least(86400,reads.seconds+$6),skipped=coalesce($7,reads.skipped),watched=reads.watched OR $5,updated_at=CASE WHEN $8 THEN now() ELSE reads.updated_at END`,
    [
      user.id,
      id,
      dayFor(user),
      input.skipped ?? false,
      input.watched ?? false,
      seconds,
      input.skipped ?? null,
      input.seconds !== undefined,
    ],
  );
  if (!input.skipped && input.seconds === undefined && !input.watched)
    await db.query(
      `INSERT INTO session_visits(session_id,post_id) SELECT id,$3 FROM reading_sessions
      WHERE user_id=$1 AND day=$2 AND status='active' ON CONFLICT DO NOTHING`,
      [user.id, dayFor(user), id],
    );
  if (authorId !== user.id && (await assigned(db, user, id))) {
    const result = await db.query(
      "INSERT INTO impressions(user_id,post_id,stage) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING post_id",
      [user.id, id, post.stage],
    );
    if (result.rowCount)
      await db.query(
        "UPDATE posts SET impressions=impressions+1,stage_shown=stage_shown+1 WHERE id=$1",
        [id],
      );
  }
}

async function applyDecision(
  db: Db,
  post: Post,
  authorId: string,
  config: AlgoConfig,
): Promise<Decision> {
  const decision = decide(post, config);
  if (decision.action === "none" || !decision.event) return decision;
  await db.query(
    "UPDATE posts SET verdict=$2,stage=$3,stage_ratings=$4,stage_shown=$5,stage_target=$6 WHERE id=$1",
    [
      post.id,
      decision.verdict,
      decision.stage,
      decision.action === "promote" ? 0 : post.stageRatings,
      decision.action === "promote" ? 0 : post.stageShown,
      STAGE_TARGETS[decision.stage],
    ],
  );
  await db.query(
    "INSERT INTO verdict_events(id,post_id,event) VALUES($1,$2,$3)",
    [randomUUID(), post.id, JSON.stringify(decision.event)],
  );
  if (decision.action === "promote")
    for (const currency of ["merit", "cred"] as const) {
      await db.query(
        "INSERT INTO ledger_entries(id,user_id,currency,topic,amount,reason,post_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING",
        [
          `promote-${post.id}-${decision.stage}-${currency}`,
          authorId,
          currency,
          currency === "cred" ? post.topic : null,
          (currency === "merit" ? MERIT : CRED)[decision.stage],
          decision.stage === 3
            ? "Post entered the Canon"
            : `Post reached Stage ${decision.stage}`,
          post.id,
        ],
      );
    }
  if (decision.action === "junk")
    await db.query(
      "INSERT INTO ledger_entries(id,user_id,currency,topic,amount,reason,post_id) VALUES($1,$2,'cred',$3,-5,'Post marked as junk',$4) ON CONFLICT DO NOTHING",
      [`junk-${post.id}`, authorId, post.topic, post.id],
    );
  if (decision.action === "promote" || decision.action === "junk") {
    const raters = (
      await db.query<{ user_id: string; value: RatingValue }>(
        "SELECT user_id,value FROM ratings WHERE post_id=$1 AND eligible ORDER BY user_id",
        [post.id],
      )
    ).rows;
    for (const rater of raters) {
      await db.query(
        "INSERT INTO rating_calibrations(user_id,post_id,matched) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [
          rater.user_id,
          post.id,
          decision.action === "promote" ? rater.value >= 1 : rater.value === -1,
        ],
      );
      // Calibration is informational. Voting volume and agreement earn no points.
    }
  }
  return decision;
}

export async function ratePost(
  db: Db,
  user: Account,
  id: string,
  value: RatingValue,
  simulate = false,
  feedback: { reason?: ValueReason | null; note?: string } = {},
) {
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    post.status === "screened",
    409,
    "POST_UNAVAILABLE",
    "This post cannot be rated while awaiting review or after removal.",
  );
  if (simulate) {
    requireCondition(
      demoEnabled() && (user.id === authorId || user.role === "admin"),
      403,
      "FORBIDDEN",
      "Reader simulation is only available for your posts in development demo mode.",
    );
    post.counts[KEY[value]]++;
    post.stageRatings++;
    post.stageShown++;
    post.impressions++;
    await db.query(
      "UPDATE posts SET simulated_ratings=simulated_ratings+1 WHERE id=$1",
      [id],
    );
  } else {
    requireCondition(
      authorId !== user.id,
      403,
      "SELF_RATING",
      "You cannot rate your own post.",
    );
    const previous = (
      await db.query<{
        value: RatingValue;
        eligible: boolean;
        stage: number;
        reach_value: RatingValue | null;
      }>(
        "SELECT value,eligible,stage,reach_value FROM ratings WHERE user_id=$1 AND post_id=$2 FOR UPDATE",
        [user.id, id],
      )
    ).rows[0];
    const opened = !!(
      await db.query(
        "SELECT 1 FROM impressions WHERE user_id=$1 AND post_id=$2",
        [user.id, id],
      )
    ).rowCount;
    const eligible =
      feedback.reason !== "not_relevant" &&
      (previous?.eligible || (opened && (await assigned(db, user, id))));
    const later = (
      await db.query<{ value: RatingValue }>(
        "SELECT value FROM later_reflections WHERE user_id=$1 AND post_id=$2",
        [user.id, id],
      )
    ).rows[0];
    const effective = later?.value ?? value;
    if (previous?.eligible)
      post.counts[KEY[previous.reach_value ?? previous.value]] = Math.max(
        0,
        post.counts[KEY[previous.reach_value ?? previous.value]] - 1,
      );
    if (eligible) post.counts[KEY[effective]]++;
    if (eligible && !previous?.eligible) post.stageRatings++;
    if (!eligible && previous?.eligible && previous.stage === post.stage)
      post.stageRatings = Math.max(0, post.stageRatings - 1);
    await db.query(
      `INSERT INTO ratings(user_id,post_id,value,eligible,stage,reason,note,reach_value) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT(user_id,post_id) DO UPDATE SET value=EXCLUDED.value,eligible=EXCLUDED.eligible,reason=EXCLUDED.reason,note=EXCLUDED.note,reach_value=EXCLUDED.reach_value,updated_at=now()`,
      [
        user.id,
        id,
        value,
        eligible,
        post.stage,
        feedback.reason ?? null,
        feedback.note ?? "",
        effective,
      ],
    );
    if (!eligible && !previous?.eligible)
      return { decision: null, eligible: false };
  }
  await db.query(
    "UPDATE posts SET counts=$2,stage_ratings=$3,stage_shown=$4,impressions=$5 WHERE id=$1",
    [
      id,
      JSON.stringify(post.counts),
      post.stageRatings,
      post.stageShown,
      post.impressions,
    ],
  );
  post.valueEvidence = (await getPost(db, user, id)).post.valueEvidence;
  const decision = await applyDecision(db, post, authorId, await configFor(db));
  return {
    decision,
    eligible:
      simulate ||
      (feedback.reason !== "not_relevant" &&
        !!(
          await db.query(
            "SELECT 1 FROM ratings WHERE user_id=$1 AND post_id=$2 AND eligible",
            [user.id, id],
          )
        ).rowCount),
  };
}

export async function reflectLater(
  db: Db,
  user: Account,
  id: string,
  input: { value: -1 | 0 | 1; note: string },
) {
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    post.status === "screened" && authorId !== user.id,
    403,
    "UNAVAILABLE",
    "This post cannot receive your later reflection.",
  );
  const due = await db.query(
    `SELECT 1 FROM saves s WHERE s.user_id=$1 AND s.post_id=$2 AND s.saved_day<$3::date
    AND EXISTS(SELECT 1 FROM reads r WHERE r.user_id=$1 AND r.post_id=$2 AND r.day<$3::date)`,
    [user.id, id, dayFor(user)],
  );
  requireCondition(
    due.rowCount,
    409,
    "NOT_DUE",
    "Reflect on saved content at a later visit, from the next day onward.",
  );
  const rating = (
    await db.query<{
      value: RatingValue;
      reach_value: RatingValue | null;
      eligible: boolean;
    }>(
      "SELECT value,reach_value,eligible FROM ratings WHERE user_id=$1 AND post_id=$2 FOR UPDATE",
      [user.id, id],
    )
  ).rows[0];
  await db.query(
    `INSERT INTO later_reflections(user_id,post_id,value,note) VALUES($1,$2,$3,$4)
    ON CONFLICT(user_id,post_id) DO UPDATE SET value=EXCLUDED.value,note=EXCLUDED.note,updated_at=now()`,
    [user.id, id, input.value, input.note],
  );
  if (rating?.eligible) {
    const previous = rating.reach_value ?? rating.value;
    post.counts[KEY[previous]] = Math.max(0, post.counts[KEY[previous]] - 1);
    post.counts[KEY[input.value]]++;
    await db.query(
      "UPDATE ratings SET reach_value=$3 WHERE user_id=$1 AND post_id=$2",
      [user.id, id, input.value],
    );
    await db.query("UPDATE posts SET counts=$2 WHERE id=$1", [
      id,
      JSON.stringify(post.counts),
    ]);
    post.valueEvidence = (await getPost(db, user, id)).post.valueEvidence;
    await applyDecision(db, post, authorId, await configFor(db));
  }
}

export async function savePost(
  db: Db,
  user: Account,
  id: string,
  enabled: boolean,
) {
  await getPost(db, user, id);
  if (enabled)
    await db.query(
      "INSERT INTO saves(user_id,post_id,saved_day) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [user.id, id, dayFor(user)],
    );
  else
    await db.query("DELETE FROM saves WHERE user_id=$1 AND post_id=$2", [
      user.id,
      id,
    ]);
}

export async function addReply(
  db: Db,
  user: Account,
  id: string,
  body: string,
) {
  const { post } = await getPost(db, user, id);
  requireCondition(
    post.status === "screened",
    409,
    "POST_UNAVAILABLE",
    "Replies are closed for this post.",
  );
  const replyId = randomUUID();
  await db.query(
    "INSERT INTO replies(id,post_id,author_id,body) VALUES($1,$2,$3,$4)",
    [replyId, id, user.id, body],
  );
  return replyId;
}

export async function helpfulReply(
  db: Db,
  user: Account,
  postId: string,
  replyId: string,
  enabled: boolean,
) {
  await getPost(db, user, postId);
  const reply = (
    await db.query<{ author_id: string }>(
      "SELECT author_id FROM replies WHERE id=$1 AND post_id=$2",
      [replyId, postId],
    )
  ).rows[0];
  requireCondition(reply, 404, "NOT_FOUND", "Reply not found.");
  requireCondition(
    reply.author_id !== user.id,
    403,
    "SELF_VOTE",
    "You cannot mark your own reply helpful.",
  );
  if (enabled)
    await db.query(
      "INSERT INTO reply_helpful(user_id,reply_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [user.id, replyId],
    );
  else
    await db.query(
      "DELETE FROM reply_helpful WHERE user_id=$1 AND reply_id=$2",
      [user.id, replyId],
    );
}

export async function follow(
  db: Db,
  user: Account,
  handle: string,
  enabled: boolean,
) {
  const target = (
    await db.query<{ id: string }>("SELECT id FROM users WHERE handle=$1", [
      handle,
    ])
  ).rows[0];
  requireCondition(target, 404, "NOT_FOUND", "Profile not found.");
  requireCondition(
    target.id !== user.id,
    400,
    "SELF_FOLLOW",
    "You cannot follow yourself.",
  );
  if (enabled)
    await db.query(
      "INSERT INTO follows(follower_id,followed_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [user.id, target.id],
    );
  else
    await db.query(
      "DELETE FROM follows WHERE follower_id=$1 AND followed_id=$2",
      [user.id, target.id],
    );
}

export async function vote(db: Db, user: Account, id: string, option: number) {
  const { post } = await getPost(db, user, id, true);
  requireCondition(
    post.status === "screened" && post.media?.kind === "poll",
    400,
    "NOT_A_POLL",
    "This is not an available poll.",
  );
  requireCondition(
    option < post.media.options.length,
    400,
    "INVALID_OPTION",
    "That poll option does not exist.",
  );
  const previous = (
    await db.query<{ option_index: number }>(
      "SELECT option_index FROM poll_votes WHERE user_id=$1 AND post_id=$2",
      [user.id, id],
    )
  ).rows[0];
  if (previous?.option_index === option) return;
  if (previous)
    post.media.options[previous.option_index].votes = Math.max(
      0,
      post.media.options[previous.option_index].votes - 1,
    );
  post.media.options[option].votes++;
  await db.query(
    "INSERT INTO poll_votes(user_id,post_id,option_index) VALUES($1,$2,$3) ON CONFLICT(user_id,post_id) DO UPDATE SET option_index=EXCLUDED.option_index",
    [user.id, id, option],
  );
  await db.query("UPDATE posts SET media=$2 WHERE id=$1", [
    id,
    JSON.stringify(post.media),
  ]);
}

export async function report(
  db: Db,
  user: Account,
  id: string,
  reason: string,
  detail: string,
) {
  const { authorId } = await getPost(db, user, id);
  requireCondition(
    authorId !== user.id,
    400,
    "OWN_POST",
    "You cannot report your own post.",
  );
  await db.query(
    "INSERT INTO reports(user_id,post_id,reason,detail) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
    [user.id, id, reason, detail],
  );
}

export async function moderate(
  db: Db,
  user: Account,
  id: string,
  action: "approve" | "remove" | "restore",
  reason: string,
) {
  requireAdmin(user);
  const { post, authorId } = await getPost(db, user, id, true);
  requireCondition(
    action !== "approve" ||
      (post.media?.kind !== "clip" && !(post.media?.kind === "youtube" && post.media.short)) ||
      (post.quality?.outcome === "allow" && post.quality.humanReviewed),
    400,
    "SHORT_REVIEW_REQUIRED",
    "Approve this Short from its quality review after checking the full video and audio.",
  );
  const status =
    action === "remove"
      ? "removed"
      : action === "restore"
        ? "held"
        : "screened";
  const restored = action === "approve" && post.verdict === "junk";
  const event: VerdictEvent = {
    at: Date.now(),
    from: post.verdict,
    to: restored ? "testing" : post.verdict,
    fromStage: post.stage,
    toStage: post.stage,
    rule: "admin",
    message: `${action === "remove" ? "Removed" : action === "restore" ? "Restored to review queue" : "Approved"}: ${reason}`,
  };
  await db.query(
    "UPDATE posts SET status=$2,verdict=$3,base_reports=0,quality_state=$4,quality_reason=$5,quality_reviewed_by=$6,quality_decided_at=now() WHERE id=$1",
    [
      id,
      status,
      event.to,
      action === "approve" ? "allow" : action === "remove" ? "flag" : "review",
      reason,
      user.id,
    ],
  );
  await db.query(
    "UPDATE reports SET status=$2 WHERE post_id=$1 AND status='open'",
    [id, action === "remove" ? "resolved" : "dismissed"],
  );
  await db.query(
    "INSERT INTO verdict_events(id,post_id,event) VALUES($1,$2,$3)",
    [randomUUID(), id, JSON.stringify(event)],
  );
  if (restored)
    await db.query(
      "INSERT INTO ledger_entries(id,user_id,currency,topic,amount,reason,post_id) SELECT $1,$2,'cred',$3,5,'Junk penalty reversed after review',$4 WHERE EXISTS(SELECT 1 FROM ledger_entries WHERE id=$5) ON CONFLICT DO NOTHING",
      [`reverse-junk-${id}`, authorId, post.topic, id, `junk-${id}`],
    );
  await audit(db, user, `moderation.${action}`, id, { reason });
}

export async function completeFeed(db: Db, user: Account) {
  const day = dayFor(user);
  const unfinished = (
    await db.query(
      `SELECT 1 FROM daily_feeds f JOIN feed_items i ON i.feed_id=f.id JOIN posts p ON p.id=i.post_id
    LEFT JOIN ratings r ON r.user_id=f.user_id AND r.post_id=i.post_id LEFT JOIN reads rd ON rd.user_id=f.user_id AND rd.post_id=i.post_id AND rd.day=f.day
    WHERE f.user_id=$1 AND f.day=$2 AND NOT i.spark AND p.status='screened' AND r.post_id IS NULL AND NOT coalesce(rd.skipped,false) LIMIT 1`,
      [user.id, day],
    )
  ).rowCount;
  requireCondition(
    !unfinished,
    409,
    "FEED_INCOMPLETE",
    "There are still unread or unskipped posts in today's feed.",
  );
  await db.query<{ id: string }>(
    "UPDATE daily_feeds SET completed_at=now() WHERE user_id=$1 AND day=$2 AND completed_at IS NULL RETURNING id",
    [user.id, day],
  );
}

export async function joinCircle(
  db: Db,
  user: Account,
  id: string,
  enabled: boolean,
) {
  requireCondition(
    (await db.query("SELECT id FROM circles WHERE id=$1", [id])).rowCount,
    404,
    "NOT_FOUND",
    "Circle not found.",
  );
  if (enabled)
    await db.query(
      "INSERT INTO circle_members(user_id,circle_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [user.id, id],
    );
  else
    await db.query(
      "DELETE FROM circle_members WHERE user_id=$1 AND circle_id=$2",
      [user.id, id],
    );
}

export async function updateConfig(
  db: Db,
  user: Account,
  patch: Partial<AlgoConfig>,
) {
  requireAdmin(user);
  await lock(db, "config");
  const config = { ...(await configFor(db)), ...patch };
  requireCondition(
    config.junkBar < config.promoteBar,
    400,
    "INVALID_CONFIG",
    "The junk threshold must be below the promotion threshold.",
  );
  await db.query(
    "INSERT INTO app_config(id,value) VALUES(true,$1) ON CONFLICT(id) DO UPDATE SET value=EXCLUDED.value",
    [JSON.stringify(config)],
  );
  await audit(db, user, "config.update", null, patch);
}

export async function deletePost(db: Db, user: Account, id: string) {
  const { authorId } = await getPost(db, user, id, true);
  requireCondition(
    authorId === user.id || user.role === "admin",
    403,
    "FORBIDDEN",
    "You can only delete your own post.",
  );
  await db.query("UPDATE posts SET status='removed' WHERE id=$1", [id]);
  await audit(db, user, "post.delete", id);
}

export async function advanceDay(db: Db, user: Account) {
  requireCondition(
    demoEnabled(),
    403,
    "DEMO_DISABLED",
    "Time travel is only available in development demo mode.",
  );
  const row = (
    await db.query<Account>(
      "UPDATE users SET demo_date=$2::date+1 WHERE id=$1 RETURNING *",
      [user.id, dayFor(user)],
    )
  ).rows[0];
  return row;
}

export async function resetPersonalDemo(db: Db, user: Account) {
  requireCondition(
    demoEnabled(),
    403,
    "DEMO_DISABLED",
    "Demo reset is disabled.",
  );
  // Reset only this account's demo history, never shared content or another user's data.
  for (const table of [
    "saves",
    "reads",
    "reply_helpful",
    "circle_members",
    "daily_feeds",
    "reading_sessions",
  ]) {
    await db.query(`DELETE FROM ${table} WHERE user_id=$1`, [user.id]);
  }
  return (
    await db.query<Account>(
      "UPDATE users SET demo_date=NULL,activity_seen_at=now() WHERE id=$1 RETURNING *",
      [user.id],
    )
  ).rows[0];
}

export function notFound(): never {
  throw new ApiError(404, "NOT_FOUND", "API endpoint not found.");
}
