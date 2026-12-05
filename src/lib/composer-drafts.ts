import { z } from "zod";

export const composerDraftSchema = z.object({
  kind: z.enum(["note", "poll", "text", "link", "video", "image", "spark"]),
  topic: z.enum([
    "life",
    "arts",
    "coding",
    "careers",
    "design",
    "science",
    "finance",
  ]),
  title: z.string().max(120),
  url: z.string().max(2048),
  body: z.string().max(100000),
  image: z.string().max(6000000).nullable(),
  clip: z.string().max(6000000).nullable().optional(),
  alt: z.string().max(1000),
  pollOptions: z.array(z.string().max(200)).max(6),
  videoMeta: z.object({ channel: z.string(), title: z.string() }).nullable(),
  theme: z.enum(["ink", "value", "ember", "ochre", "slate"]),
  scenes: z
    .array(
      z.object({
        kicker: z.string().optional(),
        text: z.string(),
        sub: z.string().optional(),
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
      }),
    )
    .max(12),
});
export type ComposerDraftState = z.infer<typeof composerDraftSchema>;
export interface StoredComposerDraft {
  key: string;
  version: 1;
  state: ComposerDraftState;
  savedAt: number;
}

// IndexedDB keeps uploaded image data out of the much smaller localStorage quota.
let storageQueue: Promise<unknown> = Promise.resolve();
function queued<T>(work: () => Promise<T>) {
  const next = storageQueue.catch(() => {}).then(work);
  storageQueue = next;
  return next;
}
function request<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(Error("Local draft storage is unavailable in this browser."));
      return;
    }
    const opening = indexedDB.open("compound-private-drafts", 1);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      if (!db.objectStoreNames.contains("drafts"))
        db.createObjectStore("drafts", { keyPath: "key" });
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result,
        tx = db.transaction("drafts", mode),
        operation = action(tx.objectStore("drafts"));
      let value: T;
      operation.onsuccess = () => {
        value = operation.result as T;
      };
      tx.oncomplete = () => {
        db.close();
        resolve(value);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(
          tx.error ?? Error("The draft could not be saved on this device."),
        );
      };
    };
  });
}
export function readComposerDraft(key: string) {
  return queued(async () => {
    const stored = await request<StoredComposerDraft | undefined>(
      "readonly",
      (s) => s.get(key),
    );
    if (!stored) return null;
    const valid = composerDraftSchema.safeParse(stored.state);
    if (stored.version !== 1 || !valid.success)
      throw Error(
        "This device has a draft from an incompatible editor version. It has not been overwritten.",
      );
    return { ...stored, state: valid.data };
  });
}
export function saveComposerDraft(key: string, state: ComposerDraftState) {
  return queued(async () => {
    const saved: StoredComposerDraft = {
      key,
      version: 1,
      state: composerDraftSchema.parse(state),
      savedAt: Date.now(),
    };
    await request("readwrite", (s) => s.put(saved));
    return saved;
  });
}
export function removeComposerDraft(key: string) {
  return queued(() => request("readwrite", (s) => s.delete(key)));
}
