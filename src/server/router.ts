import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { inspectPublishedPost } from "./lens/jobs";
import * as quality from "./quality";
import { ZodError } from "zod";
import { database, lock, transaction } from "./db";
import { ApiError, requireCondition } from "./errors";
import {
  currentAccount,
  googleCallback,
  googleStart,
  hash,
  rateLimit,
  requestCode,
  requireAdmin,
  requireOnboarded,
  signOut,
  verifyCode,
  type Account,
} from "./auth";
import {
  configFor,
  dayFor,
  ensureDailyFeed,
  snapshot,
  loadPosts,
  trackingSnapshot,
} from "./state";
import * as intentional from "./intentional";
import * as content from "./content";
import * as schema from "./validation";

const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

async function body(request: Request): Promise<unknown> {
  if (!request.body) return {};
  requireCondition(
    request.headers.get("content-type")?.includes("application/json"),
    415,
    "INVALID_CONTENT_TYPE",
    "Use application/json.",
  );
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 6500000) {
      await reader.cancel();
      throw new ApiError(
        413,
        "BODY_TOO_LARGE",
        "The request exceeds the 6 MB limit.",
      );
    }
    chunks.push(value);
  }
  try {
    return size ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "The request body is not valid JSON.",
    );
  }
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = new URL(process.env.APP_URL ?? request.url).origin;
  requireCondition(
    !origin || origin === expected,
    403,
    "INVALID_ORIGIN",
    "Cross-origin mutations are not allowed.",
  );
  requireCondition(
    request.headers.get("x-compound-request") === "1",
    403,
    "INVALID_REQUEST",
    "The request is missing its same-origin request header.",
  );
}

