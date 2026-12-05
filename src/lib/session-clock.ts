let flush: () => Promise<void> = async () => {};
export function registerSessionFlush(callback: () => Promise<void>) {
  flush = callback;
  return () => {
    flush = async () => {};
  };
}
export const flushSessionClock = () => flush();
export const SESSION_ACTIVITY_EVENT = "compound:session-activity";

/** Browser time is independent of database acknowledgments. */
class LocalSessionClock {
  private seconds: number;
  private listeners = new Set<() => void>();
  private readonly serverSeconds: number;
  private paused = false;

  get isPaused() { return this.paused; }
  pause() { this.paused = true; }
  resume() { this.paused = false; }

  reset() {
    this.seconds = 0;
    try { localStorage.setItem(this.key, "0"); } catch {}
    this.changed();
  }

  constructor(private key: string, initialSeconds: number) {
    this.serverSeconds = Math.max(0, Math.floor(initialSeconds));
    this.seconds = this.readSaved() ?? this.serverSeconds;
  }

  private readSaved() {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(this.key);
      if (raw === null) return null;
      const value = Number(raw);
      return Number.isInteger(value) && value >= 0 && value <= 86400 ? value : null;
    } catch { return null; }
  }

  private changed = () => {
    for (const listener of this.listeners) listener();
  };

  private storageChanged = (event: StorageEvent) => {
    if (event.key !== this.key) return;
    const saved = this.readSaved();
    if (saved !== null && saved > this.seconds) {
      this.seconds = saved;
      this.changed();
    }
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      const saved = this.readSaved();
      if (saved !== null) this.seconds = Math.max(this.seconds, saved);
      window.addEventListener("storage", this.storageChanged);
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) window.removeEventListener("storage", this.storageChanged);
    };
  };

  getSnapshot = () => this.seconds;
  getServerSnapshot = () => this.serverSeconds;

  advance(seconds: number) {
    if (this.paused || seconds <= 0) return;
    this.seconds = Math.min(86400, this.seconds + Math.floor(seconds));
    try { localStorage.setItem(this.key, String(this.seconds)); } catch {}
    this.changed();
  }
}

const localClocks = new Map<string, LocalSessionClock>();
export function localSessionClock(account: string, sessionId: string, initialSeconds = 0) {
  const key = `compound:session-time:${account}:${sessionId}`;
  let clock = localClocks.get(key);
  if (!clock) {
    clock = new LocalSessionClock(key, initialSeconds);
    localClocks.set(key, clock);
  }
  return clock;
}

export const emptyClockSubscribe = () => () => {};
export const emptyClockSnapshot = () => 0;
