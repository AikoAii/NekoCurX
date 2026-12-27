import { describe, expect, it } from "vitest";
import compatAliases from "@/assets/compat_aliases.json";
import {
  AUTO_FILL_ROLES,
  clearFallbackRoles,
  generateFallbackItems,
  generateGeometricFallbackFrame,
} from "@/lib/nkx/auto-fill";
import type { LoadedCursorItem } from "@/lib/nkx/types";

function makeRealItem(id: string, fileName: string, role: string): LoadedCursorItem {
  const px = new Uint8ClampedArray(32 * 32 * 4);
  px[0] = 255;
  px[3] = 255;
  return {
    id,
    fileName,
    relativePath: fileName,
    fileSize: px.byteLength,
    status: "parsed",
    rawSizes: [32],
    detectedRole: role,
    assignedRole: role,
    matchSource: "filename",
    isExtra: false,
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

describe("auto-fill", () => {
  it("covers all 15 standard roles from assets/compat_aliases.json with non-transparent 32x32 sprites", () => {
    const aliasRoles = Object.keys(compatAliases).sort();
    expect([...AUTO_FILL_ROLES].sort()).toEqual(aliasRoles);

    for (const role of AUTO_FILL_ROLES) {
      const frame = generateGeometricFallbackFrame(role);
      expect(frame.width).toBe(32);
      expect(frame.height).toBe(32);
      expect(frame.hotspotX).toBeGreaterThanOrEqual(0);
      expect(frame.hotspotX).toBeLessThan(32);
      expect(frame.hotspotY).toBeGreaterThanOrEqual(0);
      expect(frame.hotspotY).toBeLessThan(32);
      let opaqueCount = 0;
      for (let i = 3; i < frame.rgbaPixels.length; i += 4) {
        if (frame.rgbaPixels[i] > 0) opaqueCount++;
      }
      expect(opaqueCount, `Role ${role} fallback should have visible pixels`).toBeGreaterThan(20);
    }
  });

  it("borrows matching theme cursors first in smart mode and never overwrites existing items", () => {
    const existing = [makeRealItem("ptr", "Normal.cur", "left_ptr")];
    const smart = generateFallbackItems(existing, "smart");
    expect(smart.addedItems).toHaveLength(14);
    expect(smart.borrowedCount).toBeGreaterThan(0);
    expect(smart.geometricCount).toBeGreaterThan(0);
    expect(smart.addedItems.every((i) => i.matchSource === "fallback")).toBe(true);
    expect(smart.addedItems.every((i) => i.isGeneratedFallback)).toBe(true);
    expect(smart.addedItems.some((i) => i.assignedRole === "left_ptr")).toBe(false);

    // Calling again is idempotent when all 15 roles are occupied
    const second = generateFallbackItems([...existing, ...smart.addedItems], "smart");
    expect(second.addedItems).toHaveLength(0);
  });

  it("supports borrow-only and geometric-only strategies cleanly", () => {
    const existing = [makeRealItem("ptr", "Normal.cur", "left_ptr")];
    const borrowOnly = generateFallbackItems(existing, "borrow");
    expect(borrowOnly.geometricCount).toBe(0);
    expect(borrowOnly.borrowedCount).toBeGreaterThan(0);
    expect(borrowOnly.skippedCount).toBeGreaterThan(0);

    const geoOnly = generateFallbackItems(existing, "geometric");
    expect(geoOnly.borrowedCount).toBe(0);
    expect(geoOnly.geometricCount).toBe(14);
  });

  it("removes only generated fallback items via clearFallbackRoles", () => {
    const existing = [makeRealItem("ptr", "Normal.cur", "left_ptr")];
    const filled = generateFallbackItems(existing, "smart");
    const combined = [...existing, ...filled.addedItems];
    const cleared = clearFallbackRoles(combined, {
      left_ptr: "ptr",
      watch: "fallback:watch",
    });
    expect(cleared.removedCount).toBe(14);
    expect(cleared.items.map((i) => i.id)).toEqual(["ptr"]);
    expect(cleared.primaryByRole).toEqual({ left_ptr: "ptr" });
  });
});
