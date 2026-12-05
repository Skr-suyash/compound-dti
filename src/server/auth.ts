import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";
import { database, lock, transaction, type Db } from "./db";
import { ApiError, requireCondition } from "./errors";
import type { TopicId, AvatarTone } from "@/lib/types";

export interface Account {
  id: string;
  email: string | null;
  handle: string | null;
  name: string | null;
  bio: string;
  tone: AvatarTone;
  topics: TopicId[];
  role: "user" | "admin";
  is_seed: boolean;
  joined_at: Date;
  activity_seen_at: Date;
  demo_date: string | Date | null;
}

const COOKIE = "compound_session";
const SESSION_SECONDS = 30 * 86400;
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const demoEnabled = () =>
  process.env.ENABLE_DEMO_TOOLS === "true" &&
  process.env.NODE_ENV !== "production";
const devOtpEnabled = () =>
  process.env.ALLOW_DEV_OTP === "true" && process.env.NODE_ENV !== "production";

function secret() {
  const value = process.env.AUTH_SECRET;
  requireCondition(
    value && value.length >= 32 && !value.startsWith("replace-"),
    503,
    "AUTH_NOT_CONFIGURED",
    "Set AUTH_SECRET to a random string of at least 32 characters.",
  );
  return value;
}

function codeHash(id: string, code: string) {
  return createHmac("sha256", secret()).update(`${id}:${code}`).digest("hex");
}

