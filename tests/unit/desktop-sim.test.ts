import { describe, expect, it } from "vitest";
import {
  buildSimulatorRoleCacheKey,
  pickSimulatorCursorSize,
  resolveSimulatorRoleBindings,
} from "@/lib/nkx/desktop-sim";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

function makeItem(
  id: string,
  fileName: string,
  assignedRole: string,
  matchSource: LoadedCursorItem["matchSource"] = "filename",
  extras: Partial<LoadedCursorItem> = {}
): LoadedCursorItem {
  return {
    id,
    fileName,
    relativePath: fileName,
    fileSize: 128,
    status: "parsed",
    rawSizes: [32],
    assignedRole,
    matchSource,
    isExtra: assignedRole === "extras",
    animation: {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 32,
          frames: [
            {
              width: 32,
              height: 32,
              hotspotX: 1,
              hotspotY: 2,
              delayMs: 100,
              rgbaPixels: new Uint8ClampedArray(32 * 32 * 4),
            },
          ],
        },
      ],
    },
    ...extras,
  };
}

const baseOptions: ThemeBuildOptions = {
  themeName: "SimTest",
  comment: "",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
  targetSizes: [24, 32, 48, 64],
  fitMode: "pad",
  allowUpscaling: false,
  mirrorLeftHanded: false,
};

describe("desktop-sim", () => {
  it("picks browser-safe cursor sizes <= 64px preferring 32px", () => {
    expect(pickSimulatorCursorSize([24, 32, 48, 64], true)).toBe(32);
    expect(pickSimulatorCursorSize([24, 48, 96], true)).toBe(48);
    expect(pickSimulatorCursorSize([96], true)).toBe(32);
    expect(pickSimulatorCursorSize([24, 48], false)).toBe(32);
  });

  it("changes cache key only for the mutated item", () => {
    const itemA = makeItem("a", "Normal.cur", "left_ptr");
    const itemB = makeItem("b", "Link.cur", "hand2");
    const itemBMutated = makeItem("b", "Link.cur", "hand2", "filename", {
      pixelEffects: {
        invertRgb: true,
        outlineMode: "light",
        outlineColor: "#ffffff",
        outlineWidth: 1,
        outlineConnectivity: 8,
      },
    });

    const keyA1 = buildSimulatorRoleCacheKey(itemA, baseOptions);
    const keyA2 = buildSimulatorRoleCacheKey(itemA, baseOptions);
    const keyB1 = buildSimulatorRoleCacheKey(itemB, baseOptions);
    const keyB2 = buildSimulatorRoleCacheKey(itemBMutated, baseOptions);

    expect(keyA1).toBe(keyA2);
    expect(keyB1).not.toBe(keyB2);
  });

  it("honors primaryByRole and left-handed diagonal swap on bd_double_arrow / fd_double_arrow", () => {
    const items = [
      makeItem("p1", "Ptr1.cur", "left_ptr", "filename"),
      makeItem("p2", "Ptr2.cur", "left_ptr", "manual"),
      makeItem("fd", "DiagNWSE.cur", "fd_double_arrow", "filename"),
      makeItem("bd", "DiagNESW.cur", "bd_double_arrow", "filename"),
    ];

    const normal = resolveSimulatorRoleBindings(items, { left_ptr: "p2" }, baseOptions);
    expect(normal.left_ptr.item?.id).toBe("p2");
    expect(normal.left_ptr.sourceLabel).toBe("Manual");
    expect(normal.fd_double_arrow.item?.id).toBe("fd");
    expect(normal.bd_double_arrow.item?.id).toBe("bd");
    expect(normal.pencil.item).toBeNull();
    expect(normal.pencil.sourceLabel).toBe("Missing");

    const mirrored = resolveSimulatorRoleBindings(
      items,
      { left_ptr: "p2" },
      { ...baseOptions, mirrorLeftHanded: true }
    );
    expect(mirrored.bd_double_arrow.sourceRole).toBe("fd_double_arrow");
    expect(mirrored.bd_double_arrow.item?.id).toBe("fd");
    expect(mirrored.fd_double_arrow.sourceRole).toBe("bd_double_arrow");
    expect(mirrored.fd_double_arrow.item?.id).toBe("bd");
  });

  it("invalidates cache key on targetSize, matchSource, fallback, mirror, animationEdits, scalingOverride, and frame geometry/delay changes", () => {
    const baseItem = makeItem("c1", "Pointer.cur", "left_ptr", "filename");
    const baseKey = buildSimulatorRoleCacheKey(baseItem, baseOptions);

    expect(
      buildSimulatorRoleCacheKey(baseItem, { ...baseOptions, targetSizes: [48] })
    ).not.toBe(baseKey);
    expect(
      buildSimulatorRoleCacheKey(baseItem, { ...baseOptions, mirrorLeftHanded: true })
    ).not.toBe(baseKey);
    expect(
      buildSimulatorRoleCacheKey(
        makeItem("c1", "Pointer.cur", "left_ptr", "manual"),
        baseOptions
      )
    ).not.toBe(baseKey);
    expect(
      buildSimulatorRoleCacheKey(
        makeItem("c1", "Pointer.cur", "left_ptr", "filename", {
          isGeneratedFallback: true,
        }),
        baseOptions
      )
    ).not.toBe(baseKey);
    expect(
      buildSimulatorRoleCacheKey(
        makeItem("c1", "Pointer.cur", "left_ptr", "filename", {
          scalingOverride: "nearest",
        }),
        baseOptions
      )
    ).not.toBe(baseKey);
    expect(
      buildSimulatorRoleCacheKey(
        makeItem("c1", "Pointer.cur", "left_ptr", "filename", {
          animationEdits: {
            speedMultiplier: 1.5,
            loopMode: "normal",
            excludedFrameIndices: [],
            autoTrim: false,
            frameDelayOverrides: {},
          },
        }),
        baseOptions
      )
    ).not.toBe(baseKey);

    const frameChanged = makeItem("c1", "Pointer.cur", "left_ptr", "filename");
    frameChanged.animation!.sizes[0].frames[0].delayMs = 250;
    expect(buildSimulatorRoleCacheKey(frameChanged, baseOptions)).not.toBe(baseKey);

    const hotspotChanged = makeItem("c1", "Pointer.cur", "left_ptr", "filename");
    hotspotChanged.animation!.sizes[0].frames[0].hotspotX = 9;
    expect(buildSimulatorRoleCacheKey(hotspotChanged, baseOptions)).not.toBe(baseKey);

    const key24 = buildSimulatorRoleCacheKey(baseItem, baseOptions, 24);
    const key64 = buildSimulatorRoleCacheKey(baseItem, baseOptions, 64);
    expect(key24).not.toBe(baseKey);
    expect(key64).not.toBe(key24);
  });
});
