import {
  MAX_SPEED_MULTIPLIER,
  MIN_SPEED_MULTIPLIER,
  isDefaultAnimationEdits,
  normalizeAnimationEdits,
} from "./animation-edits";
import { linuxCursorRoles } from "./detector";
import {
  MAX_BRIGHTNESS_PCT,
  MAX_HUE_ROTATE_DEG,
  MAX_SATURATION_PCT,
  MAX_TINT_STRENGTH_PCT,
  MIN_BRIGHTNESS_PCT,
  MIN_HUE_ROTATE_DEG,
  MIN_SATURATION_PCT,
  MIN_TINT_STRENGTH_PCT,
  compactPixelEffects,
  isDefaultPixelEffects,
  sanitizeHexColor,
} from "./pixel-effects";
import {
  DEFAULT_TARGET_SIZES,
  MIN_FRAME_DELAY_MS,
  TARGET_CURSOR_SIZES,
  type AnimationEditSettings,
  type DownscaleAlgorithm,
  type FitMode,
  type LoadedCursorItem,
  type LoopMode,
  type OutlineMode,
  type PixelEffectSettings,
  type ScaleAlgorithm,
  type ScalingOverride,
  type TargetCursorSize,
  type ThemeBuildOptions,
} from "./types";

export const LEGACY_PROJECT_SETTINGS_VERSION = 1 as const;
export const LEGACY_PROJECT_SETTINGS_V2_VERSION = 2 as const;
export const PROJECT_SETTINGS_VERSION = 3 as const;
export const MAX_PROJECT_SETTINGS_BYTES = 1024 * 1024; // 1 MB

const MAX_SHORT_STRING_LENGTH = 256;
const MAX_COMMENT_LENGTH = 1024;
const MAX_OVERRIDE_KEY_LENGTH = 512;
const MAX_OVERRIDE_ENTRIES = 1024;
const MAX_HOTSPOT_SIZE_ENTRIES = 32;
const MAX_HOTSPOT_COORD = 4096;
const MAX_FRAME_INDEX = 4096;
const MAX_FRAME_OVERRIDE_ENTRIES = 512;
const MAX_FRAME_DELAY_MS = 60000;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_DOWNSCALE_ALGORITHMS = new Set<DownscaleAlgorithm>([
  "bilinear",
  "nearest",
  "bicubic",
]);
const VALID_SCALE_ALGORITHMS = new Set<ScaleAlgorithm>([
  "bilinear",
  "nearest",
  "bicubic",
  "scale2x",
]);
const VALID_SCALING_OVERRIDES = new Set<ScalingOverride>([
  "follow",
  "bilinear",
  "nearest",
  "bicubic",
  "scale2x",
]);
const VALID_LOOP_MODES = new Set<LoopMode>(["normal", "reverse", "ping-pong"]);
const VALID_OUTLINE_MODES = new Set<OutlineMode>([
  "none",
  "light",
  "dark",
  "custom",
]);
const VALID_FIT_MODES = new Set<FitMode>(["pad", "stretch"]);
const VALID_TARGET_SIZES = new Set<number>(TARGET_CURSOR_SIZES);
const VALID_ROLES = new Set<string>([...linuxCursorRoles, "extras"]);
const VALID_PRIMARY_ROLES = new Set<string>(linuxCursorRoles);
const NOMINAL_SIZE_KEY_RE = /^[1-9]\d{0,3}$/;
const FRAME_INDEX_KEY_RE = /^(0|[1-9]\d{0,3})$/;
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const V1_ROOT_ALLOWED_KEYS = new Set(["version", "options", "overrides"]);
const V2_ROOT_ALLOWED_KEYS = new Set([
  "version",
  "options",
  "overrides",
  "primaryByRole",
]);
const V1_OPTIONS_ALLOWED_KEYS = new Set([
  "themeName",
  "author",
  "comment",
  "inherits",
  "linuxFriendly",
  "scaleAlgorithm",
]);
const V2_OPTIONS_ALLOWED_KEYS = new Set([
  "themeName",
  "author",
  "comment",
  "inherits",
  "linuxFriendly",
  "scaleAlgorithm",
  "targetSizes",
  "fitMode",
  "allowUpscaling",
  "upscaleAlgorithm",
  "downscaleAlgorithm",
  "mirrorLeftHanded",
]);
const LEGACY_OVERRIDE_ALLOWED_KEYS = new Set([
  "assignedRole",
  "isExtra",
  "hotspotOverrides",
]);
const V3_OVERRIDE_ALLOWED_KEYS = new Set([
  "assignedRole",
  "isExtra",
  "hotspotOverrides",
  "animationEdits",
  "scalingOverride",
  "pixelEffects",
]);
const ANIMATION_EDITS_ALLOWED_KEYS = new Set([
  "speedMultiplier",
  "loopMode",
  "excludedFrameIndices",
  "frameDelayOverrides",
  "autoTrim",
]);
const PIXEL_EFFECTS_ALLOWED_KEYS = new Set([
  "invertRgb",
  "outlineMode",
  "outlineColor",
  "outlineWidth",
  "outlineConnectivity",
  "hueRotateDeg",
  "saturationPct",
  "brightnessPct",
  "tintColor",
  "tintStrengthPct",
]);
const HOTSPOT_ALLOWED_KEYS = new Set(["x", "y"]);

export interface ProjectSettingsHotspot {
  x: number;
  y: number;
}

export interface ProjectSettingsItemOverride {
  assignedRole?: string;
  isExtra?: boolean;
  hotspotOverrides?: Record<string, ProjectSettingsHotspot>;
  animationEdits?: AnimationEditSettings;
  scalingOverride?: ScalingOverride;
  pixelEffects?: PixelEffectSettings;
}

export interface ProjectSettingsOptions {
  themeName: string;
  author: string;
  comment: string;
  inherits: string;
  linuxFriendly: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  targetSizes: TargetCursorSize[];
  fitMode: FitMode;
  allowUpscaling: boolean;
  upscaleAlgorithm: ScaleAlgorithm;
  downscaleAlgorithm: DownscaleAlgorithm;
  mirrorLeftHanded: boolean;
}

