import { describe, expect, it } from "vitest";
import {
  PREFLIGHT_STRONG_WARN_BYTES,
  PREFLIGHT_WARN_BYTES,
  estimateUncompressedXcursorBytes,
  preferAniForDuplicateRoles,
  removeStaticDuplicatesPreferringAni,
  runPreflightCheck,
} from "@/lib/nkx/preflight";
import type { LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

const baseOptions: ThemeBuildOptions = {
  themeName: "CheckTheme",
  comment: "Test",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
};

function makeOpaquePixels(width: number, height: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(width * height * 4);
  px[0] = 255;
  px[3] = 255;
  return px;
}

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
              rgbaPixels: makeOpaquePixels(64, 64),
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
    expect(report.validCount).toBe(0);
    expect(report.failedCount).toBe(0);
    expect(report.estimatedBytes).toBe(0);
    expect(report.issues[0].code).toBe("NO_VALID_CURSORS");
  });

  it("treats all-failed files as fatal NO_VALID_CURSORS error", () => {
    const report = runPreflightCheck(
      [
        {
          id: "err-1",
          fileName: "broken.ani",
          relativePath: "broken.ani",
          fileSize: 12,
          status: "error",
          errorMessage: "Corrupt RIFF header",
          assignedRole: "extras",
          matchSource: "unmapped",
          isExtra: true,
        },
      ],
      baseOptions
    );

    expect(report.ready).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.warningCount).toBe(0);
    expect(report.validCount).toBe(0);
    expect(report.failedCount).toBe(1);
    expect(report.issues[0].code).toBe("NO_VALID_CURSORS");
    expect(report.issues[0].severity).toBe("error");
    expect(report.issues[0].files).toEqual(["broken.ani"]);
  });

  it("classifies mixed valid + failed files as PARTIAL_PARSE_ERRORS warning", () => {
    const report = runPreflightCheck(
      [
        makeItem({ id: "ok-1", fileName: "normal.cur", assignedRole: "left_ptr" }),
        {
          id: "err-1",
          fileName: "broken.cur",
          relativePath: "broken.cur",
          fileSize: 8,
          status: "error",
          errorMessage: "Invalid CUR header",
          assignedRole: "extras",
          matchSource: "unmapped",
          isExtra: true,
        },
      ],
      baseOptions
    );

    expect(report.ready).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.validCount).toBe(1);
    expect(report.failedCount).toBe(1);
    expect(report.warningCount).toBeGreaterThanOrEqual(1);

    const partialIssue = report.issues.find((i) => i.code === "PARTIAL_PARSE_ERRORS");
    expect(partialIssue).toBeDefined();
    expect(partialIssue?.severity).toBe("warning");
    expect(partialIssue?.message).toContain("1 file failed to decode");
    expect(partialIssue?.message).toContain("1 valid cursor");
    expect(partialIssue?.files).toEqual(["broken.cur"]);
  });

  it("does NOT trigger ZERO_DELAY_ANIMATION or TRANSPARENT_FRAME on a valid static .cur with delayMs 0", () => {
    const report = runPreflightCheck(
      [makeItem({ id: "static-1", fileName: "normal.cur", assignedRole: "left_ptr" })],
      baseOptions
    );
    const codes = report.issues.map((i) => i.code);
    expect(codes).not.toContain("ZERO_DELAY_ANIMATION");
    expect(codes).not.toContain("TRANSPARENT_FRAME");
    expect(codes).not.toContain("SLOW_ANIMATION_DELAY");
    expect(codes).not.toContain("SYSTEM_THEME_NAME_COLLISION");
    expect(codes).not.toContain("LARGE_UNCOMPRESSED_SIZE");
  });

  it("flags 100% transparent frames, animated 0ms delays, and >2000ms slow delays", () => {
    const items: LoadedCursorItem[] = [
      makeItem({
        id: "t1",
        fileName: "empty.cur",
        assignedRole: "left_ptr",
        animation: {
          sourceFormat: "CUR",
          sizes: [
            {
              nominalSize: 32,
              frames: [
                {
                  width: 32,
                  height: 32,
                  hotspotX: 0,
                  hotspotY: 0,
                  delayMs: 0,
                  rgbaPixels: new Uint8ClampedArray(32 * 32 * 4),
                },
              ],
            },
          ],
        },
      }),
      makeItem({
        id: "a1",
        fileName: "spin.ani",
        assignedRole: "watch",
        animation: {
          sourceFormat: "ANI",
          sizes: [
            {
              nominalSize: 32,
              frames: [
                {
                  width: 32,
                  height: 32,
                  hotspotX: 16,
                  hotspotY: 16,
                  delayMs: 0,
                  rgbaPixels: makeOpaquePixels(32, 32),
                },
                {
                  width: 32,
                  height: 32,
                  hotspotX: 16,
                  hotspotY: 16,
                  delayMs: 2500,
                  rgbaPixels: makeOpaquePixels(32, 32),
                },
              ],
            },
          ],
        },
      }),
    ];

    const report = runPreflightCheck(items, baseOptions);
    const transparent = report.issues.find((i) => i.code === "TRANSPARENT_FRAME");
    const zeroDelay = report.issues.find((i) => i.code === "ZERO_DELAY_ANIMATION");
    const slowDelay = report.issues.find((i) => i.code === "SLOW_ANIMATION_DELAY");

    expect(transparent?.severity).toBe("warning");
    expect(transparent?.files).toEqual(["empty.cur"]);
    expect(transparent?.message).toContain("frame 0");

    expect(zeroDelay?.severity).toBe("info");
    expect(zeroDelay?.message).toContain("16 ms floor");
    expect(zeroDelay?.files).toEqual(["spin.ani"]);

    expect(slowDelay?.severity).toBe("warning");
    expect(slowDelay?.files).toEqual(["spin.ani"]);
  });

  it("warns on system theme name collisions including Bibata-* and space-normalized names", () => {
    for (const badName of [
      "default",
      "Adwaita",
      "Breeze_Snow",
      "DMZ White",
      "Bibata-Modern-Ice",
    ]) {
      const report = runPreflightCheck([makeItem({})], {
        ...baseOptions,
        themeName: badName,
      });
      const collision = report.issues.find(
        (i) => i.code === "SYSTEM_THEME_NAME_COLLISION"
      );
      expect(collision, `Expected collision warning for "${badName}"`).toBeDefined();
      expect(collision?.severity).toBe("warning");
    }
  });

  it("computes uncompressed XCursor payload estimate and warns at 20 MB and 30 MB thresholds", () => {
    // One 32px item normalized to [32, 48, 64] = (32^2 + 48^2 + 64^2) * 4 = 29,696 bytes
    const smallItem = makeItem({
      id: "s1",
      animation: {
        sourceFormat: "CUR",
        sizes: [
          {
            nominalSize: 32,
            frames: [
              {
                width: 32,
                height: 32,
                hotspotX: 0,
                hotspotY: 0,
                delayMs: 0,
                rgbaPixels: makeOpaquePixels(32, 32),
              },
            ],
          },
        ],
      },
    });
    expect(
      estimateUncompressedXcursorBytes([smallItem], {
        ...baseOptions,
        targetSizes: [32, 48, 64],
        allowUpscaling: true,
      })
    ).toBe((32 * 32 + 48 * 48 + 64 * 64) * 4);

    // Build synthetic 600-frame 96x96 item -> 600 * 96 * 96 * 4 = 22,118,400 bytes (> 20 MB)
    const heavyFrames20 = Array.from({ length: 600 }, () => ({
      width: 96,
      height: 96,
      hotspotX: 0,
      hotspotY: 0,
      delayMs: 60,
      rgbaPixels: makeOpaquePixels(96, 96),
    }));
    const heavy20Report = runPreflightCheck(
      [
        makeItem({
          id: "h20",
          animation: {
            sourceFormat: "ANI",
            sizes: [{ nominalSize: 96, frames: heavyFrames20 }],
          },
        }),
      ],
      { ...baseOptions, linuxFriendly: true, targetSizes: [96] }
    );
    expect(heavy20Report.estimatedBytes).toBeGreaterThanOrEqual(PREFLIGHT_WARN_BYTES);
    expect(heavy20Report.estimatedBytes).toBeLessThan(PREFLIGHT_STRONG_WARN_BYTES);
    const warn20 = heavy20Report.issues.find(
      (i) => i.code === "LARGE_UNCOMPRESSED_SIZE"
    );
    expect(warn20?.severity).toBe("warning");
    expect(heavy20Report.ready).toBe(true);

    // 900 frames at 96px -> 33,177,600 bytes (> 30 MB) triggers strong non-blocking advice
    const heavyFrames30 = Array.from({ length: 900 }, () => ({
      width: 96,
      height: 96,
      hotspotX: 0,
      hotspotY: 0,
      delayMs: 60,
      rgbaPixels: makeOpaquePixels(96, 96),
    }));
    const heavy30Report = runPreflightCheck(
      [
        makeItem({
          id: "h30",
          animation: {
            sourceFormat: "ANI",
            sizes: [{ nominalSize: 96, frames: heavyFrames30 }],
          },
        }),
      ],
      { ...baseOptions, linuxFriendly: true, targetSizes: [96] }
    );
    expect(heavy30Report.estimatedBytes).toBeGreaterThanOrEqual(
      PREFLIGHT_STRONG_WARN_BYTES
    );
    const warn30 = heavy30Report.issues.find(
      (i) => i.code === "LARGE_UNCOMPRESSED_SIZE"
    );
    expect(warn30?.message).toContain("very large");
    expect(warn30?.message).toContain("96px");
    expect(heavy30Report.ready).toBe(true);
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
                  rgbaPixels: makeOpaquePixels(256, 192),
                },
              ],
            },
          ],
        },
      }),
    ];

    const report = runPreflightCheck(items, baseOptions);
    expect(report.ready).toBe(true);
    expect(report.validCount).toBe(3);
    expect(report.failedCount).toBe(0);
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

  it("counts suggested mappings as mapped and emits one SUGGESTED_MAPPINGS info issue", () => {
    const report = runPreflightCheck(
      [
        makeItem({
          id: "s1",
          fileName: "01_normal_select.cur",
          assignedRole: "left_ptr",
          matchSource: "suggested",
          matchReason: 'Matched phrase "normal select"',
        }),
        makeItem({
          id: "s2",
          fileName: "Rin_Busy_v2.ani",
          assignedRole: "watch",
          matchSource: "suggested",
          matchReason: 'Matched token "busy"',
        }),
      ],
      baseOptions
    );

    expect(report.ready).toBe(true);
    expect(report.suggestedCount).toBe(2);
    expect(report.mappedCount).toBe(2);
    expect(report.errorCount).toBe(0);
    const infoIssues = report.issues.filter(
      (i) => i.code === "SUGGESTED_MAPPINGS"
    );
    expect(infoIssues).toHaveLength(1);
    expect(infoIssues[0].severity).toBe("info");
    expect(infoIssues[0].files).toEqual([
      "01_normal_select.cur",
      "Rin_Busy_v2.ani",
    ]);
  });

  it("names the primary winner in DUPLICATE_ROLE warning and falls back safely on stale primaryByRole", () => {
    const items = [
      makeItem({ id: "a", fileName: "First.cur", assignedRole: "hand2" }),
      makeItem({ id: "b", fileName: "Second.cur", assignedRole: "hand2" }),
    ];

    const withPreferred = runPreflightCheck(items, {
      ...baseOptions,
      primaryByRole: { hand2: "b" },
    });
    const dupPreferred = withPreferred.issues.find(
      (i) => i.code === "DUPLICATE_ROLE"
    );
    expect(dupPreferred?.message).toContain("Second.cur");

    const withStale = runPreflightCheck(items, {
      ...baseOptions,
      primaryByRole: { hand2: "missing-id" },
    });
    const dupStale = withStale.issues.find((i) => i.code === "DUPLICATE_ROLE");
    expect(dupStale?.message).toContain("First.cur");
  });

  it("counts fallback roles as mapped, clears missingCoreRoles, and emits one FALLBACK_ROLES info issue", () => {
    const coreItems = [
      "left_ptr",
      "hand2",
      "xterm",
      "watch",
      "left_ptr_watch",
      "fleur",
      "sb_h_double_arrow",
      "sb_v_double_arrow",
      "crosshair",
      "crossed_circle",
    ].map((role, idx) =>
      makeItem({
        id: idx === 0 ? "real-ptr" : `fallback:${role}`,
        fileName: idx === 0 ? "Normal.cur" : `${role} (fallback)`,
        assignedRole: role,
        matchSource: idx === 0 ? "filename" : "fallback",
        isGeneratedFallback: idx !== 0,
      })
    );

    const report = runPreflightCheck(coreItems, baseOptions);
    expect(report.missingCoreRoles).toEqual([]);
    expect(report.fallbackCount).toBe(9);
    expect(report.mappedCount).toBe(10);
    const fbIssue = report.issues.find((i) => i.code === "FALLBACK_ROLES");
    expect(fbIssue?.severity).toBe("info");
    expect(fbIssue?.files).toHaveLength(9);
    expect(report.issues.some((i) => i.code === "MISSING_CORE_ROLES")).toBe(
      false
    );
  });

  it("detects mixed .ani and static duplicates and supports Prefer .ani + Remove duplicate .cur", () => {
    const staticWait = makeItem({
      id: "cur-wait",
      fileName: "BusyStatic.cur",
      assignedRole: "watch",
    });
    const aniWait = makeItem({
      id: "ani-wait",
      fileName: "BusyAnim.ani",
      assignedRole: "watch",
      animation: {
        sourceFormat: "ANI",
        sizes: [
          {
            nominalSize: 32,
            frames: [
              {
                width: 32,
                height: 32,
                hotspotX: 16,
                hotspotY: 16,
                delayMs: 80,
                rgbaPixels: makeOpaquePixels(32, 32),
              },
              {
                width: 32,
                height: 32,
                hotspotX: 16,
                hotspotY: 16,
                delayMs: 80,
                rgbaPixels: makeOpaquePixels(32, 32),
              },
            ],
          },
        ],
      },
    });
    const staticOnlyDupA = makeItem({
      id: "cur-ptr-1",
      fileName: "NormalA.cur",
      assignedRole: "left_ptr",
    });
    const staticOnlyDupB = makeItem({
      id: "cur-ptr-2",
      fileName: "NormalB.cur",
      assignedRole: "left_ptr",
    });

    const report = runPreflightCheck(
      [staticWait, aniWait, staticOnlyDupA, staticOnlyDupB],
      baseOptions
    );
    expect(report.aniDuplicateRoles).toHaveLength(1);
    expect(report.aniDuplicateRoles[0].role).toBe("watch");
    expect(report.aniDuplicateRoles[0].preferredAniId).toBe("ani-wait");
    expect(report.aniDuplicateRoles[0].currentPrimaryIsAni).toBe(false);
    expect(report.aniDuplicateRoles[0].staticDuplicateIds).toEqual(["cur-wait"]);

    const preferred = preferAniForDuplicateRoles(
      [staticWait, aniWait, staticOnlyDupA, staticOnlyDupB],
      {}
    );
    expect(preferred.changedCount).toBe(1);
    expect(preferred.primaryByRole.watch).toBe("ani-wait");

    const cleaned = removeStaticDuplicatesPreferringAni(
      [staticWait, aniWait, staticOnlyDupA, staticOnlyDupB],
      { watch: "cur-wait", left_ptr: "cur-ptr-1" }
    );
    expect(cleaned.removedCount).toBe(1);
    expect(cleaned.items.map((i) => i.id)).toEqual([
      "ani-wait",
      "cur-ptr-1",
      "cur-ptr-2",
    ]);
    expect(cleaned.primaryByRole.watch).toBe("ani-wait");
    expect(cleaned.primaryByRole.left_ptr).toBe("cur-ptr-1");
  });
});
