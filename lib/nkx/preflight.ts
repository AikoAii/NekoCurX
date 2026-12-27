import { compatAliases } from "./detector";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { safeFolderName } from "./shell-utils";
import type { CursorFrame, LoadedCursorItem, ThemeBuildOptions } from "./types";

export const PREFLIGHT_WARN_BYTES = 20 * 1024 * 1024;
export const PREFLIGHT_STRONG_WARN_BYTES = 30 * 1024 * 1024;

export const CORE_XCURSOR_ROLES = [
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
] as const;

const SYSTEM_THEME_EXACT_COLLISIONS = new Set([
  "default",
  "adwaita",
  "breeze",
  "breeze_snow",
  "dmz-white",
  "dmz-black",
]);

export type PreflightSeverity = "error" | "warning" | "info";

export interface PreflightIssue {
  severity: PreflightSeverity;
  code: string;
  message: string;
  files?: string[];
}

export interface PreflightReport {
  ready: boolean;
  errorCount: number;
  warningCount: number;
  validCount: number;
  failedCount: number;
  mappedCount: number;
  suggestedCount: number;
  extraCount: number;
  estimatedSymlinks: number;
  estimatedBytes: number;
  missingCoreRoles: string[];
  duplicateRoles: string[];
  issues: PreflightIssue[];
}

function getLegacyDesiredSizes(maxSize: number): number[] {
  if (maxSize >= 128) return [32, 48, 64];
  if (maxSize >= 64) return [32, 48];
  if (maxSize >= 48) return [32];
  return [];
}

function isFrameFullyTransparent(frame: CursorFrame): boolean {
  const px = frame.rgbaPixels;
  if (!px || px.length < 4) return true;
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] > 0) return false;
  }
  return true;
}

function isSystemThemeNameCollision(rawName: string): boolean {
  const trimmed = rawName.trim().toLowerCase();
  const safe = safeFolderName(rawName).toLowerCase();
  return (
    SYSTEM_THEME_EXACT_COLLISIONS.has(trimmed) ||
    trimmed.startsWith("bibata-") ||
    SYSTEM_THEME_EXACT_COLLISIONS.has(safe) ||
    safe.startsWith("bibata-")
  );
}

/**
 * Estimates total uncompressed RGBA XCursor payload bytes across all parsed
 * cursor items and active export sizing options without running binary encoding.
 */
export function estimateUncompressedXcursorBytes(
  validItems: LoadedCursorItem[],
  options: ThemeBuildOptions
): number {
  let total = 0;

  for (const item of validItems) {
    const sizes = item.animation?.sizes ?? [];
    if (sizes.length === 0) continue;

    const sourceNominals = new Set<number>();
    let maxSize = 0;
    let bestFrameCount = 0;

    for (const sz of sizes) {
      const first = sz.frames[0];
      if (!first) continue;
      const computedNominal = Math.max(first.width, first.height);
      sourceNominals.add(computedNominal);
      if (computedNominal > maxSize) {
        maxSize = computedNominal;
        bestFrameCount = sz.frames.length;
      }

      if (options.linuxFriendly) {
        total += computedNominal * computedNominal * 4 * sz.frames.length;
      } else {
        for (const frame of sz.frames) {
          total += frame.width * frame.height * 4;
        }
      }
    }

    if (options.linuxFriendly && bestFrameCount > 0) {
      const desiredSizes =
        options.targetSizes !== undefined
          ? Array.from(
              new Set(
                options.targetSizes
                  .map((s) => Math.round(s))
                  .filter((s) => Number.isFinite(s) && s > 0)
              )
            ).sort((a, b) => a - b)
          : getLegacyDesiredSizes(maxSize);

      for (const ds of desiredSizes) {
        if (sourceNominals.has(ds)) continue;
        if (ds > maxSize && !options.allowUpscaling) continue;
        total += ds * ds * 4 * bestFrameCount;
      }
    }
  }

  return total;
}

/**
 * Evaluates loaded cursor items and export settings before encoding XCursor ZIP.
 */
