import { linuxCursorRoles } from "./detector";
import type {
  LoadedCursorItem,
  ScaleAlgorithm,
  ThemeBuildOptions,
} from "./types";

export const PROJECT_SETTINGS_VERSION = 1 as const;
export const MAX_PROJECT_SETTINGS_BYTES = 1024 * 1024; // 1 MB

const MAX_SHORT_STRING_LENGTH = 256;
const MAX_COMMENT_LENGTH = 1024;
const MAX_OVERRIDE_KEY_LENGTH = 512;
const MAX_OVERRIDE_ENTRIES = 1024;
const MAX_HOTSPOT_SIZE_ENTRIES = 32;
const MAX_HOTSPOT_COORD = 4096;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_SCALE_ALGORITHMS = new Set<ScaleAlgorithm>([
  "bilinear",
  "nearest",
  "bicubic",
]);
const VALID_ROLES = new Set<string>([...linuxCursorRoles, "extras"]);
const NOMINAL_SIZE_KEY_RE = /^[1-9]\d{0,3}$/;

const ROOT_ALLOWED_KEYS = new Set(["version", "options", "overrides"]);
const OPTIONS_ALLOWED_KEYS = new Set([
  "themeName",
  "author",
  "comment",
  "inherits",
  "linuxFriendly",
  "scaleAlgorithm",
]);
const OVERRIDE_ALLOWED_KEYS = new Set([
  "assignedRole",
  "isExtra",
  "hotspotOverrides",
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
}

export interface ProjectSettingsOptions {
  themeName: string;
  author: string;
  comment: string;
  inherits: string;
  linuxFriendly: boolean;
  scaleAlgorithm: ScaleAlgorithm;
}

export interface ProjectSettingsFile {
  version: typeof PROJECT_SETTINGS_VERSION;
  options: ProjectSettingsOptions;
  overrides: Record<string, ProjectSettingsItemOverride>;
}

export type ParseProjectSettingsResult =
  | { ok: true; settings: ProjectSettingsFile }
  | { ok: false; error: string };

export interface ApplyProjectSettingsResult {
  items: LoadedCursorItem[];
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
 * Serializes current theme export options and parsed cursor overrides into a versioned JSON object.
 */
export function serializeProjectSettings(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions
): ProjectSettingsFile {
  const overrides: Record<string, ProjectSettingsItemOverride> = {};

  for (const item of items) {
    if (item.status !== "parsed") continue;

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

    overrides[rawKey] = override;
  }

  return {
    version: PROJECT_SETTINGS_VERSION,
    options: {
      themeName: options.themeName.slice(0, MAX_SHORT_STRING_LENGTH),
      author: options.author.slice(0, MAX_SHORT_STRING_LENGTH),
      comment: options.comment.slice(0, MAX_COMMENT_LENGTH),
      inherits: (options.inherits ?? "").slice(0, MAX_SHORT_STRING_LENGTH),
      linuxFriendly: Boolean(options.linuxFriendly),
      scaleAlgorithm:
        options.scaleAlgorithm && VALID_SCALE_ALGORITHMS.has(options.scaleAlgorithm)
          ? options.scaleAlgorithm
          : "bilinear",
    },
    overrides,
  };
}

/**
 * Strictly parses and validates a Project Settings JSON string.
 * Rejects malformed JSON, oversized payloads, wrong versions, unknown fields,
 * prototype-pollution keys, invalid roles/algorithms, and out-of-range coordinates.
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

  const rootKeyError = validateObjectKeys(parsed, ROOT_ALLOWED_KEYS, "root");
  if (rootKeyError) return { ok: false, error: rootKeyError };

  if (parsed.version !== PROJECT_SETTINGS_VERSION) {
    return {
      ok: false,
      error: `Unsupported settings file version (expected version ${PROJECT_SETTINGS_VERSION}).`,
    };
  }

  if (!isPlainObject(parsed.options)) {
    return {
      ok: false,
      error: 'Invalid settings file: "options" must be an object.',
    };
  }

  const optionsObj = parsed.options;
  const optKeyError = validateObjectKeys(
    optionsObj,
    OPTIONS_ALLOWED_KEYS,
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
      error: 'Invalid settings file: "linuxFriendly" in options must be a boolean.',
    };
  }

  if (
    typeof optionsObj.scaleAlgorithm !== "string" ||
    !VALID_SCALE_ALGORITHMS.has(optionsObj.scaleAlgorithm as ScaleAlgorithm)
  ) {
    return {
      ok: false,
      error:
        'Invalid settings file: "scaleAlgorithm" must be "bilinear", "nearest", or "bicubic".',
    };
  }

  if (!isPlainObject(parsed.overrides)) {
    return {
      ok: false,
      error: 'Invalid settings file: "overrides" must be an object.',
    };
  }

  const rawOverrides = parsed.overrides;
  const overrideKeys = Object.getOwnPropertyNames(rawOverrides);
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

    const rawEntry = rawOverrides[entryKey];
    if (!isPlainObject(rawEntry)) {
      return {
        ok: false,
        error: `Invalid settings file: override "${entryKey}" must be an object.`,
      };
    }

    const entryKeyError = validateObjectKeys(
      rawEntry,
      OVERRIDE_ALLOWED_KEYS,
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

    validatedOverrides[entryKey] = validatedEntry;
  }

  return {
    ok: true,
    settings: {
      version: PROJECT_SETTINGS_VERSION,
      options: {
        themeName: optionsObj.themeName as string,
        author: optionsObj.author as string,
        comment: optionsObj.comment as string,
        inherits: optionsObj.inherits as string,
        linuxFriendly: optionsObj.linuxFriendly,
        scaleAlgorithm: optionsObj.scaleAlgorithm as ScaleAlgorithm,
      },
      overrides: validatedOverrides,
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
    if (item.status !== "parsed") return;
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

  return {
    items: nextItems,
    appliedCount,
    unmatchedCount,
    clampedCount,
    ignoredAmbiguousCount,
  };
}
