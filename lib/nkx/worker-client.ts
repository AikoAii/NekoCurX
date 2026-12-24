import { detectCursorRole } from "./detector";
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
}

let workerInstance: Worker | null = null;
let workerDisabled = false;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

function failAllPending(reason: Error): void {
  for (const [, entry] of pending) {
    entry.reject(reason);
  }
  pending.clear();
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

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;

      if (msg.type === "progress") {
        entry.onProgress?.(msg.progress);
        return;
      }

      pending.delete(msg.id);
      if (msg.type === "error") {
        entry.reject(new Error(msg.message));
      } else {
        entry.resolve(msg);
      }
    };

    worker.onerror = () => {
      workerDisabled = true;
      workerInstance?.terminate();
      workerInstance = null;
      failAllPending(new Error("Web Worker failed to load"));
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
  onProgress?: (progress: PipelineProgress) => void
): Promise<WorkerResponse> {
  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new Error("Web Worker unavailable"));
  }

  return new Promise<WorkerResponse>((resolve, reject) => {
    pending.set(request.id, { resolve, reject, onProgress });
    try {
      worker.postMessage(request);
    } catch (err) {
      pending.delete(request.id);
      reject(err instanceof Error ? err : new Error("Worker postMessage failed"));
    }
  });
}

async function decodeBatchOnMainThread(
  entries: RawCursorEntry[],
  infMap: Map<string, string> | null,
  onProgress?: (progress: PipelineProgress) => void
): Promise<LoadedCursorItem[]> {
  const total = entries.length;
  const parsedItems: LoadedCursorItem[] = [];

  for (let i = 0; i < total; i++) {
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
  onProgress?: (progress: PipelineProgress) => void
): Promise<LoadedCursorItem[]> {
  if (entries.length === 0) return [];

  try {
    const res = await sendToWorker(
      {
        id: nextRequestId++,
        type: "decodeBatch",
        entries,
        infEntries: infMap ? Array.from(infMap.entries()) : null,
      },
      onProgress
    );
    if (res.type === "decodeResult") {
      return res.items;
    }
  } catch {
    // Graceful fallback to main thread if Worker fails or is blocked
  }

  return decodeBatchOnMainThread(entries, infMap, onProgress);
}

export async function buildThemeArchiveAsync(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  onProgress?: (progress: PipelineProgress) => void
): Promise<BuiltThemeSummary> {
  try {
    const res = await sendToWorker(
      {
        id: nextRequestId++,
        type: "buildArchive",
        items,
        options,
      },
      onProgress
    );
    if (res.type === "buildResult") {
      return res.summary;
    }
  } catch {
    // Graceful fallback to main thread if Worker fails or is blocked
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
  pending.clear();
}
