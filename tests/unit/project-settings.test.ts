import { describe, expect, it } from "vitest";
import {
  MAX_PROJECT_SETTINGS_BYTES,
  applyProjectSettings,
  checkProjectSettingsFileSize,
  parseProjectSettingsJson,
  serializeProjectSettings,
  type ProjectSettingsOptions,
} from "@/lib/nkx/project-settings";
import type { LoadedCursorItem } from "@/lib/nkx/types";

function makeCursorItem(
  overrides: Partial<LoadedCursorItem> & {
    id: string;
    fileName: string;
    relativePath: string;
    size?: number;
    hotspotX?: number;
    hotspotY?: number;
  }
): LoadedCursorItem {
  const size = overrides.size ?? 32;
  const hotspotX = overrides.hotspotX ?? 1;
  const hotspotY = overrides.hotspotY ?? 2;
  return {
    id: overrides.id,
    fileName: overrides.fileName,
    relativePath: overrides.relativePath,
    fileSize: 1024,
    status: overrides.status ?? "parsed",
    detectedRole: overrides.detectedRole,
    assignedRole: overrides.assignedRole ?? "left_ptr",
    matchSource: overrides.matchSource ?? "inf",
    isExtra: overrides.isExtra ?? false,
    animation: {
      sourceFormat: "CUR",
      numSteps: 1,
      sizes: [
        {
          nominalSize: size,
          frames: [
            {
              width: size,
              height: size,
              hotspotX,
              hotspotY,
              delayMs: 0,
              rgbaPixels: new Uint8ClampedArray(size * size * 4),
            },
          ],
        },
      ],
    },
  };
}

const baseOptions: ProjectSettingsOptions = {
  themeName: "Shima Rin",
  author: "AikoAii",
  comment: "Pixel art pack",
  inherits: "Adwaita",
  linuxFriendly: true,
  scaleAlgorithm: "nearest",
  targetSizes: [24, 32, 48, 64],
  fitMode: "pad",
  allowUpscaling: true,
  upscaleAlgorithm: "scale2x",
  downscaleAlgorithm: "nearest",
  mirrorLeftHanded: true,
};

