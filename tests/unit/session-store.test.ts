import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_BYTES,
  SESSION_SCHEMA_VERSION,
  clearPersistedSession,
  deserializeSessionRecord,
  estimateSessionBytes,
  formatSessionMb,
  loadPersistedSession,
  savePersistedSession,
  serializeSessionRecord,
} from "@/lib/nkx/session-store";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

function makeCursorItem(id: string, pixelSide = 16): LoadedCursorItem {
  const px = new Uint8ClampedArray(pixelSide * pixelSide * 4);
  px[0] = 43;
  px[1] = 89;
  px[2] = 255;
  px[3] = 255;
  return {
    id,
    fileName: `${id}.cur`,
    relativePath: `Pack/${id}.cur`,
    fileSize: 1024,
    status: "parsed",
    assignedRole: "left_ptr",
    matchSource: "manual",
    isExtra: false,
    animationEdits: {
      speedMultiplier: 1.5,
      loopMode: "ping-pong",
      excludedFrameIndices: [1],
      autoTrim: true,
    },
    scalingOverride: "scale2x",
    pixelEffects: {
      invertRgb: true,
      outlineMode: "light",
      outlineColor: "#FFFFFF",
      outlineWidth: 1,
      outlineConnectivity: 8,
    },
    animation: {
      sourceFormat: "CUR",
      numSteps: 1,
      sizes: [
        {
          nominalSize: pixelSide,
          frames: [
            {
              width: pixelSide,
              height: pixelSide,
              hotspotX: 2,
              hotspotY: 3,
              delayMs: 0,
              rgbaPixels: px,
            },
          ],
        },
      ],
    },
  };
}

const baseOptions: ThemeBuildOptions = {
  themeName: "LocalTheme",
  author: "Tester",
  comment: "Stored locally",
  inherits: "Adwaita",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
  targetSizes: [24, 32, 48, 64],
  fitMode: "pad",
  allowUpscaling: true,
  upscaleAlgorithm: "scale2x",
  downscaleAlgorithm: "bilinear",
  mirrorLeftHanded: false,
};

