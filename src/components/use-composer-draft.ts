"use client";
import { useEffect, useRef, useState } from "react";
import {
  readComposerDraft,
  saveComposerDraft,
  removeComposerDraft,
  type ComposerDraftState,
  type StoredComposerDraft,
} from "@/lib/composer-drafts";

export function useComposerDraft(owner: string, state: ComposerDraftState) {
  const key = `composer:${owner}`,
    [ready, setReady] = useState(false),
    [recovery, setRecovery] = useState<StoredComposerDraft | null>(null),
    [saved, setSaved] = useState<string | null>(null),
    [savedAt, setSavedAt] = useState<number | null>(null),
    [error, setError] = useState<string | null>(null);
  const paused = useRef(false),
    hasDraft = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serialized = JSON.stringify(state),
    substantial = Boolean(
      state.title.trim() ||
      state.body.trim() ||
      state.url.trim() ||
      state.image ||
      state.pollOptions.some((option) => option.trim()) ||
      state.scenes.some((scene) => scene.text.trim()),
    );
  useEffect(() => {
    let stopped = false;
    readComposerDraft(key)
      .then((d) => {
        if (!stopped) {
          setRecovery(d);
          setReady(true);
        }
      })
      .catch(() => {
        if (!stopped) {
          setError(
            "Draft recovery is unavailable on this device. Keep this page open until your post is saved.",
          );
          setReady(true);
        }
      });
    return () => {
      stopped = true;
    };
  }, [key]);
  useEffect(() => {
    if (!ready || recovery || paused.current || serialized === saved) return;
    if (!substantial && !hasDraft.current) return;
    let stopped = false;
    const persist = () => {
      if (paused.current) return;
      if (!substantial) {
        removeComposerDraft(key)
          .then(() => {
            hasDraft.current = false;
            if (!stopped) {
              setSaved(null);
              setSavedAt(null);
            }
          })
          .catch(() => {
            if (!stopped)
              setError(
                "The old draft could not be removed from this device yet.",
              );
          });
        return;
      }
      hasDraft.current = true;
      saveComposerDraft(key, JSON.parse(serialized))
        .then((record) => {
          hasDraft.current = true;
          if (!stopped) {
            setSaved(serialized);
            setSavedAt(record.savedAt);
            setError(null);
          }
        })
        .catch(() => {
          if (!stopped)
            setError(
              "Your latest changes could not be saved on this device. They remain in this editor.",
            );
        });
    };
    timer.current = setTimeout(persist, 350);
    const flush = () => {
      if (document.visibilityState === "hidden") {
        if (timer.current) clearTimeout(timer.current);
        persist();
      }
    };
    const leaving = () => {
      if (timer.current) clearTimeout(timer.current);
      persist();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", leaving);
    return () => {
      stopped = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", leaving);
    };
  }, [key, ready, recovery, serialized, saved, substantial]);
  async function discard() {
    try {
      await removeComposerDraft(key);
      hasDraft.current = false;
      setRecovery(null);
      setSaved(null);
      setSavedAt(null);
      setError(null);
    } catch {
      setError(
        "The saved draft could not be removed. You can restore it and try again.",
      );
    }
  }
  function restored() {
    if (recovery) {
      hasDraft.current = true;
      setSaved(JSON.stringify(recovery.state));
      setSavedAt(recovery.savedAt);
    }
    setRecovery(null);
    setError(null);
  }
  async function clear() {
    paused.current = true;
    if (timer.current) clearTimeout(timer.current);
    await removeComposerDraft(key);
    hasDraft.current = false;
    setSaved(null);
    setSavedAt(null);
    setRecovery(null);
  }
  return {
    ready,
    recovery,
    restored,
    discard,
    clear,
    error,
    savedAt,
    saving: ready && !recovery && substantial && serialized !== saved,
  };
}
