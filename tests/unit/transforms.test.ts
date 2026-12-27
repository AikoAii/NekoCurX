import { describe, expect, it } from "vitest";
import {
  mapRoleForHandedness,
  mirrorFrameHorizontal,
  padFrameToSquare,
  scale2x,
} from "@/lib/nkx/transforms";
import { scaleFrame } from "@/lib/nkx/scaler";
import type { CursorFrame } from "@/lib/nkx/types";

function makeFrame(
  width: number,
  height: number,
  rgba: number[],
  hotspotX = 0,
  hotspotY = 0,
  delayMs = 50
): CursorFrame {
  return {
    width,
    height,
    hotspotX,
    hotspotY,
    delayMs,
    rgbaPixels: new Uint8ClampedArray(rgba),
  };
}

function getPx(frame: CursorFrame, x: number, y: number): number[] {
  const i = (y * frame.width + x) * 4;
  return Array.from(frame.rgbaPixels.subarray(i, i + 4));
}

describe("transforms", () => {
  describe("padFrameToSquare", () => {
    it("pads landscape frames with transparent rows and shifts hotspot deterministically", () => {
      // 4x2 solid red, hotspot (2, 1)
      const pixels = Array(4 * 2).fill([255, 0, 0, 255]).flat();
      const src = makeFrame(4, 2, pixels, 2, 1);
      const out = padFrameToSquare(src);

      expect(out.width).toBe(4);
      expect(out.height).toBe(4);
      // offsetX = 0, offsetY = Math.floor((4 - 2) / 2) = 1
      expect(out.hotspotX).toBe(2);
      expect(out.hotspotY).toBe(2);
      expect(getPx(out, 0, 0)).toEqual([0, 0, 0, 0]);
      expect(getPx(out, 0, 1)).toEqual([255, 0, 0, 255]);
      expect(getPx(out, 3, 2)).toEqual([255, 0, 0, 255]);
      expect(getPx(out, 0, 3)).toEqual([0, 0, 0, 0]);
    });

    it("pads portrait frames with asymmetric dimensions using floor offset", () => {
      // 3x6 blue, hotspot (1, 4) -> side = 6, offsetX = Math.floor(3/2) = 1, offsetY = 0
      const pixels = Array(3 * 6).fill([0, 0, 255, 255]).flat();
      const src = makeFrame(3, 6, pixels, 1, 4);
      const out = padFrameToSquare(src);

      expect(out.width).toBe(6);
      expect(out.height).toBe(6);
      expect(out.hotspotX).toBe(2);
      expect(out.hotspotY).toBe(4);
      expect(getPx(out, 0, 0)).toEqual([0, 0, 0, 0]);
      expect(getPx(out, 1, 0)).toEqual([0, 0, 255, 255]);
      expect(getPx(out, 3, 5)).toEqual([0, 0, 255, 255]);
      expect(getPx(out, 4, 5)).toEqual([0, 0, 0, 0]);
    });

    it("clamps shifted hotspot to square canvas bounds", () => {
      const pixels = Array(4 * 2).fill([10, 20, 30, 255]).flat();
      const out = padFrameToSquare(makeFrame(4, 2, pixels, 99, -4));
      expect(out.hotspotX).toBe(3);
      expect(out.hotspotY).toBe(0);
    });
  });

  describe("scale2x", () => {
    it("applies exact AdvMAME2x/EPX corner smoothing rules", () => {
      const R = [255, 0, 0, 255];
      const W = [255, 255, 255, 255];
      const B = [0, 0, 255, 255];
      const T = [0, 0, 0, 0];
      // 3x3 cross around center W:
      //   T R T   (B=R)
      //   R W B   (D=R, E=W, F=B)
      //   T B T   (H=B)
      const src = makeFrame(3, 3, [...T, ...R, ...T, ...R, ...W, ...B, ...T, ...B, ...T], 1, 1);
      const out = scale2x(src);

      expect(out.width).toBe(6);
      expect(out.height).toBe(6);
      expect(out.hotspotX).toBe(2);
      expect(out.hotspotY).toBe(2);

      // Center pixel E is at output (2..3, 2..3):
      // E0 (top-left): D == B (R==R) && B != F (R!=B) && D != H (R!=B) => R
      expect(getPx(out, 2, 2)).toEqual(R);
      // E1 (top-right): B != F => E (W)
      expect(getPx(out, 3, 2)).toEqual(W);
      // E2 (bottom-left): D != H => E (W)
      expect(getPx(out, 2, 3)).toEqual(W);
      // E3 (bottom-right): D != H && B != F && H == F (B==B) => B
      expect(getPx(out, 3, 3)).toEqual(B);
    });

    it("treats all transparent pixels as equal and zeroes dirty RGB channels", () => {
      const T1 = [200, 10, 50, 0];
      const T2 = [10, 240, 99, 0];
      const out = scale2x(makeFrame(2, 2, [...T1, ...T2, ...T2, ...T1], 0, 0));
      for (let y = 0; y < out.height; y++) {
        for (let x = 0; x < out.width; x++) {
          expect(getPx(out, x, y)).toEqual([0, 0, 0, 0]);
        }
      }
    });

    it("handles 1x1 frames safely without crashing", () => {
      const out = scale2x(makeFrame(1, 1, [12, 34, 56, 255], 0, 0));
      expect(out.width).toBe(2);
      expect(out.height).toBe(2);
      expect(getPx(out, 0, 0)).toEqual([12, 34, 56, 255]);
      expect(getPx(out, 1, 1)).toEqual([12, 34, 56, 255]);
    });

    it("handles non-2x targets via iterated 2x passes then downscaleAlgorithm", () => {
      const pixels = new Uint8ClampedArray(32 * 32 * 4);
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = 22;
        pixels[i + 1] = 119;
        pixels[i + 2] = 255;
        pixels[i + 3] = 255;
      }
      const src: CursorFrame = {
        width: 32,
        height: 32,
        hotspotX: 4,
        hotspotY: 8,
        delayMs: 60,
        rgbaPixels: pixels,
      };
      const out48 = scaleFrame(src, 48, "scale2x", {
        fitMode: "pad",
        downscaleAlgorithm: "nearest",
      });
      expect(out48.width).toBe(48);
      expect(out48.height).toBe(48);
      expect(out48.hotspotX).toBe(6);
      expect(out48.hotspotY).toBe(12);

      const out96 = scaleFrame(src, 96, "scale2x", {
        fitMode: "pad",
        downscaleAlgorithm: "bilinear",
      });
      expect(out96.width).toBe(96);
      expect(out96.height).toBe(96);
      expect(out96.hotspotX).toBe(12);
      expect(out96.hotspotY).toBe(24);
    });
  });

  describe("mirrorFrameHorizontal", () => {
    it("flips pixel rows horizontally and recomputes hotspotX = width - 1 - hotspotX", () => {
      const R = [255, 0, 0, 255];
      const G = [0, 255, 0, 255];
      const B = [0, 0, 255, 255];
      const Y = [255, 255, 0, 255];
      const src = makeFrame(2, 2, [...R, ...G, ...B, ...Y], 0, 1);
      const out = mirrorFrameHorizontal(src);

      expect(out.width).toBe(2);
      expect(out.height).toBe(2);
      expect(out.hotspotX).toBe(1);
      expect(out.hotspotY).toBe(1);
      expect(getPx(out, 0, 0)).toEqual(G);
      expect(getPx(out, 1, 0)).toEqual(R);
      expect(getPx(out, 0, 1)).toEqual(Y);
      expect(getPx(out, 1, 1)).toEqual(B);
    });
  });

  describe("mapRoleForHandedness", () => {
    it("swaps fd_double_arrow and bd_double_arrow when mirrorLeftHanded is true", () => {
      expect(mapRoleForHandedness("fd_double_arrow", true)).toBe(
        "bd_double_arrow"
      );
      expect(mapRoleForHandedness("bd_double_arrow", true)).toBe(
        "fd_double_arrow"
      );
      expect(mapRoleForHandedness("left_ptr", true)).toBe("left_ptr");
      expect(mapRoleForHandedness("hand2", true)).toBe("hand2");
      expect(mapRoleForHandedness("fd_double_arrow", false)).toBe(
        "fd_double_arrow"
      );
    });
  });
});
