import type { LoadedCursorItem, ThemeBuildOptions } from "./types";

export const SESSION_DB_NAME = "nekocurx-session-v1";
export const SESSION_STORE_NAME = "workspace";
export const SESSION_RECORD_KEY = "current";
export const SESSION_SCHEMA_VERSION = 1 as const;
export const MAX_SESSION_BYTES = 50 * 1024 * 1024; // 50 MB hard cap
export const REMEMBER_SESSION_PREF_KEY = "nkx:remember-session";

export type PersistedInputSource = "ZIP Archive" | "Folder" | "Files" | null;

export interface PersistedSessionRecord {
  schemaVersion: typeof SESSION_SCHEMA_VERSION;
  savedAt: number;
  byteSize: number;
  themeName: string;
  inputSource: PersistedInputSource;
  infFileName: string | null;
  selectedId: string | null;
  primaryByRole: Record<string, string>;
  options: ThemeBuildOptions;
  /** Main workspace cursor items ONLY — Undo/Redo stack & deleted pool items are never stored */
  items: LoadedCursorItem[];
}

export interface PersistedSessionMeta {
  savedAt: number;
  byteSize: number;
  themeName: string;
  cursorCount: number;
  inputSource: PersistedInputSource;
}

export type SaveSessionResult =
  | { ok: true; byteSize: number; meta: PersistedSessionMeta }
  | { ok: false; reason: "quota" | "unavailable" | "cancelled" | "error"; error: string; byteSize?: number };

export type LoadSessionResult =
  | { ok: true; record: PersistedSessionRecord }
  | { ok: false; reason: "empty" | "unavailable" | "corrupt" | "version" | "error" };

/**
 * Estimates serialized byte usage for a workspace record including raw RGBA
 * frame buffers (`byteLength`) and JSON metadata overhead.
 */
export function estimateSessionBytes(
  items: ReadonlyArray<LoadedCursorItem>,
  options: ThemeBuildOptions,
  primaryByRole: Record<string, string>
): number {
  let bytes = 0;

  for (const item of items) {
    // Structural metadata estimate per item
    bytes += 256;
    bytes += (item.id.length + item.fileName.length + item.relativePath.length) * 2;
    if (item.errorMessage) bytes += item.errorMessage.length * 2;
    if (item.matchReason) bytes += item.matchReason.length * 2;
    if (item.fallbackSourceLabel) bytes += item.fallbackSourceLabel.length * 2;
    if (item.animationEdits) bytes += 160;
    if (item.pixelEffects) bytes += 128;

    if (item.animation) {
      for (const cs of item.animation.sizes) {
        bytes += 64;
        for (const frame of cs.frames) {
          bytes += 48 + (frame.rgbaPixels ? frame.rgbaPixels.byteLength : 0);
        }
      }
    }
  }

  try {
    bytes += new TextEncoder().encode(
      JSON.stringify({ options, primaryByRole })
    ).byteLength;
  } catch {
    bytes += 1024;
  }

  return bytes;
}

export function formatSessionMb(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  return (safe / (1024 * 1024)).toFixed(2);
}

export function formatSessionUsageLabel(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe === 0) return "0.00 MB";
  const mb = safe / (1024 * 1024);
  if (mb < 0.01) return "< 0.01 MB";
  return `${mb.toFixed(2)} MB`;
}

/**
 * Builds a clean clone-safe session record containing only main workspace
 * state (never `undoStack`, deleted items, or `Demo` theme data).
 */
export function serializeSessionRecord(params: {
  items: LoadedCursorItem[];
  options: ThemeBuildOptions;
  primaryByRole: Record<string, string>;
  inputSource: PersistedInputSource;
  infFileName: string | null;
  selectedId: string | null;
  savedAt?: number;
}): PersistedSessionRecord {
  const {
    items,
    options,
    primaryByRole,
    inputSource,
    infFileName,
    selectedId,
    savedAt = Date.now(),
  } = params;

  const clonedItems: LoadedCursorItem[] = items.map((item) => ({
    ...item,
    animationEdits: item.animationEdits
      ? {
          ...item.animationEdits,
          excludedFrameIndices: [...item.animationEdits.excludedFrameIndices],
          ...(item.animationEdits.frameDelayOverrides
            ? {
                frameDelayOverrides: {
                  ...item.animationEdits.frameDelayOverrides,
                },
              }
            : {}),
        }
      : undefined,
    pixelEffects: item.pixelEffects ? { ...item.pixelEffects } : undefined,
    animation: item.animation
      ? {
          ...item.animation,
          sizes: item.animation.sizes.map((cs) => ({
            ...cs,
            frames: cs.frames.map((frame) => {
              const pxCopy = new Uint8ClampedArray(frame.rgbaPixels.length);
              pxCopy.set(frame.rgbaPixels);
              return { ...frame, rgbaPixels: pxCopy };
            }),
          })),
        }
      : undefined,
  }));

  const cleanOptions: ThemeBuildOptions = {
    themeName: options.themeName,
    comment: options.comment,
    author: options.author,
    inherits: options.inherits,
    linuxFriendly: Boolean(options.linuxFriendly),
    scaleAlgorithm: options.scaleAlgorithm,
    targetSizes: options.targetSizes ? [...options.targetSizes] : undefined,
    fitMode: options.fitMode,
    allowUpscaling: options.allowUpscaling,
    upscaleAlgorithm: options.upscaleAlgorithm,
    downscaleAlgorithm: options.downscaleAlgorithm,
    mirrorLeftHanded: options.mirrorLeftHanded,
  };

  const cleanPrimary: Record<string, string> = { ...primaryByRole };
  const byteSize = estimateSessionBytes(clonedItems, cleanOptions, cleanPrimary);

  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    savedAt,
    byteSize,
    themeName: cleanOptions.themeName || "ConvertedTheme",
    inputSource,
    infFileName,
    selectedId,
    primaryByRole: cleanPrimary,
    options: cleanOptions,
    items: clonedItems,
  };
}