export interface ProjectSettingsFile {
  version: typeof PROJECT_SETTINGS_VERSION;
  options: ProjectSettingsOptions;
  overrides: Record<string, ProjectSettingsItemOverride>;
  /** Optional map of logical XCursor role -> winning cursor relativePath */
  primaryByRole?: Record<string, string>;
}

export type ParseProjectSettingsResult =
  | {
      ok: true;
      settings: ProjectSettingsFile;
      migratedFromVersion?: 1 | 2;
    }
  | { ok: false; error: string };

export interface ApplyProjectSettingsResult {
  items: LoadedCursorItem[];
  primaryByRole: Record<string, string>;
  appliedCount: number;
  unmatchedCount: number;
  clampedCount: number;
  ignoredAmbiguousCount: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function validateObjectKeys(
  obj: Record<string, unknown>,
  allowedKeys: Set<string>,
  context: string
): string | null {
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (DANGEROUS_KEYS.has(key)) {
      return `Invalid settings file: forbidden key "${key}" in ${context}.`;
    }
    if (!allowedKeys.has(key)) {
      return `Invalid settings file: unknown field "${key}" in ${context}.`;
    }
  }
  return null;
}

function validateStringField(
  obj: Record<string, unknown>,
  key: string,
  maxLength: number,
  context: string
): string | null {
  const val = obj[key];
  if (typeof val !== "string") {
    return `Invalid settings file: "${key}" in ${context} must be a string.`;
  }
  if (val.length > maxLength) {
    return `Invalid settings file: "${key}" in ${context} exceeds maximum length (${maxLength}).`;
  }
  return null;
}

function sanitizeTargetSizes(raw: unknown): TargetCursorSize[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<number>();
  const out: TargetCursorSize[] = [];
  for (const entry of raw) {
    if (
      typeof entry !== "number" ||
      !Number.isInteger(entry) ||
      !VALID_TARGET_SIZES.has(entry) ||
      seen.has(entry)
    ) {
      return null;
    }
    seen.add(entry);
    out.push(entry as TargetCursorSize);
  }
  out.sort((a, b) => a - b);
  return out;
}

function getBaseName(filePath: string): string {
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return slash >= 0 ? filePath.slice(slash + 1) : filePath;
}

function getByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/**
 * Checks raw file byte size before reading or calling JSON.parse.
 */
export function checkProjectSettingsFileSize(
  sizeBytes: number
): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
    return { ok: false, error: "Invalid settings file size." };
  }
  if (sizeBytes > MAX_PROJECT_SETTINGS_BYTES) {
    return {
      ok: false,
      error: "Settings file is too large (maximum allowed size is 1 MB).",
    };
  }
  return { ok: true };
}

/**
 * Serializes current theme export options and parsed cursor overrides into a version 3 JSON object.
 */
export function serializeProjectSettings(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  primaryByRole?: Record<string, string>
): ProjectSettingsFile {
  const overrides: Record<string, ProjectSettingsItemOverride> = {};

  for (const item of items) {
    // Skip synthetic opt-in fallback items so project settings only record real user files.
    if (item.status !== "parsed" || item.isGeneratedFallback) continue;

    const rawKey = (item.relativePath || item.fileName).trim();
    if (!rawKey || DANGEROUS_KEYS.has(rawKey)) continue;

    const isExtra = Boolean(item.isExtra || item.assignedRole === "extras");
    const assignedRole =
      !isExtra && VALID_ROLES.has(item.assignedRole)
        ? item.assignedRole
        : "extras";

    const override: ProjectSettingsItemOverride = {
      assignedRole,
      isExtra,
    };

    if (item.animation && item.animation.sizes.length > 0) {
      const hotspots: Record<string, ProjectSettingsHotspot> = {};
      for (const cs of item.animation.sizes) {
        const frame = cs.frames[0];
        if (!frame) continue;
        const sizeKey = String(Math.round(cs.nominalSize));
        if (!NOMINAL_SIZE_KEY_RE.test(sizeKey)) continue;
        hotspots[sizeKey] = {
          x: Math.max(0, Math.round(frame.hotspotX)),
          y: Math.max(0, Math.round(frame.hotspotY)),
        };
      }
      if (Object.keys(hotspots).length > 0) {
        override.hotspotOverrides = hotspots;
      }
    }

    if (item.animationEdits && !isDefaultAnimationEdits(item.animationEdits)) {
      override.animationEdits = normalizeAnimationEdits(item.animationEdits);
    }

    if (item.scalingOverride && item.scalingOverride !== "follow") {
      override.scalingOverride = item.scalingOverride;
    }

    if (item.pixelEffects && !isDefaultPixelEffects(item.pixelEffects)) {
      override.pixelEffects = compactPixelEffects(item.pixelEffects);
    }

    overrides[rawKey] = override;
  }

  const downscaleAlgorithm: DownscaleAlgorithm =
    options.downscaleAlgorithm &&
    VALID_DOWNSCALE_ALGORITHMS.has(options.downscaleAlgorithm)
      ? options.downscaleAlgorithm
      : options.scaleAlgorithm &&
        VALID_DOWNSCALE_ALGORITHMS.has(
          options.scaleAlgorithm as DownscaleAlgorithm
        )
      ? (options.scaleAlgorithm as DownscaleAlgorithm)
      : "bilinear";

  const upscaleAlgorithm: ScaleAlgorithm =
    options.upscaleAlgorithm &&
    VALID_SCALE_ALGORITHMS.has(options.upscaleAlgorithm)
      ? options.upscaleAlgorithm
      : options.scaleAlgorithm &&
        VALID_SCALE_ALGORITHMS.has(options.scaleAlgorithm)
      ? options.scaleAlgorithm
      : "scale2x";

  const scaleAlgorithm: ScaleAlgorithm =
    options.scaleAlgorithm && VALID_SCALE_ALGORITHMS.has(options.scaleAlgorithm)
      ? options.scaleAlgorithm
      : downscaleAlgorithm;

  const targetSizes =
    options.targetSizes && sanitizeTargetSizes(options.targetSizes)
      ? sanitizeTargetSizes(options.targetSizes)!
      : [...DEFAULT_TARGET_SIZES];

  const fitMode: FitMode =
    options.fitMode && VALID_FIT_MODES.has(options.fitMode)
      ? options.fitMode
      : "pad";

  const serializedPrimaryByRole: Record<string, string> = {};
  if (primaryByRole) {
    const itemById = new Map<string, LoadedCursorItem>();
    for (const item of items) {
      if (item.status === "parsed" && !item.isGeneratedFallback) {
        itemById.set(item.id, item);
      }
    }
    for (const [role, itemId] of Object.entries(primaryByRole)) {
      if (DANGEROUS_KEYS.has(role) || !VALID_PRIMARY_ROLES.has(role)) continue;
      const item = itemById.get(itemId);
      if (!item || item.isExtra || item.assignedRole !== role) continue;
      const pathKey = (item.relativePath || item.fileName).trim();
      if (!pathKey || pathKey.length > MAX_OVERRIDE_KEY_LENGTH) continue;
      serializedPrimaryByRole[role] = pathKey;
    }
  }

  return {
    version: PROJECT_SETTINGS_VERSION,
    options: {
      themeName: options.themeName.slice(0, MAX_SHORT_STRING_LENGTH),
      author: options.author.slice(0, MAX_SHORT_STRING_LENGTH),
      comment: options.comment.slice(0, MAX_COMMENT_LENGTH),
      inherits: (options.inherits ?? "").slice(0, MAX_SHORT_STRING_LENGTH),
      linuxFriendly: Boolean(options.linuxFriendly),
      scaleAlgorithm,
      targetSizes,
      fitMode,
      allowUpscaling: Boolean(options.allowUpscaling),
      upscaleAlgorithm,
      downscaleAlgorithm,
      mirrorLeftHanded: Boolean(options.mirrorLeftHanded),
    },
    overrides,
    ...(Object.keys(serializedPrimaryByRole).length > 0
      ? { primaryByRole: serializedPrimaryByRole }
      : {}),
  };
}