export function runPreflightCheck(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions
): PreflightReport {
  const issues: PreflightIssue[] = [];
  const validItems = items.filter((i) => i.status === "parsed" && i.animation);
  const failedItems = items.filter((i) => i.status === "error");

  if (failedItems.length > 0 && validItems.length > 0) {
    issues.push({
      severity: "warning",
      code: "PARTIAL_PARSE_ERRORS",
      message: `${failedItems.length} file${failedItems.length === 1 ? "" : "s"} failed to decode and will be skipped. Export will include the ${validItems.length} valid cursor${validItems.length === 1 ? "" : "s"}.`,
      files: failedItems.map((i) => i.fileName),
    });
  }

  if (validItems.length === 0) {
    issues.push({
      severity: "error",
      code: "NO_VALID_CURSORS",
      message:
        failedItems.length > 0
          ? `No valid cursor files are loaded for export (${failedItems.length} file${failedItems.length === 1 ? "" : "s"} failed to decode).`
          : "No valid cursor files are loaded for export.",
      files:
        failedItems.length > 0
          ? failedItems.map((i) => i.fileName)
          : undefined,
    });
  }

  const roleToFiles = new Map<string, string[]>();
  const oversizedFiles: string[] = [];
  const nonSquareFiles: string[] = [];
  const clampedHotspotFiles: string[] = [];
  const suggestedFiles: string[] = [];
  const transparentFiles: string[] = [];
  const transparentDetails: string[] = [];
  let totalTransparentFrames = 0;
  const zeroDelayAnimFiles: string[] = [];
  const slowDelayFiles: string[] = [];
  const itemById = new Map<string, LoadedCursorItem>();
  let extraCount = 0;

  for (const item of validItems) {
    itemById.set(item.id, item);
    if (!item.isExtra && item.assignedRole && item.assignedRole !== "extras") {
      const list = roleToFiles.get(item.assignedRole) ?? [];
      list.push(item.fileName);
      roleToFiles.set(item.assignedRole, list);
      if (item.matchSource === "suggested") {
        suggestedFiles.push(item.fileName);
      }
    } else {
      extraCount++;
    }

    let hasOversized = false;
    let hasNonSquare = false;
    let hasClampedHotspot = false;
    let hasZeroDelayAnim = false;
    let hasSlowDelay = false;
    const emptyFrameIndices: number[] = [];

    for (const sz of item.animation?.sizes ?? []) {
      const isAnimated = sz.frames.length > 1;
      for (let fIdx = 0; fIdx < sz.frames.length; fIdx++) {
        const frame = sz.frames[fIdx];
        if (frame.width > 128 || frame.height > 128) hasOversized = true;
        if (frame.width !== frame.height) hasNonSquare = true;
        if (
          frame.hotspotX < 0 ||
          frame.hotspotY < 0 ||
          frame.hotspotX >= frame.width ||
          frame.hotspotY >= frame.height
        ) {
          hasClampedHotspot = true;
        }
        if (isFrameFullyTransparent(frame)) {
          totalTransparentFrames++;
          if (!emptyFrameIndices.includes(fIdx)) {
            emptyFrameIndices.push(fIdx);
          }
        }
        if (isAnimated && frame.delayMs === 0) {
          hasZeroDelayAnim = true;
        }
        if (frame.delayMs > 2000) {
          hasSlowDelay = true;
        }
      }
    }

    if (hasOversized) oversizedFiles.push(item.fileName);
    if (hasNonSquare) nonSquareFiles.push(item.fileName);
    if (hasClampedHotspot) clampedHotspotFiles.push(item.fileName);
    if (emptyFrameIndices.length > 0) {
      transparentFiles.push(item.fileName);
      const preview = emptyFrameIndices.slice(0, 3).join(", ");
      const suffix =
        emptyFrameIndices.length > 3
          ? `, +${emptyFrameIndices.length - 3} more`
          : "";
      transparentDetails.push(`${item.fileName} (frame ${preview}${suffix})`);
    }
    if (hasZeroDelayAnim) zeroDelayAnimFiles.push(item.fileName);
    if (hasSlowDelay) slowDelayFiles.push(item.fileName);
  }

  const dupResolution = resolvePrimaryItemsByRole(
    validItems,
    options.primaryByRole
  );
  const duplicateRoles: string[] = [];
  for (const role of dupResolution.duplicateRoles) {
    duplicateRoles.push(role);
    const ids = dupResolution.duplicateRoleIds.get(role) ?? [];
    const files = ids.map((id) => itemById.get(id)?.fileName ?? id);
    const winnerId = dupResolution.primaryItemIdByRole.get(role);
    const winnerName = winnerId ? itemById.get(winnerId)?.fileName : undefined;
    issues.push({
      severity: "warning",
      code: "DUPLICATE_ROLE",
      message: winnerName
        ? `Role "${role}" is assigned to ${files.length} files; "${winnerName}" is Primary and others move to extras/.`
        : `Role "${role}" is assigned to ${files.length} files; extras will move to extras/.`,
      files,
    });
  }

  if (suggestedFiles.length > 0) {
    issues.push({
      severity: "info",
      code: "SUGGESTED_MAPPINGS",
      message: `${suggestedFiles.length} cursor${suggestedFiles.length === 1 ? "" : "s"} mapped automatically via keyword matching. Please review the Suggested badges.`,
      files: suggestedFiles,
    });
  }

  const missingCoreRoles = CORE_XCURSOR_ROLES.filter(
    (role) => !roleToFiles.has(role)
  );
  if (validItems.length > 0 && missingCoreRoles.length > 0) {
    const preview =
      missingCoreRoles.length <= 4
        ? missingCoreRoles.join(", ")
        : `${missingCoreRoles.slice(0, 4).join(", ")} +${missingCoreRoles.length - 4} more`;
    issues.push({
      severity: missingCoreRoles.includes("left_ptr") ? "warning" : "info",
      code: "MISSING_CORE_ROLES",
      message: `${missingCoreRoles.length} standard role${missingCoreRoles.length === 1 ? "" : "s"} missing (${preview}).`,
      files: missingCoreRoles,
    });
  }

  if (transparentFiles.length > 0) {
    const detailPreview = transparentDetails.slice(0, 2).join("; ");
    const extraSuffix =
      transparentDetails.length > 2
        ? `; +${transparentDetails.length - 2} more`
        : "";
    issues.push({
      severity: "warning",
      code: "TRANSPARENT_FRAME",
      message: `${totalTransparentFrames} empty transparent frame${totalTransparentFrames === 1 ? "" : "s"} detected (${detailPreview}${extraSuffix}). File may be blank or corrupted.`,
      files: transparentFiles,
    });
  }

  if (zeroDelayAnimFiles.length > 0) {
    issues.push({
      severity: "info",
      code: "ZERO_DELAY_ANIMATION",
      message: `${zeroDelayAnimFiles.length} animated cursor${zeroDelayAnimFiles.length === 1 ? "" : "s"} have 0 ms frame delays; a 16 ms floor will be applied on export.`,
      files: zeroDelayAnimFiles,
    });
  }

  if (slowDelayFiles.length > 0) {
    issues.push({
      severity: "warning",
      code: "SLOW_ANIMATION_DELAY",
      message: `${slowDelayFiles.length} cursor${slowDelayFiles.length === 1 ? "" : "s"} have frame delay > 2000 ms and may appear stalled.`,
      files: slowDelayFiles,
    });
  }

  if (isSystemThemeNameCollision(options.themeName)) {
    const label = options.themeName.trim() || safeFolderName(options.themeName);
    issues.push({
      severity: "warning",
      code: "SYSTEM_THEME_NAME_COLLISION",
      message: `Theme name "${label}" collides with a built-in Linux system cursor theme and may shadow OS defaults. Consider renaming it.`,
    });
  }

  if (oversizedFiles.length > 0) {
    issues.push({
      severity: "warning",
      code: "OVERSIZED_CURSOR",
      message: `${oversizedFiles.length} cursor${oversizedFiles.length === 1 ? "" : "s"} exceed 128px; some compositors or CSS playgrounds clamp large frames.`,
      files: oversizedFiles,
    });
  }

  if (nonSquareFiles.length > 0) {
    const isPad = (options.fitMode ?? "pad") === "pad";
    issues.push({
      severity: isPad ? "info" : "warning",
      code: "NON_SQUARE_FRAME",
      message: isPad
        ? `${nonSquareFiles.length} cursor${nonSquareFiles.length === 1 ? "" : "s"} contain non-square frames and will be padded transparently to a square canvas.`
        : `${nonSquareFiles.length} cursor${nonSquareFiles.length === 1 ? "" : "s"} contain non-square frames and may stretch when normalized.`,
      files: nonSquareFiles,
    });
  }

  if (clampedHotspotFiles.length > 0) {
    issues.push({
      severity: "warning",
      code: "HOTSPOT_OUT_OF_BOUNDS",
      message: `${clampedHotspotFiles.length} cursor${clampedHotspotFiles.length === 1 ? "" : "s"} have hotspots outside frame bounds (auto-clamped on export).`,
      files: clampedHotspotFiles,
    });
  }

  const estimatedBytes = estimateUncompressedXcursorBytes(validItems, options);
  if (estimatedBytes >= PREFLIGHT_STRONG_WARN_BYTES) {
    const mb = (estimatedBytes / (1024 * 1024)).toFixed(1);
    issues.push({
      severity: "warning",
      code: "LARGE_UNCOMPRESSED_SIZE",
      message: `Estimated uncompressed XCursor payload is very large (${mb} MB). Consider unchecking 96px, selecting fewer target sizes, or trimming animation frames.`,
    });
  } else if (estimatedBytes >= PREFLIGHT_WARN_BYTES) {
    const mb = (estimatedBytes / (1024 * 1024)).toFixed(1);
    issues.push({
      severity: "warning",
      code: "LARGE_UNCOMPRESSED_SIZE",
      message: `Estimated uncompressed XCursor payload is ${mb} MB. Reducing target sizes or animation frames will keep installs lighter.`,
    });
  }

  const createdAliases = new Set<string>(roleToFiles.keys());
  let estimatedSymlinks = 0;
  for (const [primary, data] of Object.entries(compatAliases)) {
    if (!roleToFiles.has(primary)) continue;
    for (const alias of data.symlinks) {
      if (createdAliases.has(alias)) continue;
      createdAliases.add(alias);
      estimatedSymlinks++;
    }
  }

  if (validItems.length > 0) {
    const sizesLabel = options.targetSizes?.length
      ? `${options.targetSizes.join("/")}px`
      : "32/48/64px";
    const mirrorNote = options.mirrorLeftHanded
      ? " · left-handed mirror"
      : "";
    const downAlgo =
      options.downscaleAlgorithm ??
      (options.scaleAlgorithm === "scale2x"
        ? "bilinear"
        : options.scaleAlgorithm ?? "bilinear");
    const upAlgo =
      options.upscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear";
    const filterSummary = options.allowUpscaling
      ? `upscale ${upAlgo}, downscale ${downAlgo}`
      : `${downAlgo} filtering`;
    issues.push({
      severity: "info",
      code: "EXPORT_PLAN",
      message: options.linuxFriendly
        ? `Will normalize missing ${sizesLabel} sizes (${filterSummary}${mirrorNote}) with ~${estimatedSymlinks} symlinks.`
        : `Exporting raw source sizes only${mirrorNote} with ~${estimatedSymlinks} symlinks.`,
    });
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;

  return {
    ready: validItems.length > 0 && !issues.some((i) => i.code === "NO_VALID_CURSORS"),
    errorCount,
    warningCount,
    validCount: validItems.length,
    failedCount: failedItems.length,
    mappedCount: roleToFiles.size,
    suggestedCount: suggestedFiles.length,
    extraCount,
    estimatedSymlinks,
    estimatedBytes,
    missingCoreRoles,
    duplicateRoles,
    issues,
  };
}
