import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_BYTES,
  SESSION_SCHEMA_VERSION,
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
});