function validateAnimationEdits(
  rawValue: unknown,
  entryKey: string
):
  | { ok: true; animationEdits: AnimationEditSettings }
  | { ok: false; error: string } {
  if (!isPlainObject(rawValue)) {
    return {
      ok: false,
      error: `Invalid settings file: "animationEdits" for "${entryKey}" must be an object.`,
    };
  }
  const keyErr = validateObjectKeys(
    rawValue,
    ANIMATION_EDITS_ALLOWED_KEYS,
    `overrides["${entryKey}"].animationEdits`
  );
  if (keyErr) return { ok: false, error: keyErr };

  if (
    typeof rawValue.speedMultiplier !== "number" ||
    !Number.isFinite(rawValue.speedMultiplier) ||
    rawValue.speedMultiplier < MIN_SPEED_MULTIPLIER ||
    rawValue.speedMultiplier > MAX_SPEED_MULTIPLIER
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "speedMultiplier" for "${entryKey}" must be between ${MIN_SPEED_MULTIPLIER} and ${MAX_SPEED_MULTIPLIER}.`,
    };
  }

  if (
    typeof rawValue.loopMode !== "string" ||
    !VALID_LOOP_MODES.has(rawValue.loopMode as LoopMode)
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "loopMode" for "${entryKey}" must be "normal", "reverse", or "ping-pong".`,
    };
  }

  if (typeof rawValue.autoTrim !== "boolean") {
    return {
      ok: false,
      error: `Invalid settings file: "autoTrim" for "${entryKey}" must be a boolean.`,
    };
  }

  if (
    !Array.isArray(rawValue.excludedFrameIndices) ||
    rawValue.excludedFrameIndices.length > MAX_FRAME_OVERRIDE_ENTRIES
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "excludedFrameIndices" for "${entryKey}" must be an array (max ${MAX_FRAME_OVERRIDE_ENTRIES} entries).`,
    };
  }
  const seenIdx = new Set<number>();
  const excluded: number[] = [];
  for (const idx of rawValue.excludedFrameIndices) {
    if (
      typeof idx !== "number" ||
      !Number.isInteger(idx) ||
      idx < 0 ||
      idx > MAX_FRAME_INDEX ||
      seenIdx.has(idx)
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "excludedFrameIndices" for "${entryKey}" contains an invalid or duplicate frame index.`,
      };
    }
    seenIdx.add(idx);
    excluded.push(idx);
  }
  excluded.sort((a, b) => a - b);

  let frameDelayOverrides: Record<number, number> | undefined;
  if ("frameDelayOverrides" in rawValue) {
    if (!isPlainObject(rawValue.frameDelayOverrides)) {
      return {
        ok: false,
        error: `Invalid settings file: "frameDelayOverrides" for "${entryKey}" must be an object.`,
      };
    }
    const rawDelays = rawValue.frameDelayOverrides;
    const delayKeys = Object.getOwnPropertyNames(rawDelays);
    if (delayKeys.length > MAX_FRAME_OVERRIDE_ENTRIES) {
      return {
        ok: false,
        error: `Invalid settings file: too many frameDelayOverrides entries for "${entryKey}".`,
      };
    }
    const outDelays: Record<number, number> = {};
    for (const k of delayKeys) {
      if (DANGEROUS_KEYS.has(k)) {
        return {
          ok: false,
          error: `Invalid settings file: forbidden key "${k}" in frameDelayOverrides for "${entryKey}".`,
        };
      }
      if (!FRAME_INDEX_KEY_RE.test(k) || Number(k) > MAX_FRAME_INDEX) {
        return {
          ok: false,
          error: `Invalid settings file: invalid frame index key "${k}" in frameDelayOverrides for "${entryKey}".`,
        };
      }
      const val = rawDelays[k];
      if (
        typeof val !== "number" ||
        !Number.isFinite(val) ||
        val < MIN_FRAME_DELAY_MS ||
        val > MAX_FRAME_DELAY_MS
      ) {
        return {
          ok: false,
          error: `Invalid settings file: frame delay "${k}" for "${entryKey}" must be between ${MIN_FRAME_DELAY_MS} and ${MAX_FRAME_DELAY_MS} ms.`,
        };
      }
      outDelays[Number(k)] = Math.round(val);
    }
    if (Object.keys(outDelays).length > 0) {
      frameDelayOverrides = outDelays;
    }
  }

  return {
    ok: true,
    animationEdits: {
      speedMultiplier: Math.round(rawValue.speedMultiplier * 100) / 100,
      loopMode: rawValue.loopMode as LoopMode,
      excludedFrameIndices: excluded,
      ...(frameDelayOverrides ? { frameDelayOverrides } : {}),
      autoTrim: rawValue.autoTrim,
    },
  };
}

