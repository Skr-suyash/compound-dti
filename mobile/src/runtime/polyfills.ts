// Runtime pieces the shared server and client code expect from Node/browsers.
import "react-native-url-polyfill/auto";
import { Buffer } from "buffer";
import AsyncStorage from "@react-native-async-storage/async-storage";

const g = globalThis as Record<string, any>;

g.Buffer = g.Buffer ?? Buffer;

const proc = (g.process = g.process ?? {});
proc.env = proc.env ?? {};
proc.version = proc.version ?? "v20.0.0";
proc.versions = proc.versions ?? { node: "20.0.0" };
proc.platform = proc.platform ?? "android";
proc.nextTick =
  proc.nextTick ??
  ((fn: (...a: unknown[]) => void, ...args: unknown[]) => queueMicrotask(() => fn(...args)));
proc.emitWarning = proc.emitWarning ?? (() => {});
proc.cwd = proc.cwd ?? (() => "/app");

if (typeof g.TextDecoder === "undefined") {
  g.TextDecoder = class {
    decode(input?: ArrayBuffer | ArrayBufferView) {
      if (!input) return "";
      const view = ArrayBuffer.isView(input)
        ? Buffer.from(input.buffer as ArrayBuffer, input.byteOffset, input.byteLength)
        : Buffer.from(input);
      return view.toString("utf8");
    }
  };
}

if (typeof AbortSignal !== "undefined" && typeof (AbortSignal as any).timeout !== "function") {
  (AbortSignal as any).timeout = (ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error("The operation timed out.")), ms);
    return controller.signal;
  };
}
if (typeof AbortSignal !== "undefined" && typeof (AbortSignal as any).any !== "function") {
  (AbortSignal as any).any = (signals: AbortSignal[]) => {
    const controller = new AbortController();
    for (const s of signals) {
      if (s.aborted) { controller.abort(s.reason); break; }
      s.addEventListener?.("abort", () => controller.abort(s.reason));
    }
    return controller.signal;
  };
}

// Node timers have ref()/unref(); React Native's setTimeout returns a number. pg and pg-pool call
// unref() on their timers, so give numeric handles no-op versions.
/* eslint-disable no-extend-native -- deliberate: Node timer API on RN's numeric timer handles */
for (const key of ["ref", "unref"] as const) {
  if (typeof (Number.prototype as any)[key] !== "function")
    Object.defineProperty(Number.prototype, key, { value: function (this: number) { return this; }, writable: true, configurable: true });
}
if (typeof (Number.prototype as any).hasRef !== "function")
  Object.defineProperty(Number.prototype, "hasRef", { value: () => false, writable: true, configurable: true });
/* eslint-enable no-extend-native */

if (typeof g.structuredClone !== "function") {
  g.structuredClone = (value: unknown) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
}

// window event hooks used by shared browser code are no-ops on the phone.
// React Native defines global.window as read-only, so only define what is missing.
function define(target: any, key: string, value: unknown) {
  if (target[key] !== undefined) return;
  try {
    Object.defineProperty(target, key, { value, writable: true, configurable: true });
  } catch {}
}
define(g, "window", g);
define(g.window, "addEventListener", () => {});
define(g.window, "removeEventListener", () => {});

// Synchronous localStorage, mirrored to AsyncStorage and preloaded at startup.
const PREFIX = "ls:";
const memory = new Map<string, string>();
define(g, "localStorage", {
  getItem: (k: string) => (memory.has(k) ? memory.get(k)! : null),
  setItem: (k: string, v: string) => {
    memory.set(k, String(v));
    AsyncStorage.setItem(PREFIX + k, String(v)).catch(() => {});
  },
  removeItem: (k: string) => {
    memory.delete(k);
    AsyncStorage.removeItem(PREFIX + k).catch(() => {});
  },
  clear: () => memory.clear(),
  key: (i: number) => Array.from(memory.keys())[i] ?? null,
  get length() {
    return memory.size;
  },
});

export async function preloadLocalStorage() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) if (v != null) memory.set(k.slice(PREFIX.length), v);
  } catch {}
}

// Web Crypto (randomUUID, getRandomValues, subtle) for shared client code.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const webcrypto = require("../../shims/crypto").webcrypto;
if (!g.crypto) g.crypto = webcrypto;
else {
  define(g.crypto, "randomUUID", webcrypto.randomUUID);
  define(g.crypto, "getRandomValues", webcrypto.getRandomValues);
  define(g.crypto, "subtle", webcrypto.subtle);
}