describe("session-store pure helpers and quota/fallback safety", () => {
  it("serializes and deserializes main workspace state without undoStack", () => {
    const items = [makeCursorItem("Normal", 16)];
    const record = serializeSessionRecord({
      items,
      options: baseOptions,
      primaryByRole: { left_ptr: "Normal" },
      inputSource: "ZIP Archive",
      infFileName: "Install.inf",
      selectedId: "Normal",
      savedAt: 1700000000000,
    });

    expect(record.schemaVersion).toBe(SESSION_SCHEMA_VERSION);
    expect("undoStack" in (record as unknown as Record<string, unknown>)).toBe(false);
    expect(record.byteSize).toBeGreaterThan(16 * 16 * 4);

    // Mutate source pixels to ensure serialize cloned buffers
    items[0].animation!.sizes[0].frames[0].rgbaPixels[0] = 0;

    const revived = deserializeSessionRecord(record);
    expect(revived.ok).toBe(true);
    if (!revived.ok) return;

    expect(revived.record.themeName).toBe("LocalTheme");
    expect(revived.record.primaryByRole).toEqual({ left_ptr: "Normal" });
    expect(revived.record.items[0].animationEdits?.loopMode).toBe("ping-pong");
    expect(revived.record.items[0].scalingOverride).toBe("scale2x");
    expect(revived.record.items[0].pixelEffects?.invertRgb).toBe(true);
    expect(revived.record.items[0].animation!.sizes[0].frames[0].rgbaPixels[0]).toBe(43);
  });

  it("rejects corrupt payloads and mismatched schema versions", () => {
    expect(deserializeSessionRecord(null)).toEqual({ ok: false, reason: "corrupt" });
    expect(deserializeSessionRecord({ schemaVersion: 99, items: [], options: baseOptions })).toEqual({
      ok: false,
      reason: "version",
    });
    expect(deserializeSessionRecord({ schemaVersion: 1, items: "bad", options: baseOptions })).toEqual({
      ok: false,
      reason: "corrupt",
    });

    const badFrameItem = makeCursorItem("BadPx", 16);
    badFrameItem.animation!.sizes[0].frames[0].rgbaPixels = new Uint8ClampedArray(10);
    expect(
      deserializeSessionRecord({
        schemaVersion: 1,
        items: [badFrameItem],
        options: baseOptions,
      })
    ).toEqual({ ok: false, reason: "corrupt" });

    const spoofed = serializeSessionRecord({
      items: [makeCursorItem("Valid", 16)],
      options: baseOptions,
      primaryByRole: {},
      inputSource: "Files",
      infFileName: null,
      selectedId: "Valid",
    });
    const actualSize = spoofed.byteSize;
    spoofed.byteSize = 1;
    const revived = deserializeSessionRecord(spoofed);
    expect(revived.ok).toBe(true);
    if (revived.ok) {
      expect(revived.record.byteSize).toBe(actualSize);
    }
  });

  it("estimates byte usage accurately and rejects saves exceeding 50 MB without touching IndexedDB", async () => {
    const bigSide = 2600; // 2600*2600*4 = 27.04 MB each -> 2 frames > 50 MB
    const oversizedItem = makeCursorItem("Huge", 1);
    oversizedItem.animation!.sizes[0].frames = [
      {
        width: bigSide,
        height: bigSide,
        hotspotX: 0,
        hotspotY: 0,
        delayMs: 0,
        rgbaPixels: new Uint8ClampedArray(bigSide * bigSide * 4),
      },
      {
        width: bigSide,
        height: bigSide,
        hotspotX: 0,
        hotspotY: 0,
        delayMs: 0,
        rgbaPixels: new Uint8ClampedArray(bigSide * bigSide * 4),
      },
    ];

    const est = estimateSessionBytes([oversizedItem], baseOptions, {});
    expect(est).toBeGreaterThan(MAX_SESSION_BYTES);
    expect(formatSessionMb(MAX_SESSION_BYTES)).toBe("50.00");

    const res = await savePersistedSession({
      items: [oversizedItem],
      options: baseOptions,
      primaryByRole: {},
      inputSource: "Files",
      infFileName: null,
      selectedId: "Huge",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("quota");
      expect(res.error).toMatch(/50 MB/i);
    }
  });

  it("falls back safely when indexedDB is unavailable in Node", async () => {
    const loaded = await loadPersistedSession();
    expect(loaded).toEqual({ ok: false, reason: "unavailable" });
    const saved = await savePersistedSession({
      items: [makeCursorItem("Normal", 8)],
      options: baseOptions,
      primaryByRole: {},
      inputSource: "Files",
      infFileName: null,
      selectedId: "Normal",
    });
    expect(saved.ok).toBe(false);
    if (!saved.ok) {
      expect(saved.reason).toBe("unavailable");
    }
  });

  it("serializes save then clear so an in-flight save cannot resurrect a cleared session", async () => {
    const storeMap = new Map<string, unknown>();
    const opLog: string[] = [];
    let releaseBlockedOpen: (() => void) | null = null;
    let notifyOpenStarted: (() => void) | null = null;
    let firstOpenStarted = new Promise<void>((resolve) => {
      notifyOpenStarted = resolve;
    });
    let blockNextOpen = true;

    const fakeIndexedDb = {
      open: () => {
        const req: {
          result: unknown;
          error: Error | null;
          onupgradeneeded: (() => void) | null;
          onsuccess: (() => void) | null;
          onerror: (() => void) | null;
          onblocked: (() => void) | null;
        } = {
          result: null,
          error: null,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
          onblocked: null,
        };

        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => undefined,
          close: () => undefined,
          transaction: () => {
            const tx: {
              error: Error | null;
              oncomplete: (() => void) | null;
              onerror: (() => void) | null;
              onabort: (() => void) | null;
              objectStore: () => unknown;
            } = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => ({
                put: (value: unknown, key: string) => {
                  opLog.push(`put:${key}`);
                  storeMap.set(key, value);
                  queueMicrotask(() => tx.oncomplete?.());
                },
                delete: (key: string) => {
                  opLog.push(`delete:${key}`);
                  storeMap.delete(key);
                  queueMicrotask(() => tx.oncomplete?.());
                },
                get: (key: string) => {
                  const getReq: {
                    result: unknown;
                    error: Error | null;
                    onsuccess: (() => void) | null;
                    onerror: (() => void) | null;
                  } = {
                    result: storeMap.get(key),
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => getReq.onsuccess?.());
                  return getReq;
                },
              }),
            };
            return tx;
          },
        };

        req.result = db;

        if (blockNextOpen) {
          blockNextOpen = false;
          releaseBlockedOpen = () => req.onsuccess?.();
          notifyOpenStarted?.();
        } else {
          queueMicrotask(() => req.onsuccess?.());
        }
        return req;
      },
    };

    const originalIndexedDb = (globalThis as { indexedDB?: unknown }).indexedDB;
    Object.defineProperty(globalThis, "indexedDB", {
      value: fakeIndexedDb,
      configurable: true,
    });

    try {
      // Case 1: save blocked in openSessionDb(), superseded by clear + stale save + clear
      const savePromise = savePersistedSession({
        items: [makeCursorItem("Normal", 8)],
        options: baseOptions,
        primaryByRole: {},
        inputSource: "Files",
        infFileName: null,
        selectedId: "Normal",
      });
      await firstOpenStarted;

      const clearPromise = clearPersistedSession();
      const staleSaveAfterClear = savePersistedSession({
        items: [makeCursorItem("Older", 8)],
        options: { ...baseOptions, themeName: "Older" },
        primaryByRole: {},
        inputSource: "Files",
        infFileName: null,
        selectedId: "Older",
      });
      const finalClearPromise = clearPersistedSession();

      (releaseBlockedOpen as (() => void) | null)?.();

      const [firstSaveRes, firstClearOk, secondSaveRes, finalClearOk] =
        await Promise.all([
          savePromise,
          clearPromise,
          staleSaveAfterClear,
          finalClearPromise,
        ]);

      expect(firstSaveRes.ok).toBe(false);
      if (!firstSaveRes.ok) {
        expect(firstSaveRes.reason).toBe("cancelled");
      }
      expect(secondSaveRes.ok).toBe(false);
      if (!secondSaveRes.ok) {
        expect(secondSaveRes.reason).toBe("cancelled");
      }
      expect(firstClearOk).toBe(true);
      expect(finalClearOk).toBe(true);
      expect(opLog.filter((entry) => entry.startsWith("put:"))).toHaveLength(0);
      expect(await loadPersistedSession()).toEqual({ ok: false, reason: "empty" });

      // Case 2: valid save followed immediately by clear -> store ends empty and load sees empty
      firstOpenStarted = Promise.resolve();
      const validSave = savePersistedSession({
        items: [makeCursorItem("Saved", 8)],
        options: baseOptions,
        primaryByRole: {},
        inputSource: "Files",
        infFileName: null,
        selectedId: "Saved",
      });
      const clearingSave = clearPersistedSession();
      const [validSaveRes, clearedOk] = await Promise.all([
        validSave,
        clearingSave,
      ]);
      expect(validSaveRes.ok).toBe(false);
      expect(clearedOk).toBe(true);
      expect(await loadPersistedSession()).toEqual({ ok: false, reason: "empty" });
    } finally {
      Object.defineProperty(globalThis, "indexedDB", {
        value: originalIndexedDb,
        configurable: true,
      });
    }
  });
});