function validatePixelEffects(
  rawValue: unknown,
  entryKey: string
):
  | { ok: true; pixelEffects: PixelEffectSettings }
  | { ok: false; error: string } {
  if (!isPlainObject(rawValue)) {
    return {
      ok: false,
      error: `Invalid settings file: "pixelEffects" for "${entryKey}" must be an object.`,
    };
  }
  const keyErr = validateObjectKeys(
    rawValue,
    PIXEL_EFFECTS_ALLOWED_KEYS,
    `overrides["${entryKey}"].pixelEffects`
  );
  if (keyErr) return { ok: false, error: keyErr };

  if (typeof rawValue.invertRgb !== "boolean") {
    return {
      ok: false,
      error: `Invalid settings file: "invertRgb" for "${entryKey}" must be a boolean.`,
    };
  }
  if (
    typeof rawValue.outlineMode !== "string" ||
    !VALID_OUTLINE_MODES.has(rawValue.outlineMode as OutlineMode)
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "outlineMode" for "${entryKey}" must be "none", "light", "dark", or "custom".`,
    };
  }
  if (
    typeof rawValue.outlineColor !== "string" ||
    !HEX_COLOR_RE.test(rawValue.outlineColor.trim())
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "outlineColor" for "${entryKey}" must be a valid hex color (#RGB or #RRGGBB).`,
    };
  }
  if (rawValue.outlineWidth !== 1 && rawValue.outlineWidth !== 2) {
    return {
      ok: false,
      error: `Invalid settings file: "outlineWidth" for "${entryKey}" must be 1 or 2.`,
    };
  }
  if (
    rawValue.outlineConnectivity !== 4 &&
    rawValue.outlineConnectivity !== 8
  ) {
    return {
      ok: false,
      error: `Invalid settings file: "outlineConnectivity" for "${entryKey}" must be 4 or 8.`,
    };
  }

  const pixelEffects: PixelEffectSettings = {
    invertRgb: rawValue.invertRgb,
    outlineMode: rawValue.outlineMode as OutlineMode,
    outlineColor: sanitizeHexColor(rawValue.outlineColor),
    outlineWidth: rawValue.outlineWidth,
    outlineConnectivity: rawValue.outlineConnectivity,
  };

  if ("hueRotateDeg" in rawValue && rawValue.hueRotateDeg !== undefined) {
    if (
      typeof rawValue.hueRotateDeg !== "number" ||
      !Number.isFinite(rawValue.hueRotateDeg) ||
      rawValue.hueRotateDeg < MIN_HUE_ROTATE_DEG ||
      rawValue.hueRotateDeg > MAX_HUE_ROTATE_DEG
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "hueRotateDeg" for "${entryKey}" must be between ${MIN_HUE_ROTATE_DEG} and ${MAX_HUE_ROTATE_DEG}.`,
      };
    }
    pixelEffects.hueRotateDeg = Math.round(rawValue.hueRotateDeg);
  }
  if ("saturationPct" in rawValue && rawValue.saturationPct !== undefined) {
    if (
      typeof rawValue.saturationPct !== "number" ||
      !Number.isFinite(rawValue.saturationPct) ||
      rawValue.saturationPct < MIN_SATURATION_PCT ||
      rawValue.saturationPct > MAX_SATURATION_PCT
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "saturationPct" for "${entryKey}" must be between ${MIN_SATURATION_PCT} and ${MAX_SATURATION_PCT}.`,
      };
    }
    pixelEffects.saturationPct = Math.round(rawValue.saturationPct);
  }
  if ("brightnessPct" in rawValue && rawValue.brightnessPct !== undefined) {
    if (
      typeof rawValue.brightnessPct !== "number" ||
      !Number.isFinite(rawValue.brightnessPct) ||
      rawValue.brightnessPct < MIN_BRIGHTNESS_PCT ||
      rawValue.brightnessPct > MAX_BRIGHTNESS_PCT
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "brightnessPct" for "${entryKey}" must be between ${MIN_BRIGHTNESS_PCT} and ${MAX_BRIGHTNESS_PCT}.`,
      };
    }
    pixelEffects.brightnessPct = Math.round(rawValue.brightnessPct);
  }
  if ("tintColor" in rawValue && rawValue.tintColor !== undefined) {
    if (
      typeof rawValue.tintColor !== "string" ||
      !HEX_COLOR_RE.test(rawValue.tintColor.trim())
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "tintColor" for "${entryKey}" must be a valid hex color (#RGB or #RRGGBB).`,
      };
    }
    pixelEffects.tintColor = sanitizeHexColor(rawValue.tintColor);
  }
  if ("tintStrengthPct" in rawValue && rawValue.tintStrengthPct !== undefined) {
    if (
      typeof rawValue.tintStrengthPct !== "number" ||
      !Number.isFinite(rawValue.tintStrengthPct) ||
      rawValue.tintStrengthPct < MIN_TINT_STRENGTH_PCT ||
      rawValue.tintStrengthPct > MAX_TINT_STRENGTH_PCT
    ) {
      return {
        ok: false,
        error: `Invalid settings file: "tintStrengthPct" for "${entryKey}" must be between ${MIN_TINT_STRENGTH_PCT} and ${MAX_TINT_STRENGTH_PCT}.`,
      };
    }
    pixelEffects.tintStrengthPct = Math.round(rawValue.tintStrengthPct);
  }

  return {
    ok: true,
    pixelEffects: compactPixelEffects(pixelEffects),
  };
}

