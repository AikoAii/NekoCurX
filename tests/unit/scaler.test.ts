import { describe, expect, it } from "vitest";
import { normalizeCursorAnimation, scaleFrame } from "@/lib/nkx/scaler";
import type { CursorAnimation, CursorFrame } from "@/lib/nkx/types";

function makeFrame(
  width: number,
  height: number,
  rgba: number[],
  hotspotX = 0,
  hotspotY = 0
): CursorFrame {
  return {
    width,
    height,
    hotspotX,
    hotspotY,
    delayMs: 60,
    rgbaPixels: new Uint8ClampedArray(rgba),
  };
}

describe("scaleFrame", () => {
  it("nearest-neighbor preserves crisp original pixel colors", () => {
    // 2x2: red, transparent, green, blue
    const src = makeFrame(
      2,
      2,
      [
        255, 0, 0, 255,   0, 0, 0, 0,
        0, 255, 0, 255,   0, 0, 255, 255,
      ],
      1,
      1
    );
    const out = scaleFrame(src, 4, "nearest");
    expect(out.width).toBe(4);
    expect(out.height).toBe(4);
    expect(out.hotspotX).toBe(2);
    expect(out.hotspotY).toBe(2);
    // Top-left quadrant must stay pure red
    expect(Array.from(out.rgbaPixels.subarray(0, 4))).toEqual([255, 0, 0, 255]);
    // Top-right quadrant must stay pure transparent
    const tr = (0 * 4 + 3) * 4;
    expect(Array.from(out.rgbaPixels.subarray(tr, tr + 4))).toEqual([0, 0, 0, 0]);
  });

  it("bilinear interpolates in premultiplied alpha without dark edge halos", () => {
    // Left half opaque white, right half transparent BLACK (0,0,0,0)
    // Naive straight-alpha filtering produces gray (128,128,128,128).
    // Premultiplied-alpha filtering MUST keep RGB = 255 on semi-transparent edge!
    const src = makeFrame(2, 1, [255, 255, 255, 255, 0, 0, 0, 0]);
    const out = scaleFrame(src, 4, "bilinear");
    // Sample inner pixels bridging opaque white -> transparent black
    for (let x = 0; x < 4; x++) {
      const i = x * 4;
      const [r, g, b, a] = [
        out.rgbaPixels[i],
        out.rgbaPixels[i + 1],
        out.rgbaPixels[i + 2],
        out.rgbaPixels[i + 3],
      ];
      if (a === 0) {
        expect([r, g, b]).toEqual([0, 0, 0]);
      } else {
        expect(r).toBeGreaterThanOrEqual(254);
        expect(g).toBeGreaterThanOrEqual(254);
        expect(b).toBeGreaterThanOrEqual(254);
      }
    }
  });

  it("bicubic clamps overshoot and zeroes RGB when alpha is zero", () => {
    // High-contrast 4x4 checkerboard of pure white opaque vs transparent black
    const pixels: number[] = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if ((x + y) % 2 === 0) {
          pixels.push(255, 255, 255, 255);
        } else {
          // Put dirty non-zero RGB inside fully transparent pixel to ensure zeroing
          pixels.push(200, 10, 50, 0);
        }
      }
    }
    const src = makeFrame(4, 4, pixels, 99, -5);
    const out = scaleFrame(src, 8, "bicubic");
    expect(out.hotspotX).toBe(7);
    expect(out.hotspotY).toBe(0);
    for (let p = 0; p < 64; p++) {
      const i = p * 4;
      const a = out.rgbaPixels[i + 3];
      if (a === 0) {
        expect(Array.from(out.rgbaPixels.subarray(i, i + 3))).toEqual([0, 0, 0]);
      }
      expect(out.rgbaPixels[i]).toBeGreaterThanOrEqual(0);
      expect(out.rgbaPixels[i]).toBeLessThanOrEqual(255);
    }
  });

  it("normalizeCursorAnimation synthesizes 32 and 48px from 64px using chosen algorithm", () => {
    const base = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < base.length; i += 4) {
      base[i] = 22;
      base[i + 1] = 119;
      base[i + 2] = 255;
      base[i + 3] = 255;
    }
    const anim: CursorAnimation = {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 64,
          frames: [{ width: 64, height: 64, hotspotX: 8, hotspotY: 16, delayMs: 0, rgbaPixels: base }],
        },
      ],
    };
    const normalized = normalizeCursorAnimation(anim, true, "bicubic");
    expect(normalized.sizes.map((s) => s.nominalSize)).toEqual([32, 48, 64]);
    expect(normalized.sizes.map((s) => s.origin)).toEqual([
      "downscaled",
      "downscaled",
      "original",
    ]);
    expect(normalized.sizes[0].frames[0].hotspotX).toBe(4);
    expect(normalized.sizes[0].frames[0].hotspotY).toBe(8);
  });

  it("supports targetSizes 24 and 96, allowUpscaling, origin tags, and split filters", () => {
    const base = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 0; i < base.length; i += 4) {
      base[i] = 255;
      base[i + 1] = 100;
      base[i + 2] = 0;
      base[i + 3] = 255;
    }
    const anim: CursorAnimation = {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 32,
          frames: [
            {
              width: 32,
              height: 32,
              hotspotX: 4,
              hotspotY: 6,
              delayMs: 0,
              rgbaPixels: base,
            },
          ],
        },
      ],
    };

    const downscaleOnly = normalizeCursorAnimation(anim, true, "nearest", {
      targetSizes: [24, 32, 48, 64, 96],
      allowUpscaling: false,
    });
    expect(downscaleOnly.sizes.map((s) => s.nominalSize)).toEqual([24, 32]);
    expect(downscaleOnly.sizes.map((s) => s.origin)).toEqual([
      "downscaled",
      "original",
    ]);

    const upscaled = normalizeCursorAnimation(anim, true, "bilinear", {
      targetSizes: [24, 32, 48, 64, 96],
      allowUpscaling: true,
      upscaleAlgorithm: "scale2x",
      downscaleAlgorithm: "nearest",
      fitMode: "pad",
    });
    expect(upscaled.sizes.map((s) => s.nominalSize)).toEqual([
      24, 32, 48, 64, 96,
    ]);
    expect(upscaled.sizes.map((s) => s.origin)).toEqual([
      "downscaled",
      "original",
      "upscaled",
      "upscaled",
      "upscaled",
    ]);
    expect(upscaled.sizes[3].frames[0].hotspotX).toBe(8);
    expect(upscaled.sizes[3].frames[0].hotspotY).toBe(12);
    expect(upscaled.sizes[4].frames[0].hotspotX).toBe(12);
    expect(upscaled.sizes[4].frames[0].hotspotY).toBe(18);
  });

  it("applies fitMode pad vs stretch and mirrorLeftHanded properly", () => {
    // 4x2 landscape: left half red, right half green, hotspot at (0, 0)
    const pixels = [
      255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255,
      255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255,
    ];
    const anim: CursorAnimation = {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 4,
          frames: [makeFrame(4, 2, pixels, 0, 0)],
        },
      ],
    };

    const padded = normalizeCursorAnimation(anim, true, "nearest", {
      targetSizes: [],
      fitMode: "pad",
    });
    expect(padded.sizes[0].frames[0].width).toBe(4);
    expect(padded.sizes[0].frames[0].height).toBe(4);
    expect(padded.sizes[0].frames[0].hotspotY).toBe(1);
    expect(padded.sizes[0].frames[0].rgbaPixels[3]).toBe(0);

    const stretched = normalizeCursorAnimation(anim, true, "nearest", {
      targetSizes: [4],
      fitMode: "stretch",
    });
    expect(stretched.sizes[0].frames[0].width).toBe(4);
    expect(stretched.sizes[0].frames[0].height).toBe(4);
    // In stretch mode, top-left stays opaque red (no transparent padding row)
    expect(stretched.sizes[0].frames[0].rgbaPixels[3]).toBe(255);

    const mirrored = normalizeCursorAnimation(anim, false, "nearest", {
      mirrorLeftHanded: true,
    });
    expect(mirrored.sizes[0].frames[0].hotspotX).toBe(3);
    // Top-left pixel is now green (flipped from right side)
    expect(Array.from(mirrored.sizes[0].frames[0].rgbaPixels.subarray(0, 4))).toEqual([
      0, 255, 0, 255,
    ]);
  });
});
