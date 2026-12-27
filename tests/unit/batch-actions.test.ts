import { describe, expect, it } from "vitest";
import {
  applyScalingAndEffectsToSelected,
  nudgeSelectedHotspots,
  removeUnmappedItems,
  resetSelectedRoles,
} from "@/lib/nkx/batch-actions";
import { createUndoStack, pushUndoState, undo } from "@/lib/nkx/undo-stack";
import {
  applyHistoryState,
  captureHistoryState,
} from "@/lib/nkx/workspace-history";
import { OUTLINE_LIGHT_COLOR } from "@/lib/nkx/pixel-effects";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

const baseOptions: ThemeBuildOptions = {
  themeName: "BatchTest",
  comment: "",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
};

function makeItem(
  id: string,
  fileName: string,
  overrides?: Partial<LoadedCursorItem>
): LoadedCursorItem {
  const px = new Uint8ClampedArray(16 * 16 * 4);
  px[3] = 255;
  return {
    id,
    fileName,
    relativePath: fileName,
    fileSize: 256,
    status: "parsed",
    rawSizes: [16],
    detectedRole: "left_ptr",
    assignedRole: "left_ptr",
    matchSource: "filename",
    isExtra: false,
    animation: {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 16,
          frames: [
            {
              width: 16,
              height: 16,
              hotspotX: 0,
              hotspotY: 15,
              delayMs: 0,
              rgbaPixels: px,
            },
          ],
        },
      ],
    },
    ...overrides,
  };
}

describe("batch-actions", () => {
  it("nudges hotspots in raw coordinates and clamps inside frame bounds", () => {
    const items = [
      makeItem("a", "Normal.cur"),
      makeItem("b", "Link.cur", {
        assignedRole: "hand2",
        detectedRole: "hand2",
      }),
    ];
    const res = nudgeSelectedHotspots(items, {}, new Set(["a"]), -1, 1);
    expect(res.changedCount).toBe(0); // already clamped at (0, 15)

    const res2 = nudgeSelectedHotspots(items, {}, new Set(["a", "b"]), 2, -3);
    expect(res2.changedCount).toBe(2);
    expect(res2.items[0].animation!.sizes[0].frames[0].hotspotX).toBe(2);
    expect(res2.items[0].animation!.sizes[0].frames[0].hotspotY).toBe(12);
    expect(res2.items[1].animation!.sizes[0].frames[0].hotspotX).toBe(2);
    expect(res2.items[1].animation!.sizes[0].frames[0].hotspotY).toBe(12);
  });

  it("removes only selected unmapped items and prunes stale primaryByRole entries", () => {
    const items = [
      makeItem("m1", "Normal.cur", {
        assignedRole: "left_ptr",
        isExtra: false,
      }),
      makeItem("e1", "ExtraA.cur", {
        assignedRole: "extras",
        detectedRole: undefined,
        matchSource: "unmapped",
        isExtra: true,
      }),
      makeItem("e2", "ExtraB.cur", {
        assignedRole: "extras",
        detectedRole: undefined,
        matchSource: "unmapped",
        isExtra: true,
      }),
    ];
    const res = removeUnmappedItems(
      items,
      { left_ptr: "m1", hand2: "e1" },
      new Set(["m1", "e1"])
    );
    expect(res.changedCount).toBe(1);
    expect(res.items.map((i) => i.id)).toEqual(["m1", "e2"]);
    expect(res.primaryByRole).toEqual({ left_ptr: "m1" });
  });

  it("resets selected roles to detectedRole while preserving fallback items", () => {
    const items = [
      makeItem("a", "Normal.cur", {
        detectedRole: "left_ptr",
        assignedRole: "hand2",
        matchSource: "manual",
      }),
      makeItem("fb", "watch (fallback)", {
        detectedRole: "watch",
        assignedRole: "watch",
        matchSource: "fallback",
        isGeneratedFallback: true,
        fallbackSourceLabel: "Procedural fallback",
      }),
      makeItem("u", "Custom.cur", {
        detectedRole: undefined,
        assignedRole: "xterm",
        matchSource: "manual",
        isExtra: false,
      }),
    ];

    const res = resetSelectedRoles(
      items,
      { hand2: "a" },
      new Set(["a", "fb", "u"])
    );
    expect(res.changedCount).toBe(2);
    expect(res.items[0].assignedRole).toBe("left_ptr");
    expect(res.items[0].matchSource).toBe("filename");
    expect(res.items[1].matchSource).toBe("fallback");
    expect(res.items[2].assignedRole).toBe("extras");
    expect(res.items[2].isExtra).toBe(true);
    expect(res.primaryByRole).toEqual({});
  });

  it("applies scaling override and pixel effects atomically in 1 undo step", () => {
    const items = [
      makeItem("a", "Normal.cur"),
      makeItem("b", "Link.cur", {
        assignedRole: "hand2",
        detectedRole: "hand2",
      }),
    ];
    const pool = new Map(items.map((i) => [i.id, i]));
    const baseStack = createUndoStack(
      captureHistoryState(items, {}, baseOptions)
    );

    const applied = applyScalingAndEffectsToSelected(
      items,
      {},
      new Set(["a", "b"]),
      {
        scalingOverride: "nearest",
        applyPixelEffects: true,
        pixelEffects: {
          invertRgb: true,
          outlineMode: "light",
          outlineColor: OUTLINE_LIGHT_COLOR,
          outlineWidth: 1,
          outlineConnectivity: 8,
        },
      }
    );
    expect(applied.changedCount).toBe(2);
    expect(applied.items[0].scalingOverride).toBe("nearest");
    expect(applied.items[1].pixelEffects?.invertRgb).toBe(true);

    // 1x Undo restores both items back to defaults without cloning pixel buffers
    const afterPush = pushUndoState(
      baseStack,
      captureHistoryState(applied.items, applied.primaryByRole, baseOptions)
    );
    const undone = applyHistoryState(
      undo(afterPush).present,
      pool,
      baseOptions
    );
    expect(undone.items[0].scalingOverride).toBe("follow");
    expect(undone.items[0].pixelEffects).toBeUndefined();
    expect(undone.items[1].scalingOverride).toBe("follow");
    expect(undone.items[1].pixelEffects).toBeUndefined();
    expect(undone.items[0].animation!.sizes[0].frames[0].rgbaPixels).toBe(
      items[0].animation!.sizes[0].frames[0].rgbaPixels
    );
  });
});