function validateOverrides(
  rawOverridesValue: unknown,
  allowV3Fields: boolean
):
  | { ok: true; overrides: Record<string, ProjectSettingsItemOverride> }
  | { ok: false; error: string } {
  if (!isPlainObject(rawOverridesValue)) {
    return {
      ok: false,
      error: 'Invalid settings file: "overrides" must be an object.',
    };
  }

  const overrideKeys = Object.getOwnPropertyNames(rawOverridesValue);
  if (overrideKeys.length > MAX_OVERRIDE_ENTRIES) {
    return {
      ok: false,
      error: `Invalid settings file: too many override entries (maximum ${MAX_OVERRIDE_ENTRIES}).`,
    };
  }

  const validatedOverrides: Record<string, ProjectSettingsItemOverride> = {};

  for (const entryKey of overrideKeys) {
    if (DANGEROUS_KEYS.has(entryKey)) {
      return {
        ok: false,
        error: `Invalid settings file: forbidden key "${entryKey}" in overrides.`,
      };
    }
    if (!entryKey.trim() || entryKey.length > MAX_OVERRIDE_KEY_LENGTH) {
      return {
        ok: false,
        error: "Invalid settings file: override key is empty or too long.",
      };
    }

    const rawEntry = rawOverridesValue[entryKey];
    if (!isPlainObject(rawEntry)) {
      return {
        ok: false,
        error: `Invalid settings file: override "${entryKey}" must be an object.`,
      };
    }

    const entryKeyError = validateObjectKeys(
      rawEntry,
      allowV3Fields ? V3_OVERRIDE_ALLOWED_KEYS : LEGACY_OVERRIDE_ALLOWED_KEYS,
      `overrides["${entryKey}"]`
    );
    if (entryKeyError) return { ok: false, error: entryKeyError };

    const validatedEntry: ProjectSettingsItemOverride = {};

    if ("assignedRole" in rawEntry) {
      if (
        typeof rawEntry.assignedRole !== "string" ||
        !VALID_ROLES.has(rawEntry.assignedRole)
      ) {
        return {
          ok: false,
          error: `Invalid settings file: unknown Linux cursor role "${String(rawEntry.assignedRole)}" for "${entryKey}".`,
        };
      }
      validatedEntry.assignedRole = rawEntry.assignedRole;
    }

    if ("isExtra" in rawEntry) {
      if (typeof rawEntry.isExtra !== "boolean") {
        return {
          ok: false,
          error: `Invalid settings file: "isExtra" for "${entryKey}" must be a boolean.`,
        };
      }
      validatedEntry.isExtra = rawEntry.isExtra;
    }

    if (
      validatedEntry.assignedRole !== undefined &&
      validatedEntry.isExtra !== undefined
    ) {
      if (
        (validatedEntry.assignedRole === "extras" && !validatedEntry.isExtra) ||
        (validatedEntry.assignedRole !== "extras" && validatedEntry.isExtra)
      ) {
        return {
          ok: false,
          error: `Invalid settings file: inconsistent "assignedRole" and "isExtra" for "${entryKey}".`,
        };
      }
    }

    if ("hotspotOverrides" in rawEntry) {
      if (!isPlainObject(rawEntry.hotspotOverrides)) {
        return {
          ok: false,
          error: `Invalid settings file: "hotspotOverrides" for "${entryKey}" must be an object.`,
        };
      }

      const rawHotspots = rawEntry.hotspotOverrides;
      const sizeKeys = Object.getOwnPropertyNames(rawHotspots);
      if (sizeKeys.length > MAX_HOTSPOT_SIZE_ENTRIES) {
        return {
          ok: false,
          error: `Invalid settings file: too many hotspot size entries for "${entryKey}".`,
        };
      }

      const validatedHotspots: Record<string, ProjectSettingsHotspot> = {};
      for (const sizeKey of sizeKeys) {
        if (DANGEROUS_KEYS.has(sizeKey)) {
          return {
            ok: false,
            error: `Invalid settings file: forbidden key "${sizeKey}" in hotspotOverrides for "${entryKey}".`,
          };
        }
        if (
          !NOMINAL_SIZE_KEY_RE.test(sizeKey) ||
          Number(sizeKey) > MAX_HOTSPOT_COORD
        ) {
          return {
            ok: false,
            error: `Invalid settings file: invalid size key "${sizeKey}" in hotspotOverrides for "${entryKey}".`,
          };
        }

        const rawHotspot = rawHotspots[sizeKey];
        if (!isPlainObject(rawHotspot)) {
          return {
            ok: false,
            error: `Invalid settings file: hotspot entry "${sizeKey}" for "${entryKey}" must be an object.`,
          };
        }

        const hotspotKeyError = validateObjectKeys(
          rawHotspot,
          HOTSPOT_ALLOWED_KEYS,
          `overrides["${entryKey}"].hotspotOverrides["${sizeKey}"]`
        );
        if (hotspotKeyError) return { ok: false, error: hotspotKeyError };

        if (
          typeof rawHotspot.x !== "number" ||
          typeof rawHotspot.y !== "number" ||
          !Number.isFinite(rawHotspot.x) ||
          !Number.isFinite(rawHotspot.y) ||
          rawHotspot.x < 0 ||
          rawHotspot.y < 0 ||
          rawHotspot.x > MAX_HOTSPOT_COORD ||
          rawHotspot.y > MAX_HOTSPOT_COORD
        ) {
          return {
            ok: false,
            error: `Invalid settings file: hotspot coordinates for "${entryKey}" (${sizeKey}px) must be finite non-negative numbers <= ${MAX_HOTSPOT_COORD}.`,
          };
        }

        validatedHotspots[sizeKey] = {
          x: rawHotspot.x,
          y: rawHotspot.y,
        };
      }

      validatedEntry.hotspotOverrides = validatedHotspots;
    }

    if (allowV3Fields && "animationEdits" in rawEntry) {
      const animRes = validateAnimationEdits(rawEntry.animationEdits, entryKey);
      if (!animRes.ok) return animRes;
      if (!isDefaultAnimationEdits(animRes.animationEdits)) {
        validatedEntry.animationEdits = animRes.animationEdits;
      }
    }

    if (allowV3Fields && "scalingOverride" in rawEntry) {
      if (
        typeof rawEntry.scalingOverride !== "string" ||
        !VALID_SCALING_OVERRIDES.has(rawEntry.scalingOverride as ScalingOverride)
      ) {
        return {
          ok: false,
          error: `Invalid settings file: invalid "scalingOverride" for "${entryKey}".`,
        };
      }
      if (rawEntry.scalingOverride !== "follow") {
        validatedEntry.scalingOverride = rawEntry.scalingOverride as ScalingOverride;
      }
    }

    if (allowV3Fields && "pixelEffects" in rawEntry) {
      const fxRes = validatePixelEffects(rawEntry.pixelEffects, entryKey);
      if (!fxRes.ok) return fxRes;
      if (!isDefaultPixelEffects(fxRes.pixelEffects)) {
        validatedEntry.pixelEffects = fxRes.pixelEffects;
      }
    }

    validatedOverrides[entryKey] = validatedEntry;
  }

  return { ok: true, overrides: validatedOverrides };
}

