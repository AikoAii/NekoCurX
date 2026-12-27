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
    expect(report.validCount).toBe(0);
    expect(report.failedCount).toBe(0);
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
});