function base64Url(base64: string) {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function rateLimit(key: string, limit: number, seconds: number, db?: Db) {
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const { rows } = await (db ?? database()).query<{ hits: number }>(
    "INSERT INTO rate_limits(key,bucket,expires_at) VALUES($1,$2,now()+make_interval(secs=>$3)) ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits",
    [key, bucket, seconds],
  );
  requireCondition(
    rows[0].hits <= limit,
    429,
    "RATE_LIMITED",
    "Too many requests. Please try again later.",
  );
}

export async function currentAccount(db: Db, required = true) {
  const token = (await cookies()).get(COOKIE)?.value;
  const user = token
    ? (
        await db.query<Account>(
          "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()",
          [hash(token)],
        )
      ).rows[0]
    : undefined;
  if (required && !user)
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return user ?? null;
}

export function requireOnboarded(user: Account) {
  requireCondition(
    user.handle && user.name,
    403,
    "ONBOARDING_REQUIRED",
    "Complete your profile first.",
  );
}
export function requireAdmin(user: Account) {
  requireCondition(
    user.role === "admin",
    403,
    "FORBIDDEN",
    "Administrator access is required.",
  );
}

async function setSession(userId: string) {
  const token = base64Url(randomBytes(32).toString("base64"));
  await database().query(
    "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 days')",
    [hash(token), userId],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function requestCode(email: string) {
  secret();
  requireCondition(
    process.env.SMTP_URL || devOtpEnabled(),
    503,
    "MAIL_NOT_CONFIGURED",
    "Configure SMTP_URL, or enable ALLOW_DEV_OTP for local development.",
  );
  await rateLimit(`otp:${hash(email)}`, 3, 600);
  const id = randomUUID();
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await transaction(async (db) => {
    await lock(db, `otp:${email}`);
    await db.query(
      "UPDATE auth_challenges SET consumed_at=now() WHERE email=$1 AND consumed_at IS NULL",
      [email],
    );
    await db.query(
      "INSERT INTO auth_challenges(id,email,code_hash,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",
      [id, email, codeHash(id, code)],
    );
  });
  if (process.env.SMTP_URL) {
    try {
      await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
        from: process.env.MAIL_FROM ?? "Compound <noreply@localhost>",
        to: email,
        subject: "Your Compound sign-in code",
        text: `Your sign-in code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
      });
    } catch {
      await database().query(
        "UPDATE auth_challenges SET consumed_at=now() WHERE id=$1",
        [id],
      );
      throw new ApiError(
        503,
        "MAIL_UNAVAILABLE",
        "The sign-in email could not be sent. Try again shortly.",
      );
    }
  }
  return {
    challengeId: id,
    expiresIn: 600,
    ...(devOtpEnabled() && !process.env.SMTP_URL
      ? { developmentCode: code }
      : {}),
  };
}

export async function verifyCode(id: string, code: string) {
  const userId = await transaction(async (db) => {
    const challenge = (
      await db.query<{
        email: string;
        code_hash: string;
        attempts: number;
        expires_at: Date;
        consumed_at: Date | null;
      }>("SELECT * FROM auth_challenges WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    if (
      !challenge ||
      challenge.consumed_at ||
      challenge.expires_at.getTime() < Date.now() ||
      challenge.attempts >= 5
    )
      return null;
    await db.query(
      "UPDATE auth_challenges SET attempts=attempts+1 WHERE id=$1",
      [id],
    );
    if (
      !timingSafeEqual(
        Buffer.from(challenge.code_hash, "hex"),
        Buffer.from(codeHash(id, code), "hex"),
      )
    )
      return null;
    await db.query("UPDATE auth_challenges SET consumed_at=now() WHERE id=$1", [
      id,
    ]);
    const admins = (process.env.ADMIN_EMAILS ?? "")
      .toLowerCase()
      .split(",")
      .map((s) => s.trim());
    const result = await db.query<{ id: string }>(
      "INSERT INTO users(id,email,role) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET email=EXCLUDED.email RETURNING id",
      [
        randomUUID(),
        challenge.email,
        admins.includes(challenge.email) ? "admin" : "user",
      ],
    );
    return result.rows[0].id;
  });
  requireCondition(
    userId,
    400,
    "INVALID_CODE",
    "The code is incorrect, expired, or already used. Request a new code if needed.",
  );
  await setSession(userId);
}

export async function signOut(all = false) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) {
    if (all)
      await database().query(
        "DELETE FROM sessions WHERE user_id=(SELECT user_id FROM sessions WHERE token_hash=$1)",
        [hash(token)],
      );
    else
      await database().query("DELETE FROM sessions WHERE token_hash=$1", [
        hash(token),
      ]);
  }
  (await cookies()).delete(COOKIE);
}

function googleConfig() {
  requireCondition(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.APP_URL,
    503,
    "GOOGLE_NOT_CONFIGURED",
    "Google sign-in is not configured. Use an email code instead.",
  );
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: `${process.env.APP_URL.replace(/\/$/, "")}/api/v1/auth/google/callback`,
  };
}

export async function googleStart() {
  const config = googleConfig();
  const state = base64Url(randomBytes(32).toString("base64"));
  const verifier = base64Url(randomBytes(48).toString("base64"));
  await database().query(
    "INSERT INTO oauth_states(state_hash,verifier,expires_at) VALUES($1,$2,now()+interval '10 minutes')",
    [hash(state), verifier],
  );
  (await cookies()).set("compound_oauth", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/api/v1/auth/google",
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: base64Url(createHash("sha256").update(verifier).digest("base64")),
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export async function googleCallback(url: URL) {
  const config = googleConfig();
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  requireCondition(
    state && code && (await cookies()).get("compound_oauth")?.value === state,
    400,
    "INVALID_OAUTH_STATE",
    "Google sign-in expired. Try again.",
  );
  const stored = (
    await database().query<{ verifier: string }>(
      "DELETE FROM oauth_states WHERE state_hash=$1 AND expires_at>now() RETURNING verifier",
      [hash(state)],
    )
  ).rows[0];
  requireCondition(
    stored,
    400,
    "INVALID_OAUTH_STATE",
    "Google sign-in expired. Try again.",
  );
  (await cookies()).delete("compound_oauth");
  const tokens = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: stored.verifier,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10000),
  });
  requireCondition(
    tokens.ok,
    400,
    "GOOGLE_SIGN_IN_FAILED",
    "Google sign-in could not be completed.",
  );
  const token = (await tokens.json()) as { access_token: string };
  const identity = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: `Bearer ${token.access_token}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  requireCondition(
    identity.ok,
    400,
    "GOOGLE_SIGN_IN_FAILED",
    "Google identity could not be verified.",
  );
  const info = (await identity.json()) as {
    sub: string;
    email: string;
    email_verified: boolean;
  };
  requireCondition(
    info.email_verified && info.email && info.sub,
    400,
    "UNVERIFIED_EMAIL",
    "Google must supply a verified email address.",
  );
  const email = info.email.toLowerCase();
  const admin = (process.env.ADMIN_EMAILS ?? "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .includes(email);
  const row = (
    await database().query<{ id: string; handle: string | null }>(
      "INSERT INTO users(id,email,google_id,role) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO UPDATE SET google_id=EXCLUDED.google_id RETURNING id,handle",
      [randomUUID(), email, info.sub, admin ? "admin" : "user"],
    )
  ).rows[0];
  await setSession(row.id);
  return row.handle ? "/feed" : "/onboarding";
}