function validatePrimaryByRole(
  rawValue: unknown
):
  | { ok: true; primaryByRole: Record<string, string> }
  | { ok: false; error: string } {
  if (!isPlainObject(rawValue)) {
    return {
      ok: false,
      error: 'Invalid settings file: "primaryByRole" must be an object.',
    };
  }

  const keys = Object.getOwnPropertyNames(rawValue);
  if (keys.length > VALID_PRIMARY_ROLES.size) {
    return {
      ok: false,
      error: 'Invalid settings file: too many entries in "primaryByRole".',
    };
  }

  const out: Record<string, string> = {};
  for (const role of keys) {
    if (DANGEROUS_KEYS.has(role)) {
      return {
        ok: false,
        error: `Invalid settings file: forbidden key "${role}" in primaryByRole.`,
      };
    }
    if (!VALID_PRIMARY_ROLES.has(role)) {
      return {
        ok: false,
        error: `Invalid settings file: unknown Linux cursor role "${role}" in primaryByRole.`,
      };
    }
    const targetPath = rawValue[role];
    if (
      typeof targetPath !== "string" ||
      !targetPath.trim() ||
      targetPath.length > MAX_OVERRIDE_KEY_LENGTH
    ) {
      return {
        ok: false,
        error: `Invalid settings file: primaryByRole["${role}"] must be a non-empty path string.`,
      };
    }
    out[role] = targetPath.trim();
  }

  return { ok: true, primaryByRole: out };
}

/**
 * Strictly parses and validates a Project Settings JSON string.
 * Supports version 3 natively and migrates valid version 1 and version 2 files
 * automatically with backward-compatible defaults (`allowUpscaling: false`,
 * `fitMode: "pad"`, `mirrorLeftHanded: false`, `targetSizes: [32, 48, 64]`,
 * `upscaleAlgorithm: "nearest"`).
 */