/**
 * Validates and revives a persisted IndexedDB session record safely.
 */
export function deserializeSessionRecord(raw: unknown): LoadSessionResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "corrupt" };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== SESSION_SCHEMA_VERSION) {
    return { ok: false, reason: "version" };
  }
  if (!Array.isArray(obj.items) || !obj.options || typeof obj.options !== "object") {
    return { ok: false, reason: "corrupt" };
  }

  const options = obj.options as ThemeBuildOptions;
  if (typeof options.themeName !== "string") {
    return { ok: false, reason: "corrupt" };
  }

  const revivedItems: LoadedCursorItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, reason: "corrupt" };
    }
    const item = entry as LoadedCursorItem;
    if (typeof item.id !== "string" || typeof item.fileName !== "string") {
      return { ok: false, reason: "corrupt" };
    }
    if (item.animation && Array.isArray(item.animation.sizes)) {
      const revivedSizes = [];
      for (const cs of item.animation.sizes) {
        if (!cs || !Array.isArray(cs.frames)) {
          return { ok: false, reason: "corrupt" };
        }
        const revivedFrames = [];
        for (const frame of cs.frames) {
          if (
            !frame ||
            typeof frame.width !== "number" ||
            typeof frame.height !== "number" ||
            !Number.isInteger(frame.width) ||
            !Number.isInteger(frame.height) ||
            frame.width <= 0 ||
            frame.height <= 0 ||
            frame.width > 1024 ||
            frame.height > 1024
          ) {
            return { ok: false, reason: "corrupt" };
          }
          let rgbaPixels: Uint8ClampedArray;
          const rawPixels: unknown = frame.rgbaPixels;
          if (rawPixels instanceof Uint8ClampedArray) {
            rgbaPixels = rawPixels;
          } else if (ArrayBuffer.isView(rawPixels)) {
            rgbaPixels = new Uint8ClampedArray(
              rawPixels.buffer,
              rawPixels.byteOffset,
              rawPixels.byteLength
            );
          } else if (rawPixels instanceof ArrayBuffer) {
            rgbaPixels = new Uint8ClampedArray(rawPixels);
          } else {
            return { ok: false, reason: "corrupt" };
          }
          if (rgbaPixels.byteLength !== frame.width * frame.height * 4) {
            return { ok: false, reason: "corrupt" };
          }
          revivedFrames.push({ ...frame, rgbaPixels });
        }
        revivedSizes.push({ ...cs, frames: revivedFrames });
      }
      revivedItems.push({
        ...item,
        animation: { ...item.animation, sizes: revivedSizes },
      });
    } else {
      revivedItems.push(item);
    }
  }

  const primaryByRole =
    obj.primaryByRole && typeof obj.primaryByRole === "object" && !Array.isArray(obj.primaryByRole)
      ? (obj.primaryByRole as Record<string, string>)
      : {};

  // Always recompute byte size from the actual revived payload instead of trusting stored metadata
  const byteSize = estimateSessionBytes(revivedItems, options, primaryByRole);

  if (byteSize > MAX_SESSION_BYTES) {
    return { ok: false, reason: "corrupt" };
  }

  const inputSource: PersistedInputSource =
    obj.inputSource === "ZIP Archive" ||
    obj.inputSource === "Folder" ||
    obj.inputSource === "Files"
      ? obj.inputSource
      : null;

  return {
    ok: true,
    record: {
      schemaVersion: SESSION_SCHEMA_VERSION,
      savedAt:
        typeof obj.savedAt === "number" && Number.isFinite(obj.savedAt)
          ? obj.savedAt
          : Date.now(),
      byteSize,
      themeName:
        typeof obj.themeName === "string" && obj.themeName.trim()
          ? obj.themeName
          : options.themeName || "ConvertedTheme",
      inputSource,
      infFileName: typeof obj.infFileName === "string" ? obj.infFileName : null,
      selectedId: typeof obj.selectedId === "string" ? obj.selectedId : null,
      primaryByRole,
      options,
      items: revivedItems,
    },
  };
}

