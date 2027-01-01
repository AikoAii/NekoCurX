import { detectCursorRole } from "./detector";
import { extractHeaderHex } from "./diagnostics";
import { isNkxError } from "./errors";
import type {
  PipelineProgress,
  RawCursorEntry,
  WorkerRequest,
  WorkerResponse,
} from "./protocol";
import { readCursorBytes } from "./reader";
import { buildThemeArchive } from "./theme-builder";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "./types";

interface PendingRequest {
  resolve: (value: WorkerResponse) => void;
  reject: (err: Error) => void;
  onProgress?: (progress: PipelineProgress) => void;
  cleanupAbort?: () => void;
}

class WorkerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkerUnavailableError";
  }
}

let workerInstance: Worker | null = null;
let workerDisabled = false;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

export function createAbortError(message = "Import cancelled"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof Error && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: unknown }).name === "AbortError")
  );
}

function failAllPending(reason: Error): void {
  for (const [, entry] of pending) {
    entry.cleanupAbort?.();
    entry.reject(reason);
  }
  pending.clear();
}

/**
 * Terminates the active worker (if busy) without disabling future worker use.
 * All pending requests reject with AbortError so callers ignore stale results
 * and a fresh worker is lazily spawned for the next operation.
 */
export function cancelActiveWorkerOperations(message = "Import cancelled"): void {
  if (workerInstance) {
    const busy = workerInstance;
    workerInstance = null;
    busy.terminate();
  }
  failAllPending(createAbortError(message));
}

function getWorker(): Worker | null {
  if (workerDisabled || typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (workerInstance) return workerInstance;

  try {
    const worker = new Worker(
      new URL("../../workers/nkx.worker.ts", import.meta.url),
      { type: "module" }
    );

    worker.onmessage = (event: MessageEvent<unknown>) => {
      const raw = event.data;
      if (
        !raw ||
        typeof raw !== "object" ||
        typeof (raw as { id?: unknown }).id !== "number" ||
        typeof (raw as { type?: unknown }).type !== "string"
      ) {
        return;
      }
      const msg = raw as WorkerResponse;
      const entry = pending.get(msg.id);
      if (!entry) return;

      if (msg.type === "progress") {
        entry.onProgress?.(msg.progress);
        return;
      }

      pending.delete(msg.id);
      entry.cleanupAbort?.();
      if (msg.type === "error") {
        if (msg.code === "ABORTED") {
          entry.reject(createAbortError(msg.message));
        } else {
          entry.reject(new Error(msg.message));
        }
      } else {
        entry.resolve(msg);
      }
    };

    worker.onerror = () => {
      if (workerInstance !== worker) return;
      workerDisabled = true;
      workerInstance.terminate();
      workerInstance = null;
      failAllPending(new WorkerUnavailableError("Web Worker failed to load"));
    };

    workerInstance = worker;
    return worker;
  } catch {
    workerDisabled = true;
    return null;
  }
}

function sendToWorker(
  request: WorkerRequest,
  onProgress?: (progress: PipelineProgress) => void,
  signal?: AbortSignal
): Promise<WorkerResponse> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new WorkerUnavailableError("Web Worker unavailable"));
  }

  return new Promise<WorkerResponse>((resolve, reject) => {
    let cleanupAbort: (() => void) | undefined;

    if (signal) {
      const handleAbort = () => {
        if (!pending.has(request.id)) return;
        pending.delete(request.id);
        cleanupAbort?.();
        // Terminate and drop the busy worker so heavy decodes stop immediately;
        // a clean worker will be recreated automatically on the next batch.
        if (workerInstance === worker) {
          workerInstance = null;
          worker.terminate();
        }
        // Reject any other still-pending requests on that terminated worker.
        failAllPending(createAbortError());
        reject(createAbortError());
      };
      signal.addEventListener("abort", handleAbort, { once: true });
      cleanupAbort = () => signal.removeEventListener("abort", handleAbort);
    }

    pending.set(request.id, { resolve, reject, onProgress, cleanupAbort });
    try {
      worker.postMessage(request);
    } catch (err) {
      pending.delete(request.id);
      cleanupAbort?.();
      reject(
        new WorkerUnavailableError(
          err instanceof Error ? err.message : "Worker postMessage failed"
        )
      );
    }
  });
}