export function parseProjectSettingsJson(
  rawText: string
): ParseProjectSettingsResult {
  if (typeof rawText !== "string") {
    return { ok: false, error: "Settings payload must be text." };
  }

  const sizeCheck = checkProjectSettingsFileSize(getByteLength(rawText));
  if (!sizeCheck.ok) return sizeCheck;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: "Could not parse settings file: invalid JSON syntax.",
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: "Invalid settings file: root value must be a JSON object.",
    };
  }

  const version = parsed.version;
  if (
    version !== LEGACY_PROJECT_SETTINGS_VERSION &&
    version !== LEGACY_PROJECT_SETTINGS_V2_VERSION &&
    version !== PROJECT_SETTINGS_VERSION
  ) {
    return {
      ok: false,
      error: `Unsupported settings file version (expected version ${LEGACY_PROJECT_SETTINGS_VERSION}, ${LEGACY_PROJECT_SETTINGS_V2_VERSION}, or ${PROJECT_SETTINGS_VERSION}).`,
    };
  }

  const rootKeyError = validateObjectKeys(
    parsed,
    version === LEGACY_PROJECT_SETTINGS_VERSION
      ? V1_ROOT_ALLOWED_KEYS
      : V2_ROOT_ALLOWED_KEYS,
    "root"
  );
  if (rootKeyError) return { ok: false, error: rootKeyError };

  if (!isPlainObject(parsed.options)) {
    return {
      ok: false,
      error: 'Invalid settings file: "options" must be an object.',
    };
  }

  const optionsObj = parsed.options;
  const optKeyError = validateObjectKeys(
    optionsObj,
    version === LEGACY_PROJECT_SETTINGS_VERSION
      ? V1_OPTIONS_ALLOWED_KEYS
      : V2_OPTIONS_ALLOWED_KEYS,
    "options"
  );
  if (optKeyError) return { ok: false, error: optKeyError };

  for (const [key, maxLen] of [
    ["themeName", MAX_SHORT_STRING_LENGTH],
    ["author", MAX_SHORT_STRING_LENGTH],
    ["comment", MAX_COMMENT_LENGTH],
    ["inherits", MAX_SHORT_STRING_LENGTH],
  ] as const) {
    const err = validateStringField(optionsObj, key, maxLen, "options");
    if (err) return { ok: false, error: err };
  }

  if (typeof optionsObj.linuxFriendly !== "boolean") {
    return {
      ok: false,
      error:
        'Invalid settings file: "linuxFriendly" in options must be a boolean.',
    };
  }

  const overridesResult = validateOverrides(
    parsed.overrides,
    version === PROJECT_SETTINGS_VERSION
  );
  if (!overridesResult.ok) return overridesResult;

  if (version === LEGACY_PROJECT_SETTINGS_VERSION) {
    if (
      typeof optionsObj.scaleAlgorithm !== "string" ||
      !VALID_DOWNSCALE_ALGORITHMS.has(
        optionsObj.scaleAlgorithm as DownscaleAlgorithm
      )
    ) {
      return {
        ok: false,
        error:
          'Invalid settings file: "scaleAlgorithm" must be "bilinear", "nearest", or "bicubic".',
      };
    }
    const legacyAlgo = optionsObj.scaleAlgorithm as DownscaleAlgorithm;
    return {
      ok: true,
      migratedFromVersion: LEGACY_PROJECT_SETTINGS_VERSION,
      settings: {
        version: PROJECT_SETTINGS_VERSION,
        options: {
          themeName: optionsObj.themeName as string,
          author: optionsObj.author as string,
          comment: optionsObj.comment as string,
          inherits: optionsObj.inherits as string,
          linuxFriendly: optionsObj.linuxFriendly,
          scaleAlgorithm: legacyAlgo,
          targetSizes: [32, 48, 64],
          fitMode: "pad",
          allowUpscaling: false,
          upscaleAlgorithm: "nearest",
          downscaleAlgorithm: legacyAlgo,
          mirrorLeftHanded: false,
        },
        overrides: overridesResult.overrides,
      },
    };
  }

  // Version 2 / Version 3 strict validation
  if (
    typeof optionsObj.scaleAlgorithm !== "string" ||
    !VALID_SCALE_ALGORITHMS.has(optionsObj.scaleAlgorithm as ScaleAlgorithm)
  ) {
    return {
      ok: false,
      error:
        'Invalid settings file: "scaleAlgorithm" must be "bilinear", "nearest", "bicubic", or "scale2x".',
    };
  }

  const targetSizes = sanitizeTargetSizes(optionsObj.targetSizes);
  if (!targetSizes) {
    return {
      ok: false,
      error:
        'Invalid settings file: "targetSizes" must be a unique array of supported sizes (24, 32, 48, 64, 96).',
    };
  }

  if (
    typeof optionsObj.fitMode !== "string" ||
    !VALID_FIT_MODES.has(optionsObj.fitMode as FitMode)
  ) {
    return {
      ok: false,
      error: 'Invalid settings file: "fitMode" must be "pad" or "stretch".',
    };
  }

  if (typeof optionsObj.allowUpscaling !== "boolean") {
    return {
      ok: false,
      error: 'Invalid settings file: "allowUpscaling" must be a boolean.',
    };
  }

  if (
    typeof optionsObj.upscaleAlgorithm !== "string" ||
    !VALID_SCALE_ALGORITHMS.has(optionsObj.upscaleAlgorithm as ScaleAlgorithm)
  ) {
    return {
      ok: false,
      error:
        'Invalid settings file: "upscaleAlgorithm" must be "bilinear", "nearest", "bicubic", or "scale2x".',
    };
  }

  if (
    typeof optionsObj.downscaleAlgorithm !== "string" ||
    !VALID_DOWNSCALE_ALGORITHMS.has(
      optionsObj.downscaleAlgorithm as DownscaleAlgorithm
    )
  ) {
    return {
      ok: false,
      error:
        'Invalid settings file: "downscaleAlgorithm" must be "bilinear", "nearest", or "bicubic".',
    };
  }

  if (typeof optionsObj.mirrorLeftHanded !== "boolean") {
    return {
      ok: false,
      error: 'Invalid settings file: "mirrorLeftHanded" must be a boolean.',
    };
  }

  let validatedPrimaryByRole: Record<string, string> | undefined;
  if ("primaryByRole" in parsed) {
    const primaryRes = validatePrimaryByRole(parsed.primaryByRole);
    if (!primaryRes.ok) return primaryRes;
    if (Object.keys(primaryRes.primaryByRole).length > 0) {
      validatedPrimaryByRole = primaryRes.primaryByRole;
    }
  }

  return {
    ok: true,
    ...(version === LEGACY_PROJECT_SETTINGS_V2_VERSION
      ? { migratedFromVersion: LEGACY_PROJECT_SETTINGS_V2_VERSION }
      : {}),
    settings: {
      version: PROJECT_SETTINGS_VERSION,
      options: {
        themeName: optionsObj.themeName as string,
        author: optionsObj.author as string,
        comment: optionsObj.comment as string,
        inherits: optionsObj.inherits as string,
        linuxFriendly: optionsObj.linuxFriendly,
        scaleAlgorithm: optionsObj.scaleAlgorithm as ScaleAlgorithm,
        targetSizes,
        fitMode: optionsObj.fitMode as FitMode,
        allowUpscaling: optionsObj.allowUpscaling,
        upscaleAlgorithm: optionsObj.upscaleAlgorithm as ScaleAlgorithm,
        downscaleAlgorithm: optionsObj.downscaleAlgorithm as DownscaleAlgorithm,
        mirrorLeftHanded: optionsObj.mirrorLeftHanded,
      },
      overrides: overridesResult.overrides,
      ...(validatedPrimaryByRole ? { primaryByRole: validatedPrimaryByRole } : {}),
    },
  };
}

/**
 * Pure helper that applies validated project settings onto loaded cursor items.
 * Matches exact relativePath first, then falls back to unique fileName matching
 * (skipping ambiguous duplicate filenames safely).
 */