describe("project-settings schema, validation, and pure apply helper", () => {
  it("round-trips valid settings cleanly and marks changed roles as manual", () => {
    const items = [
      makeCursorItem({
        id: "1",
        fileName: "Normal.cur",
        relativePath: "Pack/Normal.cur",
        assignedRole: "hand2",
        matchSource: "manual",
        hotspotX: 7,
        hotspotY: 9,
      }),
      makeCursorItem({
        id: "2",
        fileName: "Custom.cur",
        relativePath: "Pack/Custom.cur",
        assignedRole: "extras",
        isExtra: true,
        matchSource: "unmapped",
        hotspotX: 3,
        hotspotY: 4,
      }),
    ];

    const serialized = serializeProjectSettings(items, baseOptions);
    const json = JSON.stringify(serialized);
    const parsed = parseProjectSettingsJson(json);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.settings.version).toBe(3);
    expect(parsed.migratedFromVersion).toBeUndefined();
    expect(parsed.settings.options).toEqual(baseOptions);

    // Apply onto fresh defaults
    const freshItems = [
      makeCursorItem({
        id: "1",
        fileName: "Normal.cur",
        relativePath: "Pack/Normal.cur",
        assignedRole: "left_ptr",
        matchSource: "filename",
        hotspotX: 0,
        hotspotY: 0,
      }),
      makeCursorItem({
        id: "2",
        fileName: "Custom.cur",
        relativePath: "Pack/Custom.cur",
        assignedRole: "crosshair",
        matchSource: "filename",
        hotspotX: 0,
        hotspotY: 0,
      }),
    ];

    const applied = applyProjectSettings(freshItems, parsed.settings);
    expect(applied.appliedCount).toBe(2);
    expect(applied.unmatchedCount).toBe(0);
    expect(applied.clampedCount).toBe(0);
    expect(applied.ignoredAmbiguousCount).toBe(0);

    expect(applied.items[0].assignedRole).toBe("hand2");
    expect(applied.items[0].matchSource).toBe("manual");
    expect(applied.items[0].animation!.sizes[0].frames[0].hotspotX).toBe(7);
    expect(applied.items[0].animation!.sizes[0].frames[0].hotspotY).toBe(9);

    expect(applied.items[1].assignedRole).toBe("extras");
    expect(applied.items[1].isExtra).toBe(true);
    expect(applied.items[1].matchSource).toBe("manual");

    // Ensure input items were not mutated
    expect(freshItems[0].assignedRole).toBe("left_ptr");
    expect(freshItems[0].animation!.sizes[0].frames[0].hotspotX).toBe(0);
  });

  it("rejects oversized files (> 1 MB) before parsing", () => {
    expect(checkProjectSettingsFileSize(MAX_PROJECT_SETTINGS_BYTES).ok).toBe(
      true
    );
    const tooBig = checkProjectSettingsFileSize(MAX_PROJECT_SETTINGS_BYTES + 1);
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.error).toMatch(/1 MB/i);
    }

    const hugeRaw = " ".repeat(MAX_PROJECT_SETTINGS_BYTES + 10);
    expect(parseProjectSettingsJson(hugeRaw).ok).toBe(false);
  });

  it("rejects malformed JSON, non-object roots, and wrong versions", () => {
    expect(parseProjectSettingsJson("{not valid").ok).toBe(false);
    expect(parseProjectSettingsJson("[]").ok).toBe(false);
    expect(parseProjectSettingsJson("null").ok).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({ version: 4, options: baseOptions, overrides: {} })
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({ version: "3", options: baseOptions, overrides: {} })
      ).ok
    ).toBe(false);
  });

  it("migrates valid version 1 settings to version 2 with safe backward-compatible defaults", () => {
    const v1Payload = {
      version: 1,
      options: {
        themeName: "LegacyTheme",
        author: "OldAuthor",
        comment: "Exported with v1.0",
        inherits: "Adwaita",
        linuxFriendly: true,
        scaleAlgorithm: "bicubic",
      },
      overrides: {
        "Normal.cur": { assignedRole: "left_ptr", isExtra: false },
      },
    };
    const parsed = parseProjectSettingsJson(JSON.stringify(v1Payload));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.migratedFromVersion).toBe(1);
    expect(parsed.settings.version).toBe(3);
    expect(parsed.settings.options).toEqual({
      themeName: "LegacyTheme",
      author: "OldAuthor",
      comment: "Exported with v1.0",
      inherits: "Adwaita",
      linuxFriendly: true,
      scaleAlgorithm: "bicubic",
      targetSizes: [32, 48, 64],
      fitMode: "pad",
      allowUpscaling: false,
      upscaleAlgorithm: "nearest",
      downscaleAlgorithm: "bicubic",
      mirrorLeftHanded: false,
    });

    // v1 must still reject unknown v2-only fields & scale2x
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          ...v1Payload,
          options: { ...v1Payload.options, allowUpscaling: true },
        })
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          ...v1Payload,
          options: { ...v1Payload.options, scaleAlgorithm: "scale2x" },
        })
      ).ok
    ).toBe(false);
  });

  it("rejects unknown fields and prototype-pollution keys at every level", () => {
    // Unknown root field
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: {},
          extra: true,
        })
      ).ok
    ).toBe(false);

    // Unknown options field
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, hack: 1 },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    // Unknown override field
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: {
            "Normal.cur": { assignedRole: "left_ptr", badField: 1 },
          },
        })
      ).ok
    ).toBe(false);

    // Dangerous keys (__proto__, constructor, prototype)
    expect(
      parseProjectSettingsJson(
        `{"version":2,"options":${JSON.stringify(baseOptions)},"overrides":{"__proto__":{"isExtra":true}}}`
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: { constructor: { isExtra: true } },
        })
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: {
            "Normal.cur": { hotspotOverrides: { prototype: { x: 1, y: 1 } } },
          },
        })
      ).ok
    ).toBe(false);
  });

  it("rejects invalid roles, invalid scaleAlgorithm/targetSizes/fitMode/downscaleAlgorithm, inconsistent role/isExtra, and invalid coordinates", () => {
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, scaleAlgorithm: "lanczos" },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, downscaleAlgorithm: "scale2x" },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, targetSizes: [32, 32] },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, targetSizes: [16, 32] },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: { ...baseOptions, fitMode: "crop" },
          overrides: {},
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 1,
          options: baseOptions,
          overrides: { "Normal.cur": { assignedRole: "not_a_role" } },
        })
      ).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 1,
          options: baseOptions,
          overrides: {
            "Normal.cur": { assignedRole: "left_ptr", isExtra: true },
          },
        })
      ).ok
    ).toBe(false);

    // Negative / out-of-range coordinates
    for (const badHotspot of [
      { x: -1, y: 0 },
      { x: 0, y: -5 },
      { x: 99999, y: 0 },
      { x: "3", y: 4 },
      { x: null, y: 0 },
    ]) {
      expect(
        parseProjectSettingsJson(
          JSON.stringify({
            version: 1,
            options: baseOptions,
            overrides: {
              "Normal.cur": {
                hotspotOverrides: { "32": badHotspot },
              },
            },
          })
        ).ok
      ).toBe(false);
    }

    // Raw text with NaN / Infinity is rejected by JSON.parse
    expect(
      parseProjectSettingsJson(
        `{"version":1,"options":${JSON.stringify(baseOptions)},"overrides":{"Normal.cur":{"hotspotOverrides":{"32":{"x":NaN,"y":0}}}}}`
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        `{"version":1,"options":${JSON.stringify(baseOptions)},"overrides":{"Normal.cur":{"hotspotOverrides":{"32":{"x":Infinity,"y":0}}}}}`
      ).ok
    ).toBe(false);
  });

  it("clamps oversized hotspots, prefers exact relativePath, handles unique vs ambiguous filename fallbacks, and reports unmatched entries", () => {
    const items = [
      makeCursorItem({
        id: "1",
        fileName: "Unique.cur",
        relativePath: "NewFolder/Unique.cur",
        size: 32,
      }),
      makeCursorItem({
        id: "2",
        fileName: "Dup.cur",
        relativePath: "A/Dup.cur",
        size: 32,
        assignedRole: "left_ptr",
      }),
      makeCursorItem({
        id: "3",
        fileName: "Dup.cur",
        relativePath: "B/Dup.cur",
        size: 32,
        assignedRole: "watch",
      }),
    ];

    const settings = {
      version: 3 as const,
      options: baseOptions,
      overrides: {
        // Should fall back to unique basename even though folder changed
        "OldFolder/Unique.cur": {
          assignedRole: "hand2",
          isExtra: false,
          hotspotOverrides: { "32": { x: 99, y: 12 } },
        },
        // Exact relativePath on A/Dup.cur should apply even though Dup.cur appears twice
        "A/Dup.cur": {
          assignedRole: "crosshair",
          isExtra: false,
        },
        // Ambiguous basename fallback should be skipped safely
        "OtherFolder/Dup.cur": {
          assignedRole: "xterm",
          isExtra: false,
        },
        // Unmatched entry
        "Ghost.cur": {
          assignedRole: "pencil",
          isExtra: false,
        },
      },
    };

    const result = applyProjectSettings(items, settings);
    expect(result.appliedCount).toBe(2);
    expect(result.clampedCount).toBe(1);
    expect(result.ignoredAmbiguousCount).toBe(1);
    expect(result.unmatchedCount).toBe(1);

    expect(result.items[0].assignedRole).toBe("hand2");
    expect(result.items[0].animation!.sizes[0].frames[0].hotspotX).toBe(31);
    expect(result.items[0].animation!.sizes[0].frames[0].hotspotY).toBe(12);

    expect(result.items[1].assignedRole).toBe("crosshair");
    expect(result.items[2].assignedRole).toBe("watch");
  });

  it("round-trips primaryByRole in v2 and rejects it in v1 or with invalid entries", () => {
    const items = [
      makeCursorItem({
        id: "a",
        fileName: "Normal.cur",
        relativePath: "A/Normal.cur",
        assignedRole: "left_ptr",
      }),
      makeCursorItem({
        id: "b",
        fileName: "Normal.cur",
        relativePath: "B/Normal.cur",
        assignedRole: "left_ptr",
      }),
    ];

    const serialized = serializeProjectSettings(items, baseOptions, {
      left_ptr: "b",
    });
    expect(serialized.primaryByRole).toEqual({ left_ptr: "B/Normal.cur" });

    const parsed = parseProjectSettingsJson(JSON.stringify(serialized));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyProjectSettings(items, parsed.settings);
    expect(applied.primaryByRole).toEqual({ left_ptr: "b" });

    // v2 without primaryByRole remains valid
    const withoutPrimary = parseProjectSettingsJson(
      JSON.stringify({ version: 2, options: baseOptions, overrides: {} })
    );
    expect(withoutPrimary.ok).toBe(true);
    if (withoutPrimary.ok) {
      expect(applyProjectSettings(items, withoutPrimary.settings).primaryByRole).toEqual({});
    }

    // v1 must reject primaryByRole
    const v1WithPrimary = parseProjectSettingsJson(
      JSON.stringify({
        version: 1,
        options: {
          themeName: "Old",
          author: "",
          comment: "",
          inherits: "Adwaita",
          linuxFriendly: true,
          scaleAlgorithm: "bilinear",
        },
        overrides: {},
        primaryByRole: { left_ptr: "A/Normal.cur" },
      })
    );
    expect(v1WithPrimary.ok).toBe(false);

    // Invalid role, dangerous key, and empty path must be rejected in v2
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: {},
          primaryByRole: { not_a_role: "A/Normal.cur" },
        })
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        `{"version":2,"options":${JSON.stringify(baseOptions)},"overrides":{},"primaryByRole":{"__proto__":"A/Normal.cur"}}`
      ).ok
    ).toBe(false);
    expect(
      parseProjectSettingsJson(
        JSON.stringify({
          version: 2,
          options: baseOptions,
          overrides: {},
          primaryByRole: { left_ptr: "   " },
        })
      ).ok
    ).toBe(false);
  });

  it("migrates valid version 2 settings to version 3 and rejects v3-only fields in v2", () => {
    const v2Payload = {
      version: 2,
      options: baseOptions,
      overrides: {
        "Normal.cur": { assignedRole: "left_ptr", isExtra: false },
      },
      primaryByRole: { left_ptr: "Normal.cur" },
    };
    const parsed = parseProjectSettingsJson(JSON.stringify(v2Payload));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.migratedFromVersion).toBe(2);
    expect(parsed.settings.version).toBe(3);
    expect(parsed.settings.primaryByRole).toEqual({ left_ptr: "Normal.cur" });

    // v2 must reject v3-only scalingOverride field
    const v2WithV3 = parseProjectSettingsJson(
      JSON.stringify({
        ...v2Payload,
        overrides: {
          "Normal.cur": {
            assignedRole: "left_ptr",
            isExtra: false,
            scalingOverride: "scale2x",
          },
        },
      })
    );
    expect(v2WithV3.ok).toBe(false);
  });

  it("round-trips v3 animationEdits, scalingOverride, and pixelEffects while skipping synthetic fallback items", () => {
    const real = makeCursorItem({
      id: "real",
      fileName: "Busy.ani",
      relativePath: "Pack/Busy.ani",
      assignedRole: "watch",
    });
    real.animationEdits = {
      speedMultiplier: 1.5,
      loopMode: "ping-pong",
      excludedFrameIndices: [1, 3],
      frameDelayOverrides: { 0: 80, 2: 120 },
      autoTrim: true,
    };
    real.scalingOverride = "nearest";
    real.pixelEffects = {
      invertRgb: true,
      outlineMode: "custom",
      outlineColor: "#0f0",
      outlineWidth: 2,
      outlineConnectivity: 4,
    };

    const syntheticFallback = makeCursorItem({
      id: "fb",
      fileName: "fallback-hand2.cur",
      relativePath: "fallback/hand2.cur",
      assignedRole: "hand2",
      matchSource: "fallback",
    });
    syntheticFallback.isGeneratedFallback = true;

    const serialized = serializeProjectSettings(
      [real, syntheticFallback],
      baseOptions,
      { watch: "real", hand2: "fb" }
    );
    expect(serialized.version).toBe(3);
    // Synthetic fallback items are excluded from both overrides and primaryByRole
    expect(Object.keys(serialized.overrides)).toEqual(["Pack/Busy.ani"]);
    expect(serialized.primaryByRole).toEqual({ watch: "Pack/Busy.ani" });

    const parsed = parseProjectSettingsJson(JSON.stringify(serialized));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const freshReal = makeCursorItem({
      id: "real2",
      fileName: "Busy.ani",
      relativePath: "Pack/Busy.ani",
      assignedRole: "watch",
    });
    const freshFallback = makeCursorItem({
      id: "fb2",
      fileName: "Busy.ani", // even with matching basename, synthetic fallback must be skipped
      relativePath: "Pack/Busy.ani",
      assignedRole: "watch",
      matchSource: "fallback",
    });
    freshFallback.isGeneratedFallback = true;

    const applied = applyProjectSettings(
      [freshReal, freshFallback],
      parsed.settings
    );
    expect(applied.appliedCount).toBe(1);
    expect(applied.items[0].animationEdits).toEqual(real.animationEdits);
    expect(applied.items[0].scalingOverride).toBe("nearest");
    expect(applied.items[0].pixelEffects).toEqual({
      invertRgb: true,
      outlineMode: "custom",
      outlineColor: "#00FF00",
      outlineWidth: 2,
      outlineConnectivity: 4,
    });
    expect(applied.items[1].animationEdits).toBeUndefined();
    expect(applied.items[1].scalingOverride).toBeUndefined();
    expect(applied.items[1].pixelEffects).toBeUndefined();
  });

  it("rejects invalid v3 fields (hex color, negative index, delay < 16ms, bad loopMode, proto keys)", () => {
    const baseV3 = (override: Record<string, unknown>) =>
      parseProjectSettingsJson(
        JSON.stringify({
          version: 3,
          options: baseOptions,
          overrides: { "Busy.ani": override },
        })
      );

    expect(
      baseV3({
        pixelEffects: {
          invertRgb: false,
          outlineMode: "custom",
          outlineColor: "not-a-hex",
          outlineWidth: 1,
          outlineConnectivity: 8,
        },
      }).ok
    ).toBe(false);

    expect(
      baseV3({
        animationEdits: {
          speedMultiplier: 1,
          loopMode: "normal",
          excludedFrameIndices: [-1],
          autoTrim: false,
        },
      }).ok
    ).toBe(false);

    expect(
      baseV3({
        animationEdits: {
          speedMultiplier: 1,
          loopMode: "normal",
          excludedFrameIndices: [],
          frameDelayOverrides: { 0: 8 },
          autoTrim: false,
        },
      }).ok
    ).toBe(false);

    expect(
      baseV3({
        animationEdits: {
          speedMultiplier: 1,
          loopMode: "bounce",
          excludedFrameIndices: [],
          autoTrim: false,
        },
      }).ok
    ).toBe(false);

    expect(
      parseProjectSettingsJson(
        `{"version":3,"options":${JSON.stringify(baseOptions)},"overrides":{"Busy.ani":{"animationEdits":{"speedMultiplier":1,"loopMode":"normal","excludedFrameIndices":[],"frameDelayOverrides":{"__proto__":100},"autoTrim":false}}}}`
      ).ok
    ).toBe(false);
  });
});
