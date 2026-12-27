import { describe, expect, it } from "vitest";
import {
  mapDisplayPointToRawHotspot,
  resolveEffectiveCursorAnimation,
  resolveEffectiveScalingOptions,
} from "@/lib/nkx/effective-pipeline";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

function makeSolidItem(
  width: number,
  height: number,
  rect: { x0: number; y0: number; x1: number; y1: number },
  overrides?: Partial<LoadedCursorItem>
): LoadedCursorItem {
  const mkFrame = (delayMs: number, val: number) => {
    const px = new Uint8ClampedArray(width * height * 4);
    for (let y = rect.y0; y <= rect.y1; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) {
        const i = (y * width + x) * 4;
        px[i] = val;
        px[i + 1] = 200;
        px[i + 2] = 50;
        px[i + 3] = 255;
      }
    }
    return {
      width,
      height,
      hotspotX: rect.x0 + 1,
      hotspotY: rect.y0 + 1,
      delayMs,
      rgbaPixels: px,
    };
  };

  return {
    id: "item-1",
    fileName: "Busy.ani",
    relativePath: "Busy.ani",
    fileSize: 1024,
    status: "parsed",
    rawSizes: [Math.max(width, height)],
    detectedRole: "watch",
    assignedRole: "watch",
    matchSource: "filename",
    isExtra: false,
    animation: {
      sourceFormat: "ANI",
      jifRate: 6,
      sizes: [
        {
          nominalSize: Math.max(width, height),
          frames: [mkFrame(100, 30), mkFrame(120, 120), mkFrame(80, 220)],
        },
      ],
    },
    ...overrides,
  };
}

const baseOptions: ThemeBuildOptions = {
  themeName: "Test",
  comment: "",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
  upscaleAlgorithm: "bilinear",
  downscaleAlgorithm: "bilinear",
  allowUpscaling: true,
  fitMode: "pad",
  targetSizes: [32],
  mirrorLeftHanded: false,
};

