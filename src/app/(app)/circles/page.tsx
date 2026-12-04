"use client";

import Link from "next/link";
import { ArrowUpRight, CircleDot, Plus, Check, Users } from "lucide-react";
import { CIRCLES, topicName } from "@/lib/seed";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const descriptions: Record<string, string> = {
  "common-room":
    "Small joys, funny observations, and the things that made your day.",
  "creative-corner":
    "Sketchbook experiments, weekend projects, and art in progress.",
  "jee-physics":
    "Trade an explanation. Ask the question you were afraid to ask.",
  "dsa-daily": "Small coding wins and better ways to think through a problem.",
  "placement-prep": "Honest experiences and practical help for your next step.",
  "design-crit": "Bring something unfinished. Leave with a new perspective.",
  "first-salary":
    "Real conversations about money, without the overnight-rich promises.",
};

export default function CirclesPage() {
  const joined = useStore((s) => s.circles),
    stats = useStore((s) => s.circleStats);
  return (
    <div className="mx-auto max-w-[1060px] px-4 py-7 sm:px-8 sm:py-10">
      <header className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="mb-3 flex items-center gap-2 text-[11px] font-medium text-value">
            <CircleDot className="h-4 w-4" /> Common ground
          </p>
          <h1 className="font-display text-[34px] leading-[1.1] font-semibold tracking-[-.045em] text-ink sm:text-[44px]">
            Find your kind
            <br className="sm:hidden" /> of people
            <span className="text-value">.</span>
          </h1>
          <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-body">
            A shared interest is a good place to start. Small conversations,
            creative detours, and people who get it.
          </p>
        </div>
        <span className="hidden rounded-full border border-line px-3 py-2 text-[11px] text-muted sm:block">
          {joined.length} joined
        </span>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {CIRCLES.map((circle, i) => {
          const on = joined.includes(circle.id);
          return (
            <article
              key={circle.id}
              className="social-card overflow-hidden rounded-[24px] border border-line bg-card"
            >
              <Link
                href={`/circles/${circle.id}`}
                className={cn(
                  "relative flex h-32 items-center justify-center overflow-hidden",
                  circle.cls,
                )}
                aria-label={`Visit ${circle.name}`}
              >
                <div
                  aria-hidden
                  className="absolute -right-5 -bottom-12 h-40 w-40 rounded-full border-[20px] border-current opacity-[.06]"
                />
                <div
                  aria-hidden
                  className="absolute -top-7 left-3 h-28 w-28 rotate-12 rounded-[32px] border border-current opacity-[.15]"
                />
                <span
                  className={cn(
                    "relative flex h-16 w-16 items-center justify-center rounded-[24px] bg-card/55 font-display text-2xl font-semibold tracking-tight",
                    i % 2 ? "-rotate-6" : "rotate-6",
                  )}
                >
                  {circle.short}
                </span>
                <ArrowUpRight className="absolute top-4 right-4 h-4 w-4" />
              </Link>
              <div className="p-5">
                <p className="text-[10px] font-medium text-muted">
                  {topicName(circle.topic)}
                </p>
                <Link
                  href={`/circles/${circle.id}`}
                  className="mt-1 block font-display text-[20px] font-semibold tracking-tight text-ink hover:underline"
                >
                  {circle.name}
                </Link>
                <p className="mt-2 min-h-14 text-[12px] leading-[1.8] text-body">
                  {descriptions[circle.id]}
                </p>
                <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                  <span className="flex items-center gap-1.5 text-[10px] text-muted">
                    <Users className="h-3.5 w-3.5" />
                    {stats[circle.id]?.members ?? 0}{" "}
                    {stats[circle.id]?.members === 1 ? "member" : "members"}
                  </span>
                  <button
                    onClick={() =>
                      void useStore.getState().toggleCircle(circle.id)
                    }
                    aria-pressed={on}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-3 py-2 text-[11px] font-medium",
                      on ? "bg-value-soft text-value" : "bg-ink text-paper",
                    )}
                  >
                    {on ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    {on ? "Joined" : "Join Circle"}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-7 text-center text-[11px] text-muted">
        No trending scoreboard. Just something in common.
      </p>
    </div>
  );
}