export async function handleApi(request: Request, segments: string[]) {
  const requestId = randomUUID();
  try {
    const url = new URL(request.url);
    const method = request.method;
    const path = segments.join("/");
    if (path === "auth/providers" && method === "GET")
      return json({
        google: !!(
          process.env.GOOGLE_CLIENT_ID &&
          process.env.GOOGLE_CLIENT_SECRET &&
          process.env.APP_URL
        ),
      });
    if (method !== "GET") sameOrigin(request);
    if (path === "health" && method === "GET") {
      await database().query("SELECT 1");
      return json({ status: "ok", database: "postgresql" });
    }
    if (path === "auth/google" && method === "GET")
      return NextResponse.redirect(await googleStart());
    if (path === "auth/google/callback" && method === "GET")
      return NextResponse.redirect(
        new URL(await googleCallback(url), process.env.APP_URL ?? url.origin),
      );
    if (path === "auth/code" && method === "POST") {
      // Email-wide throttling works without trusting caller-supplied proxy headers.
      const input = schema.emailSchema.parse(await body(request));
      return json(await requestCode(input.email));
    }
    if (path === "auth/verify" && method === "POST") {
      const input = schema.verifySchema.parse(await body(request));
      await verifyCode(input.challengeId, input.code);
      return json(
        await transaction(async (db) => {
          const user = await currentAccount(db);
          return { state: await snapshot(db, user!) };
        }),
      );
    }
    if (path === "auth/logout" && method === "POST") {
      await signOut();
      return json({ ok: true });
    }
    const input = method === "GET" ? {} : await body(request);
    if (method !== "GET")
      await rateLimit(
        `write:${hash(request.headers.get("cookie") ?? "anonymous")}`,
        360,
        60,
      );
    const response = await transaction(async (db) => {
      let user = await currentAccount(
        db,
        path !== "state" && path !== "auth/session",
      );
      if (!user) return json({ state: null, authenticated: false });
      if (method !== "GET") {
        await lock(db, `account:${user.id}`);
        user = (
          await db.query<Account>("SELECT * FROM users WHERE id=$1", [user.id])
        ).rows[0];
      }
      if ((path === "state" || path === "auth/session") && method === "GET")
        return json({ state: await snapshot(db, user) });
      if (path === "profile" && method === "POST") {
        const profile = schema.onboardingSchema.parse(input);
        requireCondition(
          !user.handle,
          409,
          "ALREADY_ONBOARDED",
          "This account already has a profile.",
        );
        user = (
          await db.query<Account>(
            "UPDATE users SET name=$2,handle=$3,bio=$4,topics=$5 WHERE id=$1 RETURNING *",
            [
              user.id,
              profile.name,
              profile.handle,
              profile.bio ?? "Learning in public.",
              profile.topics,
            ],
          )
        ).rows[0];
        return json({ state: await snapshot(db, user) });
      }
      requireOnboarded(user);
      const finish = async (result: unknown = null) =>
        json({ result, state: await snapshot(db, user!) });
      if (path === "profile" && method === "PATCH") {
        const profile = schema.profileSchema.parse(input);
        user = (
          await db.query<Account>(
            "UPDATE users SET name=coalesce($2,name),bio=coalesce($3,bio),topics=coalesce($4,topics) WHERE id=$1 RETURNING *",
            [
              user.id,
              profile.name ?? null,
              profile.bio ?? null,
              profile.topics ?? null,
            ],
          )
        ).rows[0];
        return finish();
      }
      if (path === "profile" && method === "GET")
        return json({ user: (await snapshot(db, user)).user });
      if (path === "feed" && method === "GET")
        return json({ feed: await ensureDailyFeed(db, user) });
      if (path === "session/plan" && method === "PUT") {
        const feed = await ensureDailyFeed(db, user);
        requireCondition(feed, 409, "NO_FEED", "Set up your profile first.");
        await intentional.setPlan(
          db,
          user,
          dayFor(user),
          feed,
          await loadPosts(db, user),
          input,
        );
        return finish();
      }
      if (path === "session/heartbeat" && method === "POST") {
        await intentional.tick(db, user, dayFor(user), input);
        return json({ result: null, patch: await trackingSnapshot(db, user, false) });
      }
      if (
        ["session/pause", "session/resume", "session/finish", "session/reset"].includes(path) &&
        method === "POST"
      ) {
        await intentional.sessionAction(
          db,
          user,
          dayFor(user),
          path.split("/")[1] as "pause" | "resume" | "finish" | "reset",
          input,
        );
        return finish();
      }
      if (path === "feed/complete" && method === "POST") {
        await content.completeFeed(db, user);
        return finish();
      }
      if (path === "feed/next-day" && method === "POST") {
        user = await content.advanceDay(db, user);
        return finish();
      }
      if (path === "demo/reset" && method === "POST") {
        user = await content.resetPersonalDemo(db, user);
        return finish();
      }
      if (path === "posts" && method === "POST") {
        const draft = schema.draftSchema.parse(input);
        const id = await content.createPost(
          db,
          user,
          {
            ...draft,
            media:
              draft.media?.kind === "poll"
                ? {
                    kind: "poll",
                    options: draft.media.options.map((o) => ({
                      ...o,
                      votes: 0,
                    })),
                  }
                : draft.media,
          },
          request.headers.get("idempotency-key"),
        );
        after(() => inspectPublishedPost(user!, id));
        return finish({ id });
      }
      if (
        (path === "posts" ||
          path === "explore" ||
          path === "saved" ||
          path === "following" ||
          path === "studio") &&
        method === "GET"
      ) {
        const state = await snapshot(db, user);
        let posts =
          path === "studio"
            ? state.posts
            : state.posts.filter(
                (p) =>
                  p.status === "screened" && p.quality?.outcome === "allow",
              );
        if (path === "saved")
          posts = posts.filter((p) => state.saved.includes(p.id));
        if (path === "following")
          posts = posts.filter((p) => state.following.includes(p.authorHandle));
        if (path === "studio")
          posts = posts.filter((p) => p.authorHandle === user!.handle);
        if (url.searchParams.has("topic"))
          posts = posts.filter(
            (p) => p.topic === url.searchParams.get("topic"),
          );
        if (url.searchParams.has("type"))
          posts = posts.filter((p) => p.type === url.searchParams.get("type"));
        const q = url.searchParams.get("q")?.trim().toLowerCase();
        if (q)
          posts = posts.filter((p) =>
            `${p.title} ${p.body}`.toLowerCase().includes(q),
          );
        const cursor = url.searchParams.get("cursor");
        const start = cursor
          ? Math.max(0, posts.findIndex((p) => p.id === cursor) + 1)
          : 0;
        const requested = Number(url.searchParams.get("limit") ?? 30);
        requireCondition(
          Number.isInteger(requested) && requested >= 1 && requested <= 100,
          400,
          "INVALID_LIMIT",
          "Use a limit between 1 and 100.",
        );
        const items = posts.slice(start, start + requested);
        return json({
          items,
          nextCursor:
            start + requested < posts.length ? items.at(-1)?.id : null,
        });
      }
      if (segments[0] === "posts" && segments[1]) {
        const id = segments[1];
        const action = segments[2];
        if (segments.length === 3 && action === "quality" && method === "GET")
          return json(await quality.qualityView(db, user, id));
        if (segments.length === 3 && action === "appeal" && method === "POST") {
          await quality.appeal(db, user, id, input);
          return finish();
        }
        if (
          segments.length === 3 &&
          action === "quality-check" &&
          method === "POST"
        ) {
          await rateLimit(`quality-check:${user.id}`, 6, 600, db);
          await quality.recheck(db, user, id);
          after(() => inspectPublishedPost(user!, id));
          return finish();
        }
        if (segments.length === 2 && method === "PATCH") {
          await quality.revise(db, user, id, input);
          await content.screenPost(db, user, id);
          after(() => inspectPublishedPost(user!, id));
          return finish();
        }
        if (segments.length === 2 && method === "GET")
          return json({ post: (await content.getPost(db, user, id)).post });
        if (segments.length === 2 && method === "DELETE") {
          await content.deletePost(db, user, id);
          return finish();
        }
        if (action === "screen" && method === "POST") {
          await content.screenPost(db, user, id);
          after(() => inspectPublishedPost(user!, id));
          return finish();
        }
        if (action === "read" && method === "POST") {
          await content.recordRead(
            db,
            user,
            id,
            schema.readSchema.parse(input),
          );
          return json({ result: null, patch: await trackingSnapshot(db, user) });
        }
        if (action === "rating" && method === "PUT") {
          const { value, reason, note } = schema.ratingSchema.parse(input);
          return finish(
            await content.ratePost(db, user, id, value, false, {
              reason,
              note,
            }),
          );
        }
        if (action === "later-reflection" && method === "PUT") {
          await content.reflectLater(
            db,
            user,
            id,
            schema.laterSchema.parse(input),
          );
          return finish();
        }
        if (action === "simulate" && method === "POST") {
          const { value } = schema.ratingSchema.parse(input);
          return finish(await content.ratePost(db, user, id, value, true));
        }
        if (action === "save" && method === "PUT") {
          await content.savePost(
            db,
            user,
            id,
            schema.enabledSchema.parse(input).enabled,
          );
          return finish();
        }
        if (
          action === "replies" &&
          segments.length === 3 &&
          method === "POST"
        ) {
          return finish({
            id: await content.addReply(
              db,
              user,
              id,
              schema.replySchema.parse(input).body,
            ),
          });
        }
        if (
          action === "replies" &&
          segments[3] &&
          segments[4] === "helpful" &&
          method === "PUT"
        ) {
          await content.helpfulReply(
            db,
            user,
            id,
            segments[3],
            schema.enabledSchema.parse(input).enabled,
          );
          return finish();
        }
        if (action === "vote" && method === "PUT") {
          await content.vote(
            db,
            user,
            id,
            schema.voteSchema.parse(input).option,
          );
          return finish();
        }
        if (action === "report" && method === "POST") {
          const data = schema.reportSchema.parse(input);
          await content.report(db, user, id, data.reason, data.detail);
          return finish();
        }
        if (action === "insights" && method === "GET") {
          const post = await content.getPost(db, user, id);
          requireCondition(
            post.authorId === user.id || user.role === "admin",
            403,
            "FORBIDDEN",
            "Creator insights belong to the author.",
          );
          return json({ post: post.post });
        }
      }
      if (segments[0] === "users" && segments[1]) {
        if (segments[2] === "follow" && method === "PUT") {
          await content.follow(
            db,
            user,
            segments[1],
            schema.enabledSchema.parse(input).enabled,
          );
          return finish();
        }
        if (segments.length === 2 && method === "GET") {
          const state = await snapshot(db, user);
          const author = state.authors.find((a) => a.handle === segments[1]);
          requireCondition(author, 404, "NOT_FOUND", "Profile not found.");
          return json({
            author,
            posts: state.posts.filter((p) => p.authorHandle === author.handle),
          });
        }
      }
      if (path === "circles" && method === "GET")
        return json({
          items: (
            await db.query(
              "SELECT c.*,count(m.user_id)::int AS members FROM circles c LEFT JOIN circle_members m ON m.circle_id=c.id GROUP BY c.id ORDER BY c.name",
            )
          ).rows,
        });
      if (segments[0] === "circles" && segments[1]) {
        if (segments[2] === "membership" && method === "PUT") {
          await content.joinCircle(
            db,
            user,
            segments[1],
            schema.enabledSchema.parse(input).enabled,
          );
          return finish();
        }
        if (segments.length === 2 && method === "GET") {
          const circle = (
            await db.query<{
              id: string;
              name: string;
              topic: string;
              description: string;
            }>("SELECT * FROM circles WHERE id=$1", [segments[1]])
          ).rows[0];
          requireCondition(circle, 404, "NOT_FOUND", "Circle not found.");
          return json({
            circle,
            posts: (await snapshot(db, user)).posts.filter(
              (p) =>
                p.topic === circle.topic &&
                p.status === "screened" &&
                p.quality?.outcome === "allow",
            ),
          });
        }
      }
      if (path === "activity/seen" && method === "PUT") {
        user = (
          await db.query<Account>(
            "UPDATE users SET activity_seen_at=now() WHERE id=$1 RETURNING *",
            [user.id],
          )
        ).rows[0];
        return finish();
      }
      if (
        (path === "wellbeing" || path === "rewards" || path === "activity") &&
        method === "GET"
      ) {
        const state = await snapshot(db, user);
        if (path === "wellbeing")
          return json({
            history: state.history,
            reads: state.reads,
            date: dayFor(user),
          });
        if (path === "rewards")
          return json({
            ledger: state.ledger,
            quota: await content.quota(db, user),
          });
        return json({
          posts: state.posts.filter((p) => p.authorHandle === user!.handle),
          ledger: state.ledger,
          seenAt: state.activitySeenAt,
        });
      }
      if (segments[0] === "admin") {
        requireAdmin(user);
        if (
          segments[1] === "quality" &&
          segments[2] &&
          segments.length === 3 &&
          method === "PATCH"
        ) {
          await quality.review(db, user, segments[2], input);
          return finish();
        }
        if (path === "admin/config" && method === "GET")
          return json({ config: await configFor(db) });
        if (path === "admin/config" && method === "PATCH") {
          await content.updateConfig(
            db,
            user,
            schema.configSchema.parse(input),
          );
          return finish();
        }
        if (segments[1] === "posts" && segments[2] && method === "PATCH") {
          const data = schema.moderationSchema.parse(input);
          await content.moderate(
            db,
            user,
            segments[2],
            data.action,
            data.reason,
          );
          return finish();
        }
        if (path === "admin/reports" && method === "GET")
          return json({
            items: (
              await db.query(
                "SELECT post_id,reason,detail,status,created_at FROM reports WHERE status='open' ORDER BY created_at LIMIT 100",
              )
            ).rows,
          });
        if (path === "admin/audit" && method === "GET")
          return json({
            items: (
              await db.query(
                "SELECT id,actor_id,action,target,detail,created_at FROM audit_log ORDER BY created_at DESC LIMIT 100",
              )
            ).rows,
          });
        if (path === "admin/health" && method === "GET")
          return json(
            (
              await db.query(
                "SELECT (SELECT count(*) FROM users WHERE NOT is_seed)::int users,(SELECT count(*) FROM posts)::int posts,(SELECT count(*) FROM reports WHERE status='open')::int open_reports,(SELECT count(*) FROM posts WHERE status='held')::int held_posts",
              )
            ).rows[0],
          );
      }
      if (segments[0] === "media" && segments[1] && method === "GET") {
        requireCondition(
          /^[0-9a-f-]{36}$/.test(segments[1]),
          404,
          "NOT_FOUND",
          "Image not found.",
        );
        const asset = (
          await db.query<{ data: Buffer; content_type: string }>(
            `SELECT a.data,a.content_type FROM media_assets a WHERE a.id=$1 AND (a.owner_id=$2 OR EXISTS(
              SELECT 1 FROM posts p WHERE p.media->>'src'=$3 AND ($4 OR (p.status='screened' AND p.quality_state='allow'))))`,
            [segments[1], user.id, `/api/v1/media/${segments[1]}`, user.role === "admin"],
          )
        ).rows[0];
        requireCondition(asset, 404, "NOT_FOUND", "Image not found.");
        const headers = new Headers({
          "Content-Type": asset.content_type,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": asset.content_type === "video/mp4" ? "private,no-store" : "private,max-age=3600",
        });
        if (asset.content_type === "video/mp4") {
          headers.set("Accept-Ranges", "bytes");
          const range = request.headers.get("range");
          const size = asset.data.length;
          if (range) {
            const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
            const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
            const end = match?.[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
            if (!match || !Number.isSafeInteger(start) || start >= size || end < start) {
              headers.set("Content-Range", `bytes */${size}`);
              return new NextResponse(null, { status: 416, headers });
            }
            headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
            headers.set("Content-Length", String(end - start + 1));
            return new NextResponse(new Uint8Array(asset.data.subarray(start, end + 1)), { status: 206, headers });
          }
          headers.set("Content-Length", String(size));
        }
        return new NextResponse(new Uint8Array(asset.data), { headers });
      }
      content.notFound();
    });
    response.headers.set("X-Request-Id", requestId);
    return response;
  } catch (error) {
    if (error instanceof ZodError)
      return json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.issues.map((i) => i.message).join(" "),
            requestId,
          },
        },
        400,
      );
    if (error instanceof ApiError)
      return json(
        { error: { code: error.code, message: error.message, requestId } },
        error.status,
      );
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "";
    if (code === "23505")
      return json(
        {
          error: {
            code: "CONFLICT",
            message: "That handle or record already exists.",
            requestId,
          },
        },
        409,
      );
    console.error(
      `[${requestId}] API failure:`,
      error instanceof Error ? error.message : "Unknown error",
    );
    const unavailable =
      ["ECONNREFUSED", "ENOTFOUND", "3D000", "42P01", "28P01"].includes(code) ||
      (error instanceof Error && /timeout exceeded when trying to connect|connection.*timeout|connection terminated unexpectedly/i.test(error.message)) ||
      !process.env.DATABASE_URL;
    return json(
      {
        error: {
          code: unavailable ? "DATABASE_UNAVAILABLE" : "INTERNAL_ERROR",
          message: unavailable
            ? "PostgreSQL is unavailable or has not been migrated. See BACKEND.md."
            : "The request could not be completed. Please try again.",
          requestId,
        },
      },
      unavailable ? 503 : 500,
    );
  }
}