describe("effective-pipeline", () => {
  it("resolves scalingOverride and safely falls back scale2x downscaling to theme global downscale", () => {
    const follow = resolveEffectiveScalingOptions(baseOptions, "follow");
    expect(follow.upscaleAlgorithm).toBe("bilinear");
    expect(follow.downscaleAlgorithm).toBe("bilinear");

    const scale2x = resolveEffectiveScalingOptions(
      { ...baseOptions, downscaleAlgorithm: "bicubic" },
      "scale2x"
    );
    expect(scale2x.upscaleAlgorithm).toBe("scale2x");
    expect(scale2x.downscaleAlgorithm).toBe("bicubic");

    const nearest = resolveEffectiveScalingOptions(baseOptions, "nearest");
    expect(nearest.upscaleAlgorithm).toBe("nearest");
    expect(nearest.downscaleAlgorithm).toBe("nearest");
  });

  it("never mutates raw pixel buffers while applying edits, scaling, and mirroring", () => {
    const item = makeSolidItem(
      32,
      32,
      { x0: 8, y0: 4, x1: 23, y1: 19 },
      {
        scalingOverride: "nearest",
        animationEdits: {
          speedMultiplier: 2,
          loopMode: "ping-pong",
          excludedFrameIndices: [],
          autoTrim: true,
        },
      }
    );
    const rawRef = item.animation!.sizes[0].frames[0].rgbaPixels;
    const rawSnapshot = Array.from(rawRef);

    const res = resolveEffectiveCursorAnimation(item, {
      ...baseOptions,
      mirrorLeftHanded: true,
      targetSizes: [32],
    });
    expect(res).not.toBeNull();
    expect(res!.appliedStages.autoTrimmed).toBe(true);
    expect(res!.appliedStages.mirrored).toBe(true);
    expect(res!.appliedStages.scalingOverride).toBe("nearest");
    expect(res!.appliedStages.pixelEffects).toBe(false);

    // 3 active frames in ping-pong -> [0, 1, 2, 1]
    const size16 = res!.animation.sizes.find((s) => s.nominalSize === 16)!;
    expect(size16).toBeDefined();
    expect(size16.frames).toHaveLength(4);
    expect(res!.sizeMetaByNominal[16].rawFrameIndices).toEqual([0, 1, 2, 1]);
    expect(size16.frames.map((f) => f.delayMs)).toEqual([50, 60, 40, 60]);

    // Original buffer untouched
    expect(item.animation!.sizes[0].frames[0].rgbaPixels).toBe(rawRef);
    expect(Array.from(rawRef)).toEqual(rawSnapshot);
  });

  it("inverts display hotspot clicks accurately across mirrorLeftHanded, scale, padToSquare, and autoTrim", () => {
    // Non-square region (16x8) inside 32x32 raw canvas -> trims to 16x8 at (6,10),
    // pads to 16x16 with padOffsetY = 4, scales to 32x32, and mirrors horizontally.
    const item = makeSolidItem(
      32,
      32,
      { x0: 6, y0: 10, x1: 21, y1: 17 },
      {
        animationEdits: {
          speedMultiplier: 1,
          loopMode: "normal",
          excludedFrameIndices: [],
          autoTrim: true,
        },
      }
    );

    const res = resolveEffectiveCursorAnimation(item, {
      ...baseOptions,
      mirrorLeftHanded: true,
      targetSizes: [32],
      fitMode: "pad",
      allowUpscaling: true,
    });
    expect(res).not.toBeNull();
    const meta32 = res!.sizeMetaByNominal[32];
    expect(meta32.wasTrimmed).toBe(true);
    expect(meta32.trimOffsetX).toBe(6);
    expect(meta32.trimOffsetY).toBe(10);
    expect(meta32.padOffsetY).toBe(4);
    expect(meta32.mirrorLeftHanded).toBe(true);

    // Raw pixel (9, 12):
    // trim -> (3, 2); pad -> (3, 6); scale 2x -> (6, 12); mirror 32 -> (25, 12)
    const mapped = mapDisplayPointToRawHotspot(meta32, 25, 12);
    expect(mapped).toEqual({ x: 9, y: 12, sourceNominalSize: 32 });
  });

  it("applies pixelEffects at Stage 3 AFTER scaling (1px stays 1px at 24px and 64px) and BEFORE horizontal mirror", () => {
    const item = makeSolidItem(
      32,
      32,
      { x0: 4, y0: 10, x1: 10, y1: 20 },
      {
        pixelEffects: {
          invertRgb: true,
          outlineMode: "light",
          outlineColor: "#FFFFFF",
          outlineWidth: 1,
          outlineConnectivity: 4,
        },
      }
    );

    const res = resolveEffectiveCursorAnimation(item, {
      ...baseOptions,
      mirrorLeftHanded: true,
      targetSizes: [24, 64],
      allowUpscaling: true,
      downscaleAlgorithm: "nearest",
      upscaleAlgorithm: "nearest",
    });
    expect(res).not.toBeNull();
    expect(res!.appliedStages.pixelEffects).toBe(true);
    expect(res!.appliedStages.mirrored).toBe(true);

    const checkOutlineWidth1 = (nominal: number) => {
      const frame = res!.animation.sizes.find(
        (s) => s.nominalSize === nominal
      )!.frames[0];
      const px = (x: number, y: number) => {
        const i = (y * frame.width + x) * 4;
        return [
          frame.rgbaPixels[i],
          frame.rgbaPixels[i + 1],
          frame.rgbaPixels[i + 2],
          frame.rgbaPixels[i + 3],
        ];
      };
      // Original solid box is on the left side (x <= 10/32); after mirror it sits on the right side
      const midY = Math.floor(frame.height / 2);
      const isWhiteOutline = (c: number[]) =>
        c[0] === 255 && c[1] === 255 && c[2] === 255 && c[3] === 255;
      // Find leftmost non-transparent pixel on midY (must be the 1px white outline)
      let leftX = -1;
      for (let x = 0; x < frame.width; x++) {
        if (px(x, midY)[3] > 0) {
          leftX = x;
          break;
        }
      }
      expect(leftX).toBeGreaterThan(frame.width / 2);
      expect(isWhiteOutline(px(leftX, midY))).toBe(true);
      // Next pixel inward should be inverted foreground (NOT white outline)
      expect(isWhiteOutline(px(leftX + 1, midY))).toBe(false);
    };

    checkOutlineWidth1(24);
    checkOutlineWidth1(64);
  });
});
