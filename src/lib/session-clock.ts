let flush: () => Promise<void> = async () => {};
export function registerSessionFlush(callback: () => Promise<void>) {
  flush = callback;
  return () => {
    flush = async () => {};
  };
}
export const flushSessionClock = () => flush();
