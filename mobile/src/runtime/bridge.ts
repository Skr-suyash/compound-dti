// Serves /api/v1/* inside the app by calling the shared server routers directly.
import { Buffer } from "buffer";
import cookieJar from "../../shims/cookie-jar";
import { LocalResponse, LocalHeaders } from "../../shims/local-response";

type Init = { method?: string; headers?: Record<string, string>; body?: unknown; signal?: AbortSignal };

const ORIGIN = "http://compound.local";
const nativeFetch = globalThis.fetch.bind(globalThis);

class LocalRequest {
  url: string;
  method: string;
  headers: LocalHeaders;
  private bytes: Uint8Array | null;
  body: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> } } | null;

  constructor(url: string, init: Init) {
    this.url = url;
    this.method = (init.method ?? "GET").toUpperCase();
    this.headers = new LocalHeaders(init.headers ?? {});
    const raw = init.body;
    this.bytes =
      raw == null
        ? null
        : typeof raw === "string"
          ? new Uint8Array(Buffer.from(raw, "utf8"))
          : raw instanceof Uint8Array
            ? raw
            : new Uint8Array(raw as ArrayBuffer);
    const bytes = this.bytes;
    this.body = bytes
      ? {
          getReader() {
            let sent = false;
            return {
              async read() {
                if (sent) return { done: true };
                sent = true;
                return { done: false, value: bytes };
              },
              async cancel() {},
            };
          },
        }
      : null;
  }
  async text() {
    return this.bytes ? Buffer.from(this.bytes).toString("utf8") : "";
  }
  async json() {
    return JSON.parse(await this.text());
  }
  async arrayBuffer() {
    return this.bytes ? this.bytes.buffer.slice(0) : new ArrayBuffer(0);
  }
}

let ready: Promise<void> | null = null;
export function prepareBridge() {
  ready ??= cookieJar.load();
  return ready;
}

export async function localApi(path: string, init: Init = {}): Promise<LocalResponse> {
  await prepareBridge();
  const url = new URL(path, ORIGIN);
  const segments = url.pathname.replace(/^\/api\/v1\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const request = new LocalRequest(url.href, init) as unknown as Request;
  try {
    if (segments[0] === "lens") {
      // Server modules load lazily so the app opens before the database code is evaluated.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { lensApi } = require("@/server/lens/router");
      return await lensApi(request, segments.slice(1));
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { handleApi } = require("@/server/router");
    return await handleApi(request, segments);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("Local API failure", path, message);
    return LocalResponse.json(
      { error: { code: "LOCAL_FAILURE", message: friendly(message), requestId: "local" } },
      { status: 503 },
    );
  }
}

function friendly(message: string) {
  if (/DATABASE_URL/.test(message)) return "The database is not configured in this build yet.";
  if (/ECONNREFUSED|timeout|connect/i.test(message)) return "Couldn't reach the database. Check your internet connection.";
  return message;
}

// Route the shared client's relative /api/v1 requests to the local router.
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
  if (target.startsWith("/api/v1/") || target.startsWith(`${ORIGIN}/api/v1/`)) {
    const path = target.startsWith("/") ? target : target.slice(ORIGIN.length);
    return localApi(path, init as Init) as unknown as Response;
  }
  return nativeFetch(input as RequestInfo, init);
}) as typeof fetch;
