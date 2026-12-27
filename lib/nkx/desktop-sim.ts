import { CORE_SLOT_ROLES } from "./slot-board";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { mapRoleForHandedness } from "./transforms";
import type { LoadedCursorItem, ThemeBuildOptions } from "./types";

export const SIMULATOR_PREVIEW_SIZES = [24, 32, 48, 64] as const;
export type SimulatorPreviewSize = (typeof SIMULATOR_PREVIEW_SIZES)[number];

export const SIMULATOR_CSS_FALLBACKS: Record<string, string> = {
  left_ptr: "default",
  hand2: "pointer",
  xterm: "text",
  fleur: "move",
  sb_h_double_arrow: "ew-resize",
  sb_v_double_arrow: "ns-resize",
  fd_double_arrow: "nwse-resize",
  bd_double_arrow: "nesw-resize",
  crossed_circle: "not-allowed",
  watch: "wait",
  left_ptr_watch: "progress",
  crosshair: "crosshair",
  question_arrow: "help",
  pencil: "cell",
  up_arrow: "n-resize",
};

export interface SimulatorRoleBinding {
  logicalRole: string;
  /** The role name requested from the user's workspace (swapped on diagonal resize when left-handed) */
  sourceRole: string;
  /** Actual XCursor filename written on export for the bound item */
  exportedRole: string;
  item: LoadedCursorItem | null;
  sourceLabel: "Auto" | "Suggested" | "Manual" | "Fallback" | "Missing";
  cssFallback: string;
  cacheKey: string;
}

/**
 * Selects a crisp browser-safe cursor size (preferring 32px or the largest
 * configured target size <= 64px) so Desktop Simulator stays sharp and fast.
 */
export function pickSimulatorCursorSize(
  targetSizes: ReadonlyArray<number> | undefined,
  linuxFriendly: boolean
): number {
  if (!linuxFriendly || !targetSizes || targetSizes.length === 0) {
    return 32;
  }
  const safe = targetSizes
    .filter((s) => Number.isFinite(s) && s > 0 && s <= 64)
    .sort((a, b) => a - b);
  if (safe.length === 0) return 32;
  if (safe.includes(32)) return 32;
  return safe[safe.length - 1];
}

/**
 * Computes a deterministic cache fingerprint for a single item + effective
 * pipeline options so editing one cursor never invalidates all 15 roles.
 */
export function buildSimulatorRoleCacheKey(
  item: LoadedCursorItem | null,
  options: ThemeBuildOptions,
  overrideSize?: number
): string {
  if (!item || !item.animation) return "empty";
  const effectivePreviewSize =
    typeof overrideSize === "number" && Number.isFinite(overrideSize) && overrideSize > 0
      ? overrideSize
      : pickSimulatorCursorSize(options.targetSizes, options.linuxFriendly);
  const sizeFingerprints = item.animation.sizes.map((cs) => {
    const frames = cs.frames
      .map((f) => `${f.width}x${f.height}@${f.hotspotX},${f.hotspotY}:${f.delayMs}`)
      .join(";");
    return `${cs.nominalSize}[${frames}]`;
  });
  return JSON.stringify({
    id: item.id,
    role: item.assignedRole,
    src: item.matchSource,
    fb: Boolean(item.isGeneratedFallback),
    targetSize: effectivePreviewSize,
    frames: sizeFingerprints,
    edits: item.animationEdits ?? null,
    scaleOv: item.scalingOverride ?? "follow",
    fx: item.pixelEffects ?? null,
    lf: options.linuxFriendly,
    sizes: options.targetSizes ?? null,
    fit: options.fitMode ?? "pad",
    up: Boolean(options.allowUpscaling),
    upA: options.upscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear",
    dnA: options.downscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear",
    mir: Boolean(options.mirrorLeftHanded),
  });
}

function getSourceLabel(
  item: LoadedCursorItem | null
): SimulatorRoleBinding["sourceLabel"] {
  if (!item) return "Missing";
  if (item.matchSource === "fallback" || item.isGeneratedFallback) {
    return "Fallback";
  }
  if (item.matchSource === "manual") return "Manual";
  if (item.matchSource === "suggested") return "Suggested";
  return "Auto";
}

/**
 * Resolves the 15 logical Desktop Simulator zones to effective theme items,
 * honoring `primaryByRole` and left-handed diagonal role swaps.
 */
export function resolveSimulatorRoleBindings(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string> | undefined,
  options: ThemeBuildOptions,
  overrideSize?: number
): Record<string, SimulatorRoleBinding> {
  const mirrorLeftHanded = Boolean(options.mirrorLeftHanded);
  const validItems = items.filter(
    (item) =>
      item.status === "parsed" &&
      Boolean(item.animation) &&
      !item.isExtra &&
      item.assignedRole !== "extras"
  );
  const resolution = resolvePrimaryItemsByRole(validItems, primaryByRole);
  const byId = new Map<string, LoadedCursorItem>();
  for (const item of validItems) {
    byId.set(item.id, item);
  }

  const out: Record<string, SimulatorRoleBinding> = {};
  for (const logicalRole of CORE_SLOT_ROLES) {
    // When left-handed export runs, exported cursors/bd_double_arrow comes from logical fd_double_arrow
    const sourceRole = mapRoleForHandedness(logicalRole, mirrorLeftHanded);
    const primaryId = resolution.primaryItemIdByRole.get(sourceRole);
    const item = primaryId ? byId.get(primaryId) ?? null : null;

    out[logicalRole] = {
      logicalRole,
      sourceRole,
      exportedRole: mapRoleForHandedness(sourceRole, mirrorLeftHanded),
      item,
      sourceLabel: getSourceLabel(item),
      cssFallback: SIMULATOR_CSS_FALLBACKS[logicalRole] ?? "auto",
      cacheKey: buildSimulatorRoleCacheKey(item, options, overrideSize),
    };
  }
  return out;
}
