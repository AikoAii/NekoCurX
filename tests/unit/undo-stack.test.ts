import { describe, expect, it } from "vitest";
import {
  DEFAULT_UNDO_MAX_ENTRIES,
  canRedo,
  canUndo,
  clearUndoStack,
  createUndoStack,
  pushUndoState,
  redo,
  shouldCoalesceEdit,
  undo,
} from "@/lib/nkx/undo-stack";
import {
  applyHistoryState,
  captureHistoryState,
  historyFingerprint,
} from "@/lib/nkx/workspace-history";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

const baseOptions: ThemeBuildOptions = {
  themeName: "UndoTheme",
  comment: "Test",
  author: "Aiko",
  linuxFriendly: true,
  targetSizes: [24, 32, 48, 64],
  fitMode: "pad",
  allowUpscaling: true,
  upscaleAlgorithm: "scale2x",
  downscaleAlgorithm: "bilinear",
  mirrorLeftHanded: false,
};

function makeItemWithPixels(id: string, role = "left_ptr"): {
  item: LoadedCursorItem;
  pixels: Uint8ClampedArray;
} {
  const pixels = new Uint8ClampedArray(32 * 32 * 4);
  pixels[0] = 43;
  pixels[1] = 89;
  pixels[2] = 255;
  pixels[3] = 255;
  return {
    pixels,
    item: {
      id,
      fileName: `${id}.cur`,
      relativePath: `${id}.cur`,
      fileSize: pixels.byteLength,
      status: "parsed",
      assignedRole: role,
      matchSource: "filename",
      isExtra: role === "extras",
      animation: {
        sourceFormat: "CUR",
        sizes: [
          {
            nominalSize: 32,
            frames: [
              {
                width: 32,
                height: 32,
                hotspotX: 2,
                hotspotY: 3,
                delayMs: 0,
                rgbaPixels: pixels,
              },
            ],
          },
        ],
      },
    },
  };
}

describe("undo-stack (pure bounded history)", () => {
  it("supports push, undo, redo, and truncates future branch on new edit", () => {
    let stack = createUndoStack(0);
    expect(canUndo(stack)).toBe(false);
    expect(canRedo(stack)).toBe(false);

    stack = pushUndoState(stack, 1);
    stack = pushUndoState(stack, 2);
    stack = pushUndoState(stack, 3);
    expect(stack.present).toBe(3);
    expect(canUndo(stack)).toBe(true);
    expect(canRedo(stack)).toBe(false);

    stack = undo(stack);
    expect(stack.present).toBe(2);
    expect(canRedo(stack)).toBe(true);

    stack = undo(stack);
    expect(stack.present).toBe(1);
    expect(stack.future).toEqual([2, 3]);

    // New edit after undo drops [2, 3]
    stack = pushUndoState(stack, 10);
    expect(stack.present).toBe(10);
    expect(stack.future).toEqual([]);
    expect(canRedo(stack)).toBe(false);

    stack = undo(stack);
    expect(stack.present).toBe(1);
    stack = redo(stack);
    expect(stack.present).toBe(10);
  });

  it("enforces maxEntries = 50 bound", () => {
    expect(DEFAULT_UNDO_MAX_ENTRIES).toBe(50);
    let stack = createUndoStack(0);
    for (let i = 1; i <= 80; i++) {
      stack = pushUndoState(stack, i);
    }
    expect(stack.past).toHaveLength(50);
    expect(stack.present).toBe(80);
    expect(stack.past[0]).toBe(30);
  });

  it("supports clearUndoStack and replacePresent coalescing", () => {
    let stack = createUndoStack("a");
    stack = pushUndoState(stack, "b");
    stack = pushUndoState(stack, "c", { replacePresent: true });
    expect(stack.past).toEqual(["a"]);
    expect(stack.present).toBe("c");

    const cleared = clearUndoStack("fresh");
    expect(cleared.past).toEqual([]);
    expect(cleared.future).toEqual([]);
    expect(cleared.present).toBe("fresh");
  });

  it("coalesces rapid matching keys within the 600ms window only", () => {
    expect(shouldCoalesceEdit("hotspot:a:32", 1000, "hotspot:a:32", 1200)).toBe(true);
    expect(shouldCoalesceEdit("hotspot:a:32", 1000, "hotspot:a:32", 1600)).toBe(false);
    expect(shouldCoalesceEdit("hotspot:a:32", 1000, "hotspot:b:32", 1100)).toBe(false);
    expect(shouldCoalesceEdit(null, 1000, "hotspot:a:32", 1100)).toBe(false);
  });
});

