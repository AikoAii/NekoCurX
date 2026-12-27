import {
  getActiveRawFrameIndices,
  normalizeAnimationEdits,
} from "./animation-edits";
import { compatAliases } from "./detector";
import { inspectEffectiveSizesForPreflight } from "./effective-pipeline";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { safeFolderName } from "./shell-utils";
import type { LoadedCursorItem, ThemeBuildOptions } from "./types";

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

export interface AniDuplicateRoleSummary {
  role: string;
  preferredAniId: string;
  preferredAniName: string;
  currentPrimaryId: string;
  currentPrimaryIsAni: boolean;
  staticDuplicateIds: string[];
  staticDuplicateNames: string[];
}

export interface PreflightReport {
  ready: boolean;
  errorCount: number;
  warningCount: number;
  validCount: number;
  failedCount: number;
  mappedCount: number;
  suggestedCount: number;
  fallbackCount: number;
  extraCount: number;
  estimatedSymlinks: number;
  estimatedBytes: number;
  missingCoreRoles: string[];
  duplicateRoles: string[];
  aniDuplicateRoles: AniDuplicateRoleSummary[];
  issues: PreflightIssue[];
}

function isAniCursorItem(item: LoadedCursorItem | undefined): boolean {
  if (!item) return false;
  return (
    item.animation?.sourceFormat === "ANI" ||
    item.fileName.toLowerCase().endsWith(".ani")
  );
}

/**
 * Sets the primary winner to the first `.ani` item for every duplicate role that
 * mixes `.ani` and static (`.cur`/`.ico`) files, keeping existing `.ani` primaries intact.
 */
export function preferAniForDuplicateRoles(
  items: LoadedCursorItem[],
  currentPrimaryByRole: Record<string, string>
): { primaryByRole: Record<string, string>; changedCount: number } {
  const validItems = items.filter((i) => i.status === "parsed" && i.animation);
  const dupResolution = resolvePrimaryItemsByRole(
    validItems,
    currentPrimaryByRole
  );
  const itemById = new Map(validItems.map((i) => [i.id, i]));
  const nextPrimary = { ...currentPrimaryByRole };
  let changedCount = 0;

  for (const role of dupResolution.duplicateRoles) {
    const ids = dupResolution.duplicateRoleIds.get(role) ?? [];
    const roleItems = ids
      .map((id) => itemById.get(id))
      .filter((i): i is LoadedCursorItem => Boolean(i));
    const firstAni = roleItems.find((i) => isAniCursorItem(i));
    const hasStatic = roleItems.some((i) => !isAniCursorItem(i));
    if (!firstAni || !hasStatic) continue;

    const currentWinnerId = dupResolution.primaryItemIdByRole.get(role);
    const currentWinner = currentWinnerId
      ? itemById.get(currentWinnerId)
      : undefined;
    if (isAniCursorItem(currentWinner)) continue;

    nextPrimary[role] = firstAni.id;
    changedCount++;
  }

  return {
    primaryByRole: changedCount > 0 ? nextPrimary : currentPrimaryByRole,
    changedCount,
  };
}

/**
 * Removes static (`.cur`/`.ico`) duplicates from roles that already have at least one
 * `.ani` item, and updates `primaryByRole` cleanly so `.ani` remains primary.
 */
