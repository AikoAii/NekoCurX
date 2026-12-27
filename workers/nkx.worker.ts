/// <reference lib="webworker" />

import { detectCursorRole } from "@/lib/nkx/detector";
import { extractHeaderHex } from "@/lib/nkx/diagnostics";
import { isNkxError } from "@/lib/nkx/errors";
import { readCursorBytes } from "@/lib/nkx/reader";
import { buildThemeArchive } from "@/lib/nkx/theme-builder";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import type { WorkerRequest, WorkerResponse } from "@/lib/nkx/protocol";

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;
const cancelledIds = new Set<number>();

function post(message: WorkerResponse): void {
  ctx.postMessage(message);
}

ctx.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;

  if (req.type === "cancel") {
    cancelledIds.add(req.targetId);
    return;
  }

  try {
    if (req.type === "decodeBatch") {
      const infMap = req.infEntries ? new Map(req.infEntries) : null;
      const total = req.entries.length;
      const parsedItems: LoadedCursorItem[] = [];

      for (let i = 0; i < total; i++) {
        if (cancelledIds.has(req.id)) {
          cancelledIds.delete(req.id);
          post({
            id: req.id,
            type: "error",
            code: "ABORTED",
            message: "Import cancelled",
          });
          return;
        }
        const entry = req.entries[i];
        post({
          id: req.id,
          type: "progress",
          progress: {
            phase: "decode",
            current: i,
            total,
            label: `Decoding ${entry.name} (${i + 1}/${total})`,
          },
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

      post({
        id: req.id,
        type: "progress",
        progress: {
          phase: "decode",
          current: total,
          total,
          label: `Decoded ${total} cursor file${total === 1 ? "" : "s"}`,
        },
      });
      post({ id: req.id, type: "decodeResult", items: parsedItems });
      return;
    }

    if (req.type === "buildArchive") {
      const validCount = req.items.filter(
        (i) => i.status === "parsed" && i.animation
      ).length;

      post({
        id: req.id,
        type: "progress",
        progress: {
          phase: "encode",
          current: 0,
          total: validCount,
          label: `Encoding ${validCount} XCursor file${validCount === 1 ? "" : "s"}…`,
        },
      });

      const summary = await buildThemeArchive(req.items, req.options);

      post({
        id: req.id,
        type: "progress",
        progress: {
          phase: "zip",
          current: validCount,
          total: validCount,
          label: "Archive ready",
        },
      });
      post({ id: req.id, type: "buildResult", summary });
    }
  } catch (err) {
    post({
      id: req.id,
      type: "error",
      code: isNkxError(err) ? err.code : undefined,
      message: err instanceof Error ? err.message : "Worker operation failed",
    });
  }
};
