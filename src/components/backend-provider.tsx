"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useStore } from "@/lib/store";

export function BackendProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const error = useStore((s) => s.syncError);
  const refresh = useStore((s) => s.refresh);
  const clear = useStore((s) => s.clearError);
  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    const focus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", focus);
    return () => document.removeEventListener("visibilitychange", focus);
  }, [refresh]);
  return (
    <>
      {children}
      {error && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-24 z-[100] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-ember/30 bg-card p-4 text-[13px] text-ink shadow-xl"
        >
          <p className="flex-1">{error}</p>
          <button
            className="font-semibold text-value"
            onClick={() => void refresh()}
          >
            Retry
          </button>
          <button onClick={clear} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
    </>
  );
}