export function applyProjectSettings(
  items: LoadedCursorItem[],
  settings: ProjectSettingsFile
): ApplyProjectSettingsResult {
  const exactPathIndex = new Map<string, number>();
  const fileNameIndices = new Map<string, number[]>();

  items.forEach((item, index) => {
    // Skip synthetic fallback items so settings overrides apply only to real user cursors.
    if (item.status !== "parsed" || item.isGeneratedFallback) return;
    if (item.relativePath) {
      exactPathIndex.set(item.relativePath, index);
    }
    const lowerName = item.fileName.toLowerCase();
    const list = fileNameIndices.get(lowerName);
    if (list) {
      list.push(index);
    } else {
      fileNameIndices.set(lowerName, [index]);
    }
  });

  const nextItems = items.slice();
  const claimedIndices = new Set<number>();
  let appliedCount = 0;
  let unmatchedCount = 0;
  let clampedCount = 0;
  let ignoredAmbiguousCount = 0;

  const entries = Object.entries(settings.overrides);
  const pendingFallback: Array<{
    overrideKey: string;
    override: ProjectSettingsItemOverride;
  }> = [];

  const applyOne = (
    targetIndex: number,
    override: ProjectSettingsItemOverride
  ) => {
    const current = nextItems[targetIndex];
    let assignedRole = current.assignedRole;
    let isExtra = current.isExtra;
    let matchSource = current.matchSource;

    if (override.assignedRole !== undefined || override.isExtra !== undefined) {
      const nextRole =
        override.assignedRole ??
        (override.isExtra
          ? "extras"
          : current.assignedRole !== "extras"
          ? current.assignedRole
          : current.detectedRole ?? "extras");
      const nextIsExtra = override.isExtra ?? nextRole === "extras";

      if (nextRole !== current.assignedRole || nextIsExtra !== current.isExtra) {
        matchSource = "manual";
      }
      assignedRole = nextRole;
      isExtra = nextIsExtra;
    }

    let nextAnimation = current.animation;
    if (override.hotspotOverrides && current.animation) {
      let animationChanged = false;
      const updatedSizes = current.animation.sizes.map((cs) => {
        const sizeKey = String(Math.round(cs.nominalSize));
        const hotspot = override.hotspotOverrides?.[sizeKey];
        if (!hotspot) return cs;

        const firstFrame = cs.frames[0];
        if (!firstFrame) return cs;

        const maxX = Math.max(0, firstFrame.width - 1);
        const maxY = Math.max(0, firstFrame.height - 1);
        const roundedX = Math.round(hotspot.x);
        const roundedY = Math.round(hotspot.y);
        const clampedX = Math.max(0, Math.min(roundedX, maxX));
        const clampedY = Math.max(0, Math.min(roundedY, maxY));

        if (clampedX !== roundedX || clampedY !== roundedY) {
          clampedCount += 1;
        }

        const updatedFrames = cs.frames.map((frame) => {
          const fClampedX = Math.max(
            0,
            Math.min(Math.round(hotspot.x), Math.max(0, frame.width - 1))
          );
          const fClampedY = Math.max(
            0,
            Math.min(Math.round(hotspot.y), Math.max(0, frame.height - 1))
          );
          if (frame.hotspotX !== fClampedX || frame.hotspotY !== fClampedY) {
            animationChanged = true;
            return { ...frame, hotspotX: fClampedX, hotspotY: fClampedY };
          }
          return frame;
        });

        return { ...cs, frames: updatedFrames };
      });

      if (animationChanged) {
        nextAnimation = { ...current.animation, sizes: updatedSizes };
      }
    }

    nextItems[targetIndex] = {
      ...current,
      assignedRole,
      isExtra,
      matchSource,
      animation: nextAnimation,
      ...(override.animationEdits !== undefined
        ? {
            animationEdits: isDefaultAnimationEdits(override.animationEdits)
              ? undefined
              : normalizeAnimationEdits(override.animationEdits),
          }
        : {}),
      ...(override.scalingOverride !== undefined
        ? {
            scalingOverride:
              override.scalingOverride === "follow"
                ? undefined
                : override.scalingOverride,
          }
        : {}),
      ...(override.pixelEffects !== undefined
        ? {
            pixelEffects: isDefaultPixelEffects(override.pixelEffects)
              ? undefined
              : compactPixelEffects(override.pixelEffects),
          }
        : {}),
    };
    appliedCount += 1;
  };

  // Pass 1: exact relativePath matches always take priority over basename fallbacks
  for (const [overrideKey, override] of entries) {
    const exactIndex = exactPathIndex.get(overrideKey);
    if (exactIndex !== undefined) {
      if (claimedIndices.has(exactIndex)) {
        ignoredAmbiguousCount += 1;
        continue;
      }
      claimedIndices.add(exactIndex);
      applyOne(exactIndex, override);
    } else {
      pendingFallback.push({ overrideKey, override });
    }
  }

  // Pass 2: fallback to unique fileName match (never overwrite ambiguous duplicates)
  for (const { overrideKey, override } of pendingFallback) {
    const baseNameLower = getBaseName(overrideKey).toLowerCase();
    const candidates = fileNameIndices.get(baseNameLower) ?? [];
    if (candidates.length === 0) {
      unmatchedCount += 1;
      continue;
    }
    if (candidates.length > 1) {
      ignoredAmbiguousCount += 1;
      continue;
    }
    const targetIndex = candidates[0];
    if (claimedIndices.has(targetIndex)) {
      ignoredAmbiguousCount += 1;
      continue;
    }
    claimedIndices.add(targetIndex);
    applyOne(targetIndex, override);
  }

  const resolvedPrimaryByRole: Record<string, string> = {};
  if (settings.primaryByRole) {
    for (const [role, targetPath] of Object.entries(settings.primaryByRole)) {
      if (DANGEROUS_KEYS.has(role) || !VALID_PRIMARY_ROLES.has(role)) continue;
      let targetIndex = exactPathIndex.get(targetPath);
      if (targetIndex === undefined) {
        const candidates = fileNameIndices.get(getBaseName(targetPath).toLowerCase()) ?? [];
        if (candidates.length === 1) {
          targetIndex = candidates[0];
        }
      }
      if (targetIndex === undefined) continue;
      const item = nextItems[targetIndex];
      if (!item || item.status !== "parsed" || item.isExtra) continue;
      if (item.assignedRole !== role) continue;
      resolvedPrimaryByRole[role] = item.id;
    }
  }

  return {
    items: nextItems,
    primaryByRole: resolvedPrimaryByRole,
    appliedCount,
    unmatchedCount,
    clampedCount,
    ignoredAmbiguousCount,
  };
}