describe("workspace-history (metadata-only snapshots without pixel duplication)", () => {
  it("restores removed items, roles, hotspots, and primaryByRole while reusing exact rgbaPixels buffer references", () => {
    const a = makeItemWithPixels("a", "left_ptr");
    const b = makeItemWithPixels("b", "hand2");
    const pool = new Map<string, LoadedCursorItem>([
      ["a", a.item],
      ["b", b.item],
    ]);

    const initial = captureHistoryState([a.item, b.item], { left_ptr: "a" }, baseOptions);
    // Snapshot itself must not serialize or hold Uint8ClampedArray references
    expect(JSON.stringify(initial)).not.toContain("rgbaPixels");

    const editedItems: LoadedCursorItem[] = [
      {
        ...a.item,
        assignedRole: "watch",
        matchSource: "manual",
        animation: {
          ...a.item.animation!,
          sizes: [
            {
              nominalSize: 32,
              frames: [
                {
                  ...a.item.animation!.sizes[0].frames[0],
                  hotspotX: 14,
                  hotspotY: 18,
                },
              ],
            },
          ],
        },
      },
    ];
    const afterEdit = captureHistoryState(editedItems, {}, {
      ...baseOptions,
      mirrorLeftHanded: true,
    });

    let stack = createUndoStack(initial);
    stack = pushUndoState(stack, afterEdit);

    // Undo back to initial state
    stack = undo(stack);
    const restored = applyHistoryState(stack.present, pool, {
      ...baseOptions,
      themeName: "RenamedByUser",
    });

    expect(restored.items).toHaveLength(2);
    expect(restored.items[0].assignedRole).toBe("left_ptr");
    expect(restored.items[0].animation!.sizes[0].frames[0].hotspotX).toBe(2);
    expect(restored.items[0].animation!.sizes[0].frames[0].rgbaPixels).toBe(a.pixels);
    expect(restored.items[1].animation!.sizes[0].frames[0].rgbaPixels).toBe(b.pixels);
    expect(restored.primaryByRole).toEqual({ left_ptr: "a" });
    expect(restored.options.mirrorLeftHanded).toBe(false);
    // Free-text option stays preserved across undo
    expect(restored.options.themeName).toBe("RenamedByUser");
    expect(historyFingerprint(stack.present)).toBe(historyFingerprint(initial));

    // Redo back to edited state still reuses the exact same pixel buffer
    stack = redo(stack);
    const redone = applyHistoryState(stack.present, pool, restored.options);
    expect(redone.items).toHaveLength(1);
    expect(redone.items[0].assignedRole).toBe("watch");
    expect(redone.items[0].animation!.sizes[0].frames[0].hotspotX).toBe(14);
    expect(redone.items[0].animation!.sizes[0].frames[0].rgbaPixels).toBe(a.pixels);
    expect(redone.options.mirrorLeftHanded).toBe(true);
  });

  it("restores animationEdits and scalingOverride via Undo/Redo without cloning rgbaPixels", () => {
    const a = makeItemWithPixels("a", "left_ptr");
    const pool = new Map<string, LoadedCursorItem>([["a", a.item]]);
    const initial = captureHistoryState([a.item], {}, baseOptions);

    const editedItem: LoadedCursorItem = {
      ...a.item,
      scalingOverride: "nearest",
      animationEdits: {
        speedMultiplier: 1.5,
        loopMode: "ping-pong",
        excludedFrameIndices: [1],
        frameDelayOverrides: { 0: 45 },
        autoTrim: true,
      },
    };
    const afterEdit = captureHistoryState([editedItem], {}, baseOptions);
    expect(historyFingerprint(afterEdit)).not.toBe(historyFingerprint(initial));

    let stack = createUndoStack(initial);
    stack = pushUndoState(stack, afterEdit);

    stack = undo(stack);
    const undone = applyHistoryState(stack.present, pool, baseOptions);
    expect(undone.items[0].animationEdits).toBeUndefined();
    expect(undone.items[0].scalingOverride).toBe("follow");
    expect(undone.items[0].animation!.sizes[0].frames[0].rgbaPixels).toBe(a.pixels);

    stack = redo(stack);
    const redone = applyHistoryState(stack.present, pool, baseOptions);
    expect(redone.items[0].scalingOverride).toBe("nearest");
    expect(redone.items[0].animationEdits).toEqual({
      speedMultiplier: 1.5,
      loopMode: "ping-pong",
      excludedFrameIndices: [1],
      frameDelayOverrides: { 0: 45 },
      autoTrim: true,
    });
    expect(redone.items[0].animation!.sizes[0].frames[0].rgbaPixels).toBe(a.pixels);
  });
});
