"use client";

import {
  Award,
  Bell,
  Compass,
  HeartPulse,
  LayoutDashboard,
  PenLine,
  Settings,
  Shield,
  Sunrise,
  UserRound,
  ScanLine,
  CircleDot,
  Bookmark,
  ArrowUpRight,
  Menu,
  Presentation,
  Clapperboard,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { activityFor, useHydrated, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Logo } from "./brand";
import { ThemeToggle } from "./theme-toggle";
import { Toaster } from "./toast";
import { SessionBar } from "./intentional-session";
import { Avatar } from "./ui";

const CLIPS = { href: "/clips", label: "Clips", Icon: Clapperboard };

const NAV = [
  { href: "/feed", label: "Your space", Icon: Sunrise },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/circles", label: "Circles", Icon: CircleDot },
  { href: "/activity", label: "Activity", Icon: Bell },
  CLIPS,
];
const NAV_SECONDARY = [
  { href: "/demo", label: "Guided demo", Icon: Presentation },
  { href: "/studio", label: "Studio", Icon: LayoutDashboard },
  { href: "/wellbeing", label: "Time well spent", Icon: HeartPulse },
  { href: "/rewards", label: "Merit & Cred", Icon: Award },
  { href: "/lens", label: "Compound Lens", Icon: ScanLine },
  { href: "/admin", label: "Moderation", Icon: Shield },
  { href: "/settings", label: "Settings", Icon: Settings },
];

function DayProgress() {
  const session = useStore((s) => s.session);
  return (
    <Link
      href={session?.status === "ended" ? "/session" : "/feed"}
      className="block rounded-2xl bg-value-soft/55 p-4"
    >
      <p className="flex items-center justify-between text-[12px] font-semibold text-value">
        A little room to breathe <ArrowUpRight className="h-3.5 w-3.5" />
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-body">
        {!session
          ? "Choose a purpose and some time."
          : session.status === "ended"
            ? "Finished on your terms. Your receipt is saved."
            : `${session.plan.length} posts in your selection. Stop whenever you choose.`}
      </p>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useStore((s) => s.user);
  const ledger = useStore((s) => s.ledger);
  const authenticated = useStore((s) => s.authenticated);
  const ensureFeed = useStore((s) => s.ensureFeed);
  const posts = useStore((s) => s.posts);
  const seenAt = useStore((s) => s.activitySeenAt);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace(authenticated ? "/onboarding" : "/login");
    else ensureFeed();
  }, [hydrated, user, authenticated, router, ensureFeed]);

  if (!hydrated || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-1 w-24 overflow-hidden rounded-full bg-paper-2">
          <div className="h-full w-1/3 animate-[pulse_1s_ease-in-out_infinite] rounded-full bg-value" />
        </div>
      </div>
    );
  }

  const unread = activityFor({ posts, user, ledger }).filter(
    (i) => i.at > seenAt,
  ).length;
  const active = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto border-r border-line bg-card px-4 py-7 lg:flex">
        <Logo href="/feed" className="px-2" />
        <Link
          href="/create"
          className="mt-8 flex h-11 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-medium text-paper transition-colors hover:bg-value-2"
        >
          <PenLine className="h-4 w-4" /> Share something
        </Link>
        <nav
          aria-label="Main navigation"
          className="mt-7 flex flex-col gap-1.5"
        >
          {NAV.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex h-11 items-center gap-3 rounded-xl px-3 text-[14px] transition-colors",
                active(href)
                  ? "bg-value-soft/70 font-semibold text-value"
                  : "text-body hover:bg-paper-2/60 hover:text-ink",
              )}
            >
              <Icon
                className="h-[18px] w-[18px]"
                strokeWidth={active(href) ? 2.2 : 1.8}
              />
              {label}
              {href === "/activity" && unread > 0 && (
                <span className="ml-auto rounded-full bg-value px-1.5 py-px font-mono text-[10.5px] text-on-ink">
                  {unread}
                </span>
              )}
            </Link>
          ))}
          <Link
            href="/saved"
            className={cn(
              "flex h-11 items-center gap-3 rounded-xl px-3 text-[14px]",
              active("/saved")
                ? "bg-value-soft/70 font-semibold text-value"
                : "text-body hover:bg-paper-2",
            )}
          >
            <Bookmark className="h-[18px] w-[18px]" strokeWidth={1.8} /> Saved
            for later
          </Link>
        </nav>
        <p className="mt-7 mb-2 px-3 text-[10px] font-medium tracking-[.12em] text-muted uppercase">
          Your toolkit
        </p>
        <nav aria-label="Your toolkit" className="flex flex-col gap-0.5">
          {NAV_SECONDARY.filter(
            (item) => item.href !== "/admin" || user.role === "admin",
          ).map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex h-8 items-center gap-3 rounded-lg px-3 text-[12px] transition-colors",
                active(href)
                  ? "bg-paper-2 font-medium text-ink"
                  : "text-muted hover:bg-paper-2/60 hover:text-ink",
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.8} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-5 pt-6">
          <DayProgress />
          <div className="flex items-center gap-3 px-1">
            <Link
              href={`/u/${user.handle}`}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <Avatar name={user.name} tone="value" size={36} />
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-medium text-ink">
                  {user.name}
                </span>
                <span className="block truncate font-mono text-[11px] text-muted">
                  @{user.handle}
                </span>
              </span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-card/95 px-4 backdrop-blur-md lg:hidden">
        <Logo href="/feed" />
        <div className="flex items-center gap-1">
          <Link
            href="/activity"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-body hover:bg-paper-2"
            aria-label="Activity"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-value" />
            )}
          </Link>
          <details
            className="relative"
            onKeyDown={(event) => {
              if (event.key === "Escape") event.currentTarget.open = false;
            }}
          >
            <summary
              aria-label="Open navigation menu"
              className="flex h-9 w-9 list-none items-center justify-center rounded-xl text-body hover:bg-paper-2 [&::-webkit-details-marker]:hidden"
            >
              <Menu className="h-[18px] w-[18px]" />
            </summary>
            <nav
              aria-label="More destinations"
              className="absolute top-11 right-0 z-50 max-h-[70vh] w-56 overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-xl"
            >
              {[
                { href: "/saved", label: "Saved for later", Icon: Bookmark },
                ...NAV_SECONDARY.filter(
                  (item) => item.href !== "/admin" || user.role === "admin",
                ),
              ].map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={(event) => {
                    const menu = event.currentTarget.closest("details");
                    if (menu) menu.open = false;
                  }}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] text-body hover:bg-paper-2"
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              ))}
            </nav>
          </details>
          <ThemeToggle />
          <Link href={`/u/${user.handle}`} aria-label="Your profile">
            <Avatar name={user.name} tone="value" size={30} />
          </Link>
        </div>
      </header>

      <main className="min-w-0 pb-28 lg:pb-0">
        <SessionBar />
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-6 items-center">
          {[
            { href: "/feed", label: "Home", Icon: Sunrise },
            NAV[1]!,
            CLIPS,
            { href: "/create", label: "Write", Icon: PenLine },
            { href: "/circles", label: "Circles", Icon: CircleDot },
            { href: `/u/${user.handle}`, label: "You", Icon: UserRound },
          ].map(({ href, label, Icon }) =>
            href === "/create" ? (
              <Link
                key={href}
                href={href}
                className="flex justify-center"
                aria-label="Write a post"
              >
                <span className="-mt-6 flex h-13 w-13 items-center justify-center rounded-2xl bg-ink text-paper shadow-[0_10px_30px_-10px_rgba(15,27,42,0.6)]">
                  <Icon className="h-5 w-5" />
                </span>
              </Link>
            ) : (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex flex-col items-center gap-1 text-[10.5px]",
                  active(href) ? "text-ink" : "text-muted",
                )}
              >
                <Icon
                  className="h-5 w-5"
                  strokeWidth={active(href) ? 2.2 : 1.7}
                />
                {label}
              </Link>
            ),
          )}
        </div>
      </nav>
      <Toaster />
    </div>
  );
}
