import { describe, expect, it } from "vitest";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

const baseOptions: ThemeBuildOptions = {
  themeName: "CheckTheme",
  comment: "Test",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
};

function makeItem(overrides: Partial<LoadedCursorItem>): LoadedCursorItem {
  return {
    id: overrides.id ?? "1",
    fileName: overrides.fileName ?? "normal.cur",
    relativePath: overrides.relativePath ?? "normal.cur",
    fileSize: 100,
    status: "parsed",
    rawSizes: [64],
    assignedRole: "left_ptr",
    matchSource: "filename",
    isExtra: false,
    animation: {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 64,
          frames: [
            {
              width: 64,
              height: 64,
              hotspotX: 0,
              hotspotY: 0,
              delayMs: 0,
              rgbaPixels: new Uint8ClampedArray(64 * 64 * 4),
            },
          ],
        },
      ],
    },
    ...overrides,
  };
}

describe("runPreflightCheck", () => {
  it("flags empty workspace as not ready", () => {
    const report = runPreflightCheck([], baseOptions);
    expect(report.ready).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.issues[0].code).toBe("NO_VALID_CURSORS");
  });

  it("reports duplicate roles, oversized frames, out-of-bounds hotspots, and missing core roles", () => {
    const items: LoadedCursorItem[] = [
      makeItem({ id: "a", fileName: "arrow1.cur", assignedRole: "hand2" }),
      makeItem({ id: "b", fileName: "arrow2.cur", assignedRole: "hand2" }),
      makeItem({
        id: "c",
        fileName: "huge.cur",
        assignedRole: "extras",
        isExtra: true,
        animation: {
          sourceFormat: "CUR",
          sizes: [
            {
              nominalSize: 256,
              frames: [
                {
                  width: 256,
                  height: 192,
                  hotspotX: 300,
                  hotspotY: -1,
                  delayMs: 0,
                  rgbaPixels: new Uint8ClampedArray(256 * 192 * 4),
                },
              ],
            },
          ],
        },
      }),
    ];

    const report = runPreflightCheck(items, baseOptions);
    expect(report.ready).toBe(true);
    expect(report.duplicateRoles).toEqual(["hand2"]);
    expect(report.missingCoreRoles).toContain("left_ptr");
    expect(report.extraCount).toBe(1);
    expect(report.estimatedSymlinks).toBeGreaterThan(0);

    const codes = report.issues.map((i) => i.code);
    expect(codes).toContain("DUPLICATE_ROLE");
    expect(codes).toContain("MISSING_CORE_ROLES");
    expect(codes).toContain("OVERSIZED_CURSOR");
    expect(codes).toContain("NON_SQUARE_FRAME");
    expect(codes).toContain("HOTSPOT_OUT_OF_BOUNDS");
  });
});