export function removeStaticDuplicatesPreferringAni(
  items: LoadedCursorItem[],
  currentPrimaryByRole: Record<string, string>
): {
  items: LoadedCursorItem[];
  primaryByRole: Record<string, string>;
  removedCount: number;
} {
  const validItems = items.filter((i) => i.status === "parsed" && i.animation);
  const dupResolution = resolvePrimaryItemsByRole(
    validItems,
    currentPrimaryByRole
  );
  const itemById = new Map(validItems.map((i) => [i.id, i]));
  const idsToRemove = new Set<string>();
  const preferredAniByRole = new Map<string, string>();

  for (const role of dupResolution.duplicateRoles) {
    const ids = dupResolution.duplicateRoleIds.get(role) ?? [];
    const roleItems = ids
      .map((id) => itemById.get(id))
      .filter((i): i is LoadedCursorItem => Boolean(i));
    const aniItems = roleItems.filter((i) => isAniCursorItem(i));
    const staticItems = roleItems.filter((i) => !isAniCursorItem(i));
    if (aniItems.length === 0 || staticItems.length === 0) continue;

    for (const s of staticItems) {
      idsToRemove.add(s.id);
    }

    const currentWinnerId = dupResolution.primaryItemIdByRole.get(role);
    const currentWinner = currentWinnerId
      ? itemById.get(currentWinnerId)
      : undefined;
    preferredAniByRole.set(
      role,
      isAniCursorItem(currentWinner) ? currentWinner!.id : aniItems[0].id
    );
  }

  if (idsToRemove.size === 0) {
    return {
      items,
      primaryByRole: currentPrimaryByRole,
      removedCount: 0,
    };
  }

  const nextItems = items.filter((item) => !idsToRemove.has(item.id));
  const nextPrimary: Record<string, string> = {};
  for (const [role, winnerId] of Object.entries(currentPrimaryByRole)) {
    if (!idsToRemove.has(winnerId)) {
      nextPrimary[role] = winnerId;
    }
  }
  for (const [role, aniId] of preferredAniByRole) {
    nextPrimary[role] = aniId;
  }

  return {
    items: nextItems,
    primaryByRole: nextPrimary,
    removedCount: idsToRemove.size,
  };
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
    total += inspectEffectiveSizesForPreflight(item, options).estimatedBytes;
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
  const fallbackFiles: string[] = [];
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
      } else if (item.matchSource === "fallback") {
        fallbackFiles.push(item.assignedRole);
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

    const edits = normalizeAnimationEdits(item.animationEdits);
    const inspected = inspectEffectiveSizesForPreflight(item, options);

    for (const szInfo of inspected.sizes) {
      if (szInfo.effectiveWidth > 128 || szInfo.effectiveHeight > 128) {
        hasOversized = true;
      }
      if (szInfo.effectiveWidth !== szInfo.effectiveHeight) {
        hasNonSquare = true;
      }
      if (szInfo.hasOutOfBoundsHotspot) {
        hasClampedHotspot = true;
      }
      for (const rawIdx of szInfo.emptyActiveRawFrameIndices) {
        totalTransparentFrames++;
        if (!emptyFrameIndices.includes(rawIdx)) {
          emptyFrameIndices.push(rawIdx);
        }
      }
      for (const delay of szInfo.effectiveDelaysMs) {
        if (delay > 2000) {
          hasSlowDelay = true;
        }
      }
    }

    // Preserve ZERO_DELAY_ANIMATION info notice when an active raw animated frame has 0 ms
    // source delay with no explicit override (export enforces the 16 ms floor).
    for (const rawSize of item.animation?.sizes ?? []) {
      const activeRawIndices = getActiveRawFrameIndices(
        rawSize.frames.length,
        edits.excludedFrameIndices
      );
      const isAnimatedOutput =
        activeRawIndices.length > 1 ||
        (edits.loopMode === "ping-pong" && activeRawIndices.length > 2);
      if (!isAnimatedOutput) continue;
      for (const rawIdx of activeRawIndices) {
        const frame = rawSize.frames[rawIdx];
        if (
          frame &&
          frame.delayMs === 0 &&
          edits.frameDelayOverrides?.[rawIdx] === undefined
        ) {
          hasZeroDelayAnim = true;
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
  const aniDuplicateRoles: AniDuplicateRoleSummary[] = [];
  for (const role of dupResolution.duplicateRoles) {
    duplicateRoles.push(role);
    const ids = dupResolution.duplicateRoleIds.get(role) ?? [];
    const roleItems = ids
      .map((id) => itemById.get(id))
      .filter((i): i is LoadedCursorItem => Boolean(i));
    const files = ids.map((id) => itemById.get(id)?.fileName ?? id);
    const winnerId = dupResolution.primaryItemIdByRole.get(role) ?? "";
    const winner = winnerId ? itemById.get(winnerId) : undefined;
    const winnerName = winner?.fileName;
    issues.push({
      severity: "warning",
      code: "DUPLICATE_ROLE",
      message: winnerName
        ? `Role "${role}" is assigned to ${files.length} files; "${winnerName}" is Primary and others move to extras/.`
        : `Role "${role}" is assigned to ${files.length} files; extras will move to extras/.`,
      files,
    });

    const firstAni = roleItems.find((i) => isAniCursorItem(i));
    const staticDups = roleItems.filter((i) => !isAniCursorItem(i));
    if (firstAni && staticDups.length > 0) {
      aniDuplicateRoles.push({
        role,
        preferredAniId: firstAni.id,
        preferredAniName: firstAni.fileName,
        currentPrimaryId: winnerId,
        currentPrimaryIsAni: isAniCursorItem(winner),
        staticDuplicateIds: staticDups.map((i) => i.id),
        staticDuplicateNames: staticDups.map((i) => i.fileName),
      });
    }
  }

  if (suggestedFiles.length > 0) {
    issues.push({
      severity: "info",
      code: "SUGGESTED_MAPPINGS",
      message: `${suggestedFiles.length} cursor${suggestedFiles.length === 1 ? "" : "s"} mapped automatically via keyword matching. Please review the Suggested badges.`,
      files: suggestedFiles,
    });
  }

  if (fallbackFiles.length > 0) {
    issues.push({
      severity: "info",
      code: "FALLBACK_ROLES",
      message: `${fallbackFiles.length} missing role${fallbackFiles.length === 1 ? "" : "s"} filled via opt-in Fallback (borrowed or procedural).`,
      files: fallbackFiles,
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
    fallbackCount: fallbackFiles.length,
    extraCount,
    estimatedSymlinks,
    estimatedBytes,
    missingCoreRoles,
    duplicateRoles,
    aniDuplicateRoles,
    issues,
  };
}
