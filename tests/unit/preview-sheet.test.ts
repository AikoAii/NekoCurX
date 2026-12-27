import { describe, expect, it } from "vitest";
import {
  PREVIEW_SHEET_PALETTES,
  buildPreviewSheetData,
} from "@/lib/nkx/preview-sheet";
import { CORE_SLOT_ROLES } from "@/lib/nkx/slot-board";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

function makeCursorItem(
  overrides: Partial<LoadedCursorItem> & { id: string; role: string }
): LoadedCursorItem {
  const w = 8;
  const h = 8;
  const px = new Uint8ClampedArray(w * h * 4);
  // Put an opaque pixel at (2, 2) with bright red so invertRgb/mirror show up clearly
  const i = (2 * w + 2) * 4;
  px[i] = 240;
  px[i + 1] = 20;
  px[i + 2] = 40;
  px[i + 3] = 255;

  return {
    id: overrides.id,
    fileName: overrides.fileName ?? `${overrides.role}.cur`,
    relativePath: overrides.relativePath ?? `${overrides.role}.cur`,
    fileSize: 256,
    status: "parsed",
    assignedRole: overrides.role,
    matchSource: overrides.matchSource ?? "filename",
    isExtra: false,
    isGeneratedFallback: overrides.isGeneratedFallback,
    pixelEffects: overrides.pixelEffects,
    animation: {
      sourceFormat: "CUR",
      numSteps: 1,
      sizes: [
        {
          nominalSize: 8,
          frames: [
            {
              width: w,
              height: h,
              hotspotX: 2,
              hotspotY: 2,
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
  themeName: "Shima Rin/Test",
  author: "Aiko",
  comment: "Demo",
  linuxFriendly: false,
  targetSizes: [24, 32, 48],
  mirrorLeftHanded: false,
};

describe("preview-sheet pure layout and metadata builder", () => {
  it("builds exactly 15 core role cells with safe filename, badges, and footer metadata", () => {
    const items: LoadedCursorItem[] = [
      makeCursorItem({ id: "1", role: "left_ptr", matchSource: "filename" }),
      makeCursorItem({ id: "2", role: "hand2", matchSource: "suggested" }),
      makeCursorItem({
        id: "3",
        role: "watch",
        matchSource: "fallback",
        isGeneratedFallback: true,
      }),
    ];

    const data = buildPreviewSheetData(items, baseOptions, "dark");
    expect(data.fileName).toBe("Shima-Rin-Test-preview.png");
    expect(data.themeName).toBe("Shima Rin/Test");
    expect(data.surface).toBe("dark");
    expect(data.palette).toEqual(PREVIEW_SHEET_PALETTES.dark);
    expect(data.layout.cells).toHaveLength(CORE_SLOT_ROLES.length);
    expect(data.mappedCount).toBe(3);
    expect(data.fallbackCount).toBe(1);
    expect(data.missingCount).toBe(CORE_SLOT_ROLES.length - 3);

    const ptr = data.layout.cells.find((c) => c.role === "left_ptr")!;
    const hand = data.layout.cells.find((c) => c.role === "hand2")!;
    const watch = data.layout.cells.find((c) => c.role === "watch")!;
    const xterm = data.layout.cells.find((c) => c.role === "xterm")!;

    expect(ptr.badge).toBeNull();
    expect(hand.badge).toBe("Suggested");
    expect(watch.badge).toBe("Fallback");
    expect(xterm.badge).toBe("Missing");
    expect(xterm.frame).toBeNull();
  });

  it("applies effective-pipeline pixelEffects and left-handed diagonal swaps", () => {
    const items: LoadedCursorItem[] = [
      makeCursorItem({
        id: "fd",
        role: "fd_double_arrow",
        pixelEffects: {
          invertRgb: true,
          outlineMode: "none",
          outlineColor: "#FFFFFF",
          outlineWidth: 1,
          outlineConnectivity: 8,
        },
      }),
    ];

    const data = buildPreviewSheetData(
      items,
      { ...baseOptions, mirrorLeftHanded: true },
      "light"
    );
    expect(data.leftHanded).toBe(true);

    // bd_double_arrow receives logical fd_double_arrow when mirrored
    const bd = data.layout.cells.find((c) => c.role === "bd_double_arrow")!;
    expect(bd.swapHint).toBe("⇄ fd_double_arrow");
    expect(bd.frame).not.toBeNull();
    // Pixel originally at x=2 mirrored to x=5 inside 8px wide frame, and red=240 inverted to 15
    const mirroredIdx = (2 * 8 + 5) * 4;
    expect(bd.frame!.rgbaPixels[mirroredIdx]).toBe(15);
    expect(bd.frame!.rgbaPixels[mirroredIdx + 3]).toBe(255);
  });

  it("positions all 15 cells cleanly inside the canvas bounds without overlap", () => {
    const data = buildPreviewSheetData([], baseOptions, "light");
    const { width, height, cells } = data.layout;
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(width);
      expect(c.y + c.height).toBeLessThanOrEqual(height);
    }
    // Check pairwise non-overlap
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        const a = cells[i];
        const b = cells[j];
        const overlaps =
          a.x < b.x + b.width &&
          a.x + a.width > b.x &&
          a.y < b.y + b.height &&
          a.y + a.height > b.y;
        expect(overlaps).toBe(false);
      }
    }
  });
});