async function decodeBatchOnMainThread(
  entries: RawCursorEntry[],
  infMap: Map<string, string> | null,
  onProgress?: (progress: PipelineProgress) => void,
  signal?: AbortSignal
): Promise<LoadedCursorItem[]> {
  const total = entries.length;
  const parsedItems: LoadedCursorItem[] = [];

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      throw createAbortError();
    }

    const entry = entries[i];
    onProgress?.({
      phase: "decode",
      current: i,
      total,
      label: `Decoding ${entry.name} (${i + 1}/${total})`,
    });

    const id = `${entry.relativePath}-${entry.bytes.length}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const detection = detectCursorRole(entry.name, infMap);

    try {
      const animation = await readCursorBytes(entry.bytes);
      parsedItems.push({
        id,
        fileName: entry.name,
        relativePath: entry.relativePath,
        fileSize: entry.bytes.length,
        status: "parsed",
        animation,
        rawSizes: animation.sizes.map((s) => s.nominalSize),
        detectedRole: detection.linuxName,
        assignedRole: detection.linuxName ?? "extras",
        matchSource: detection.matchSource,
        matchReason: detection.matchReason,
        isExtra: !detection.linuxName,
      });
    } catch (err) {
      parsedItems.push({
        id,
        fileName: entry.name,
        relativePath: entry.relativePath,
        fileSize: entry.bytes.length,
        status: "error",
        errorCode: isNkxError(err) ? err.code : undefined,
        errorMessage:
          err instanceof Error ? err.message : "Failed to decode cursor",
        diagnosticHeaderHex: extractHeaderHex(entry.bytes),
        assignedRole: "extras",
        matchSource: "unmapped",
        isExtra: true,
      });
    }
  }

  onProgress?.({
    phase: "decode",
    current: total,
    total,
    label: `Decoded ${total} cursor file${total === 1 ? "" : "s"}`,
  });
  return parsedItems;
}

export async function decodeCursorBatch(
  entries: RawCursorEntry[],
  infMap: Map<string, string> | null,
  onProgress?: (progress: PipelineProgress) => void,
  signal?: AbortSignal
): Promise<LoadedCursorItem[]> {
  if (entries.length === 0) return [];
  if (signal?.aborted) {
    throw createAbortError();
  }

  try {
    const res = await sendToWorker(
      {
        id: nextRequestId++,
        type: "decodeBatch",
        entries,
        infEntries: infMap ? Array.from(infMap.entries()) : null,
      },
      onProgress,
      signal
    );
    if (res.type === "decodeResult") {
      return res.items;
    }
  } catch (err) {
    if (isAbortError(err) || signal?.aborted) {
      throw createAbortError();
    }
    if (!(err instanceof WorkerUnavailableError)) {
      throw err;
    }
    // Graceful fallback to main thread only when Worker is unavailable/blocked
  }

  return decodeBatchOnMainThread(entries, infMap, onProgress, signal);
}

export async function buildThemeArchiveAsync(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  onProgress?: (progress: PipelineProgress) => void,
  signal?: AbortSignal
): Promise<BuiltThemeSummary> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  try {
    const res = await sendToWorker(
      {
        id: nextRequestId++,
        type: "buildArchive",
        items,
        options,
      },
      onProgress,
      signal
    );
    if (res.type === "buildResult") {
      return res.summary;
    }
  } catch (err) {
    if (isAbortError(err) || signal?.aborted) {
      throw createAbortError();
    }
    if (!(err instanceof WorkerUnavailableError)) {
      throw err;
    }
    // Graceful fallback to main thread only when Worker is unavailable/blocked
  }

  const validCount = items.filter((i) => i.status === "parsed" && i.animation).length;
  onProgress?.({
    phase: "encode",
    current: 0,
    total: validCount,
    label: `Encoding ${validCount} XCursor file${validCount === 1 ? "" : "s"}…`,
  });
  const summary = await buildThemeArchive(items, options);
  onProgress?.({
    phase: "zip",
    current: validCount,
    total: validCount,
    label: "Archive ready",
  });
  return summary;
}

export function disposeNkxWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  for (const [, entry] of pending) {
    entry.cleanupAbort?.();
  }
  pending.clear();
}