export function extractSessionMeta(
  record: PersistedSessionRecord
): PersistedSessionMeta {
  return {
    savedAt: record.savedAt,
    byteSize: record.byteSize,
    themeName: record.themeName,
    cursorCount: record.items.length,
    inputSource: record.inputSource,
  };
}

export function readRememberSessionPref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(REMEMBER_SESSION_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeRememberSessionPref(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(REMEMBER_SESSION_PREF_KEY, "1");
    } else {
      window.localStorage.removeItem(REMEMBER_SESSION_PREF_KEY);
    }
  } catch {
    // Storage may be disabled in private browsing
  }
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function openSessionDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(SESSION_DB_NAME, SESSION_SCHEMA_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SESSION_STORE_NAME)) {
        db.createObjectStore(SESSION_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

let sessionOpChain: Promise<unknown> = Promise.resolve();
let sessionWriteGeneration = 0;

function enqueueSessionOp<T>(op: () => Promise<T>): Promise<T> {
  const next = sessionOpChain.then(op, op);
  sessionOpChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * Persists the current workspace state locally in IndexedDB.
 * Checks the 50 MB quota BEFORE writing so an existing valid session is never
 * overwritten or corrupted by an oversized save.
 * Serialized via `sessionOpChain` and guarded by `sessionWriteGeneration` so an
 * older in-flight save can never overwrite a subsequent clear/save.
 */
export async function savePersistedSession(params: {
  items: LoadedCursorItem[];
  options: ThemeBuildOptions;
  primaryByRole: Record<string, string>;
  inputSource: PersistedInputSource;
  infFileName: string | null;
  selectedId: string | null;
}): Promise<SaveSessionResult> {
  const estimated = estimateSessionBytes(
    params.items,
    params.options,
    params.primaryByRole
  );
  if (estimated > MAX_SESSION_BYTES) {
    return {
      ok: false,
      reason: "quota",
      byteSize: estimated,
      error: `Session size (${formatSessionMb(estimated)} MB) exceeds the 50 MB local limit. Previous saved session was kept intact.`,
    };
  }

  if (!isIndexedDbAvailable()) {
    return {
      ok: false,
      reason: "unavailable",
      error: "Browser local storage (IndexedDB) is unavailable.",
    };
  }

  const myGeneration = ++sessionWriteGeneration;
  const record = serializeSessionRecord(params);

  return enqueueSessionOp(async (): Promise<SaveSessionResult> => {
    if (myGeneration !== sessionWriteGeneration) {
      return {
        ok: false,
        reason: "cancelled",
        error: "Save superseded by a newer session action.",
      };
    }

    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDb();
      if (myGeneration !== sessionWriteGeneration) {
        return {
          ok: false,
          reason: "cancelled",
          error: "Save superseded by a newer session action.",
        };
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(SESSION_STORE_NAME, "readwrite");
        const store = tx.objectStore(SESSION_STORE_NAME);
        store.put(record, SESSION_RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Write failed"));
        tx.onabort = () => reject(tx.error ?? new Error("Write aborted"));
      });
      if (myGeneration !== sessionWriteGeneration) {
        return {
          ok: false,
          reason: "cancelled",
          error: "Save superseded by a newer session action.",
        };
      }
      return {
        ok: true,
        byteSize: record.byteSize,
        meta: extractSessionMeta(record),
      };
    } catch (err) {
      const isQuota =
        err instanceof DOMException && err.name === "QuotaExceededError";
      return {
        ok: false,
        reason: isQuota ? "quota" : "error",
        byteSize: record.byteSize,
        error: isQuota
          ? "Browser storage quota exceeded. Could not save session locally."
          : "Could not save session locally in IndexedDB.",
      };
    } finally {
      db?.close();
    }
  });
}

export async function loadPersistedSession(): Promise<LoadSessionResult> {
  if (!isIndexedDbAvailable()) {
    return { ok: false, reason: "unavailable" };
  }
  return enqueueSessionOp(async (): Promise<LoadSessionResult> => {
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDb();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db!.transaction(SESSION_STORE_NAME, "readonly");
        const store = tx.objectStore(SESSION_STORE_NAME);
        const req = store.get(SESSION_RECORD_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("Read failed"));
      });
      if (raw === undefined || raw === null) {
        return { ok: false, reason: "empty" };
      }
      return deserializeSessionRecord(raw);
    } catch {
      return { ok: false, reason: "error" };
    } finally {
      db?.close();
    }
  });
}

export async function clearPersistedSession(): Promise<boolean> {
  sessionWriteGeneration += 1;
  if (!isIndexedDbAvailable()) return false;
  return enqueueSessionOp(async (): Promise<boolean> => {
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(SESSION_STORE_NAME, "readwrite");
        const store = tx.objectStore(SESSION_STORE_NAME);
        store.delete(SESSION_RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Delete failed"));
        tx.onabort = () => reject(tx.error ?? new Error("Delete aborted"));
      });
      return true;
    } catch {
      return false;
    } finally {
      db?.close();
    }
  });
}
