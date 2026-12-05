import { z } from "zod";

export const topic = z.enum([
  "life",
  "arts",
  "coding",
  "careers",
  "design",
  "science",
  "finance",
]);
const topics = z
  .array(topic)
  .min(1)
  .max(4)
  .refine((v) => new Set(v).size === v.length, "Topics must be unique.");
const text = (max: number) => z.string().trim().min(1).max(max);
export const emailSchema = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((s) => s.toLowerCase()),
  })
  .strict();
export const verifySchema = z
  .object({ challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) })
  .strict();
export const onboardingSchema = z
  .object({
    name: text(80).min(2),
    handle: z.string().regex(/^[a-z0-9_]{3,20}$/),
    topics,
    bio: z.string().trim().max(160).optional(),
    adult: z.literal(true),
  })
  .strict();
export const profileSchema = onboardingSchema
  .pick({ name: true, topics: true, bio: true })
  .partial();
const scene = z
  .object({
    kicker: z.string().max(120).optional(),
    text: text(400),
    sub: z.string().max(600).optional(),
    visual: z
      .enum([
        "lever",
        "bars",
        "curves",
        "swatches",
        "waves",
        "checklist",
        "steps",
        "none",
      ])
      .optional(),
  })
  .strict();
const media = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("clip"),
    src: z.string().max(6000000),
    duration: z.number().positive().max(180).optional(),
  }).strict(),
  z
    .object({
      kind: z.literal("youtube"),
      id: z.string().regex(/^[\w-]{11}$/),
      channel: text(160),
      title: text(300),
      short: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("image"),
      src: z.string().max(6000000),
      alt: text(1000),
    })
    .strict(),
  z
    .object({
      kind: z.literal("spark"),
      scenes: z.array(scene).min(2).max(12),
      theme: z.enum(["ink", "value", "ember", "ochre", "slate"]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("poll"),
      options: z
        .array(
          z
            .object({
              label: text(200),
              votes: z.number().int().min(0).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(6),
    })
    .strict(),
]);
export const draftSchema = z
  .object({
    type: z.enum(["text", "link", "video", "image", "spark", "note"]),
    topic,
    title: text(120),
    body: text(100000),
    url: z.url().max(2048).optional(),
    media: media.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    const words = d.body.split(/\s+/).length;
    if (d.type !== "note" && d.title.length < 5)
      issue("Title must have at least 5 characters.");
    if (d.type === "text" && words < 80)
      issue("Articles need at least 80 words.");
    if (
      d.type === "link" &&
      (!d.url || !/^https?:\/\//.test(d.url) || words < 20)
    )
      issue("Links need an HTTP(S) URL and a 20 word explanation.");
    if (d.type === "video" && ((!d.media || !["youtube", "clip"].includes(d.media.kind)) || words < 20))
      issue("Videos need an MP4 or a YouTube link and a 20 word explanation.");
    if (d.type === "image" && (d.media?.kind !== "image" || words < 10))
      issue("Images need alt text and a 10 word caption.");
    if (d.type === "spark" && (d.media?.kind !== "spark" || words < 5))
      issue("Sparks need at least two slides and a caption.");
    if (
      d.type === "note" &&
      (d.body.length > 500 ||
        d.body.length < (d.media?.kind === "poll" ? 10 : 20))
    )
      issue("Notes must be 20–500 characters; poll questions may start at 10.");
    const expected = { video: "youtube", image: "image", spark: "spark" }[
      d.type as "video" | "image" | "spark"
    ];
    if (expected && d.media?.kind !== expected && !(d.type === "video" && d.media?.kind === "clip"))
      issue("Media does not match the post format.");
    if ((d.type === "text" || d.type === "link") && d.media)
      issue("Articles and links cannot attach this media.");
    if (
      d.type === "note" &&
      d.media &&
      !["image", "poll"].includes(d.media.kind)
    )
      issue("Notes can attach an image or poll.");
    if (
      d.media?.kind === "poll" &&
      new Set(d.media.options.map((o) => o.label.toLowerCase())).size !==
        d.media.options.length
    )
      issue("Poll options must be distinct.");
  });
export const ratingSchema = z
  .object({
    value: z.union([z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]),
    reason: z
      .enum([
        "understood",
        "laughed",
        "connected",
        "useful",
        "misleading",
        "repetitive",
        "not_relevant",
        "other",
      ])
      .nullable()
      .optional(),
    note: z.string().trim().max(600).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const positive = ["understood", "laughed", "connected", "useful"];
    if (
      data.reason &&
      data.reason !== "other" &&
      data.value >= 1 !== positive.includes(data.reason)
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose a reason that matches your reflection.",
      });
  });
export const laterSchema = z
  .object({
    value: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
    note: z.string().trim().max(600).default(""),
  })
  .strict();
export const enabledSchema = z.object({ enabled: z.boolean() }).strict();
export const readSchema = z
  .object({
    seconds: z.number().int().min(0).max(60).optional(),
    skipped: z.boolean().optional(),
    watched: z.boolean().optional(),
  })
  .strict();
export const replySchema = z.object({ body: text(5000) }).strict();
export const voteSchema = z
  .object({ option: z.number().int().min(0).max(5) })
  .strict();
export const reportSchema = z
  .object({
    reason: z
      .enum([
        "clickbait",
        "misinformation",
        "harassment",
        "spam",
        "unsafe",
        "other",
      ])
      .default("other"),
    detail: z.string().trim().max(2000).default(""),
  })
  .strict();
export const moderationSchema = z
  .object({
    action: z.enum(["approve", "remove", "restore"]),
    reason: text(2000).default("Reviewed by the Compound team."),
  })
  .strict();
export const configSchema = z
  .object({
    feedSize: z.number().int().min(4).max(40),
    discoveryShare: z.number().min(0.1).max(0.6),
    quorum: z.number().int().min(5).max(100),
    promoteBar: z.number().min(0.4).max(0.95),
    junkBar: z.number().min(0.05).max(0.6),
    dailyQuota: z.number().int().min(1).max(20),
  })
  .partial()
  .strict();
