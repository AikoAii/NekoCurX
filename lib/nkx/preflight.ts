import { compatAliases } from "./detector";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import type { LoadedCursorItem, ThemeBuildOptions } from "./types";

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
  missingCoreRoles: string[];
  duplicateRoles: string[];
  issues: PreflightIssue[];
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
    for (const sz of item.animation?.sizes ?? []) {
      for (const frame of sz.frames) {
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
      }
    }
    if (hasOversized) oversizedFiles.push(item.fileName);
    if (hasNonSquare) nonSquareFiles.push(item.fileName);
    if (hasClampedHotspot) clampedHotspotFiles.push(item.fileName);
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
    missingCoreRoles,
    duplicateRoles,
    issues,
  };
}
