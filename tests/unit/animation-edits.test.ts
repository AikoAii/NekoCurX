import { describe, expect, it } from "vitest";
import {
  applyAnimationEditsToSize,
  buildEffectiveFrameOrder,
  computeEffectiveDelayMs,
  computeUnionAlphaBounds,
  getActiveRawFrameIndices,
  isDefaultAnimationEdits,
  normalizeAnimationEdits,
  sanitizeExcludedIndices,
  toggleExcludedFrameIndex,
} from "@/lib/nkx/animation-edits";
import type { CursorFrame, CursorSize } from "@/lib/nkx/types";

function makeFrame(
  width: number,
  height: number,
  delayMs: number,
  hotspotX = 0,
  hotspotY = 0,
  opaqueRect?: { x0: number; y0: number; x1: number; y1: number; r?: number }
): CursorFrame {
  const rgba = new Uint8ClampedArray(width * height * 4);
  if (opaqueRect) {
    for (let y = opaqueRect.y0; y <= opaqueRect.y1; y++) {
      for (let x = opaqueRect.x0; x <= opaqueRect.x1; x++) {
        const i = (y * width + x) * 4;
        rgba[i] = opaqueRect.r ?? 255;
        rgba[i + 1] = 100;
        rgba[i + 2] = 50;
        rgba[i + 3] = 255;
      }
    }
  }
  return {
    width,
    height,
    hotspotX,
    hotspotY,
    delayMs,
    rgbaPixels: rgba,
  };
}

describe("animation-edits", () => {
  it("builds loop orders without duplicating ping-pong endpoints", () => {
    expect(buildEffectiveFrameOrder([0], "ping-pong")).toEqual([0]);
    expect(buildEffectiveFrameOrder([0, 1], "ping-pong")).toEqual([0, 1]);
    expect(buildEffectiveFrameOrder([0, 1, 2], "ping-pong")).toEqual([
      0, 1, 2, 1,
    ]);
    expect(buildEffectiveFrameOrder([0, 1, 2, 3], "ping-pong")).toEqual([
      0, 1, 2, 3, 2, 1,
    ]);
    expect(buildEffectiveFrameOrder([0, 1, 2, 3], "reverse")).toEqual([
      3, 2, 1, 0,
    ]);
    expect(buildEffectiveFrameOrder([0, 2, 3], "ping-pong")).toEqual([
      0, 2, 3, 2,
    ]);
  });

  it("enforces 16ms floor on animated outputs while preserving 0ms for static cursors", () => {
    expect(computeEffectiveDelayMs(0, 1, false)).toBe(0);
    expect(computeEffectiveDelayMs(0, 2, false)).toBe(0);
    expect(computeEffectiveDelayMs(100, 2, true)).toBe(50);
    expect(computeEffectiveDelayMs(100, 0.5, true)).toBe(200);
    expect(computeEffectiveDelayMs(20, 4, true)).toBe(16);
    expect(computeEffectiveDelayMs(0, 1, true)).toBe(100);
    expect(computeEffectiveDelayMs(100, 1, true, 8)).toBe(16);
    expect(computeEffectiveDelayMs(100, 2, true, 80)).toBe(40);
  });

  it("tracks excludedFrameIndices by raw index and guards minimum 1 active frame", () => {
    expect(sanitizeExcludedIndices(3, [0, 1, 2])).toEqual([1, 2]);
    expect(getActiveRawFrameIndices(3, [0, 1, 2])).toEqual([0]);

    let excluded: number[] = [];
    excluded = toggleExcludedFrameIndex(3, excluded, 1);
    expect(excluded).toEqual([1]);
    excluded = toggleExcludedFrameIndex(3, excluded, 0);
    expect(excluded).toEqual([0, 1]);
    // Cannot exclude the final remaining active frame (#2)
    excluded = toggleExcludedFrameIndex(3, excluded, 2);
    expect(excluded).toEqual([0, 1]);
    // Restoring #1 works
    excluded = toggleExcludedFrameIndex(3, excluded, 1);
    expect(excluded).toEqual([0]);
  });

  it("detects default edits and normalizes cleanly", () => {
    expect(isDefaultAnimationEdits(undefined)).toBe(true);
    expect(
      isDefaultAnimationEdits(
        normalizeAnimationEdits({
          speedMultiplier: 1,
          loopMode: "normal",
          excludedFrameIndices: [],
          autoTrim: false,
        })
      )
    ).toBe(true);
    expect(
      isDefaultAnimationEdits({
        speedMultiplier: 1,
        loopMode: "normal",
        excludedFrameIndices: [],
        frameDelayOverrides: { 0: 48 },
        autoTrim: false,
      })
    ).toBe(false);
  });

  it("auto-trims animation frames using a shared union bounding box so frames never jitter", () => {
    const f0 = makeFrame(32, 32, 100, 12, 14, { x0: 10, y0: 8, x1: 15, y1: 15, r: 10 });
    const f1 = makeFrame(32, 32, 100, 12, 14, { x0: 14, y0: 12, x1: 21, y1: 19, r: 200 });
    const f2 = makeFrame(32, 32, 100, 12, 14, { x0: 2, y0: 2, x1: 30, y1: 30, r: 50 });

    const rawPixelsCopy = f0.rgbaPixels.slice();
    const size: CursorSize = { nominalSize: 32, frames: [f0, f1, f2] };

    // Exclude f2 so union box only covers f0 and f1: [10..21] x [8..19] => 12x12
    const edited = applyAnimationEditsToSize(size, {
      speedMultiplier: 2,
      loopMode: "reverse",
      excludedFrameIndices: [2],
      autoTrim: true,
    });

    expect(edited.rawFrameIndices).toEqual([1, 0]);
    expect(edited.trimOffset).toEqual({
      offsetX: 10,
      offsetY: 8,
      rawWidth: 32,
      rawHeight: 32,
      trimmedWidth: 12,
      trimmedHeight: 12,
      wasTrimmed: true,
      skippedAllTransparent: false,
    });
    expect(edited.size.frames).toHaveLength(2);
    expect(edited.size.frames[0].width).toBe(12);
    expect(edited.size.frames[0].height).toBe(12);
    expect(edited.size.frames[0].hotspotX).toBe(2);
    expect(edited.size.frames[0].hotspotY).toBe(6);
    expect(edited.size.frames[0].delayMs).toBe(50);
    // First frame in reverse order is f1 (r=200)
    expect(edited.size.frames[0].rgbaPixels[(4 * 12 + 4) * 4]).toBe(200);
    // Original raw buffer must remain completely untouched
    expect(Array.from(f0.rgbaPixels)).toEqual(Array.from(rawPixelsCopy));
  });

  it("treats autoTrim as a safe no-op when all active frames are 100% transparent", () => {
    const empty0 = makeFrame(16, 16, 80, 3, 4);
    const empty1 = makeFrame(16, 16, 80, 3, 4);
    expect(computeUnionAlphaBounds([empty0, empty1])).toBeNull();

    const edited = applyAnimationEditsToSize(
      { nominalSize: 16, frames: [empty0, empty1] },
      { autoTrim: true }
    );
    expect(edited.trimOffset?.wasTrimmed).toBe(false);
    expect(edited.trimOffset?.skippedAllTransparent).toBe(true);
    expect(edited.size.frames[0].width).toBe(16);
    expect(edited.size.frames[0].height).toBe(16);
    expect(edited.size.frames[0].hotspotX).toBe(3);
    expect(edited.size.frames[0].hotspotY).toBe(4);
  });
});
