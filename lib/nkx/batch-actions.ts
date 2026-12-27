import { clonePixelEffects } from "./pixel-effects";
import type {
  LoadedCursorItem,
  PixelEffectSettings,
  ScalingOverride,
} from "./types";

export interface BatchTransformResult {
  items: LoadedCursorItem[];
  primaryByRole: Record<string, string>;
  changedCount: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function prunePrimaryMap(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>
): Record<string, string> {
  const itemById = new Map<string, LoadedCursorItem>();
  for (const item of items) itemById.set(item.id, item);

  const next: Record<string, string> = {};
  let changed = false;
  for (const [role, winnerId] of Object.entries(primaryByRole)) {
    const winner = itemById.get(winnerId);
    if (!winner || winner.isExtra || winner.assignedRole !== role) {
      changed = true;
      continue;
    }
    next[role] = winnerId;
  }
  return changed ? next : primaryByRole;
}

/**
 * Nudges hotspot coordinates across every raw size/frame for selected parsed
 * items by (dx, dy) in raw pixel space, clamped safely inside each frame's bounds.
 */
export function nudgeSelectedHotspots(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>,
  selectedIds: ReadonlySet<string>,
  dx: number,
  dy: number
): BatchTransformResult {
  const safeDx = Math.trunc(dx);
  const safeDy = Math.trunc(dy);
  if (selectedIds.size === 0 || (safeDx === 0 && safeDy === 0)) {
    return { items, primaryByRole, changedCount: 0 };
  }

  let changedCount = 0;
  const nextItems = items.map((item) => {
    if (!selectedIds.has(item.id) || item.status !== "parsed" || !item.animation) {
      return item;
    }
    let itemChanged = false;
    const nextSizes = item.animation.sizes.map((cs) => {
      let sizeChanged = false;
      const nextFrames = cs.frames.map((frame) => {
        const nx = clamp(frame.hotspotX + safeDx, 0, Math.max(0, frame.width - 1));
        const ny = clamp(frame.hotspotY + safeDy, 0, Math.max(0, frame.height - 1));
        if (nx === frame.hotspotX && ny === frame.hotspotY) {
          return frame;
        }
        sizeChanged = true;
        itemChanged = true;
        return { ...frame, hotspotX: nx, hotspotY: ny };
      });
      return sizeChanged ? { ...cs, frames: nextFrames } : cs;
    });

    if (!itemChanged) return item;
    changedCount++;
    return {
      ...item,
      animation: { ...item.animation, sizes: nextSizes },
    };
  });

  return {
    items: changedCount > 0 ? nextItems : items,
    primaryByRole,
    changedCount,
  };
}

/**
 * Removes unmapped (`extras`) items. When `selectedIds` is supplied, only
 * unmapped items inside that selection are removed; otherwise all unmapped items
 * in the workspace are removed.
 */
export function removeUnmappedItems(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>,
  selectedIds?: ReadonlySet<string>
): BatchTransformResult {
  const shouldScope = Boolean(selectedIds && selectedIds.size > 0);
  let removedCount = 0;
  const nextItems = items.filter((item) => {
    const isUnmapped = item.isExtra || item.assignedRole === "extras";
    if (!isUnmapped) return true;
    if (shouldScope && !selectedIds!.has(item.id)) return true;
    removedCount++;
    return false;
  });

  if (removedCount === 0) {
    return { items, primaryByRole, changedCount: 0 };
  }

  return {
    items: nextItems,
    primaryByRole: prunePrimaryMap(nextItems, primaryByRole),
    changedCount: removedCount,
  };
}

/**
 * Resets selected parsed items back to their initial `detectedRole` (or unmapped
 * if no role was originally detected).
 */
export function resetSelectedRoles(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>,
  selectedIds: ReadonlySet<string>
): BatchTransformResult {
  if (selectedIds.size === 0) {
    return { items, primaryByRole, changedCount: 0 };
  }

  let changedCount = 0;
  const nextItems = items.map((item) => {
    if (!selectedIds.has(item.id) || item.status !== "parsed") {
      return item;
    }
    const targetRole = item.detectedRole ?? "extras";
    const targetIsExtra = !item.detectedRole || targetRole === "extras";
    const targetSource: LoadedCursorItem["matchSource"] = item.isGeneratedFallback
      ? "fallback"
      : targetIsExtra
      ? "unmapped"
      : "filename";

    if (
      item.assignedRole === targetRole &&
      item.isExtra === targetIsExtra &&
      item.matchSource === targetSource
    ) {
      return item;
    }

    changedCount++;
    return {
      ...item,
      assignedRole: targetRole,
      isExtra: targetIsExtra,
      matchSource: targetSource,
      matchReason: item.isGeneratedFallback ? item.fallbackSourceLabel : undefined,
    };
  });

  if (changedCount === 0) {
    return { items, primaryByRole, changedCount: 0 };
  }

  return {
    items: nextItems,
    primaryByRole: prunePrimaryMap(nextItems, primaryByRole),
    changedCount,
  };
}

export interface BatchScalingEffectPatch {
  scalingOverride?: ScalingOverride;
  /** Pass `undefined` explicitly to clear pixel effects on selected items */
  pixelEffects?: PixelEffectSettings | undefined;
  /** Set true when `pixelEffects` should be updated (including clearing to undefined) */
  applyPixelEffects?: boolean;
}

/**
 * Applies a scaling override and/or pixel effects patch across all selected
 * parsed items atomically without duplicating raw pixel buffers.
 */
export function applyScalingAndEffectsToSelected(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>,
  selectedIds: ReadonlySet<string>,
  patch: BatchScalingEffectPatch
): BatchTransformResult {
  if (selectedIds.size === 0) {
    return { items, primaryByRole, changedCount: 0 };
  }
  const shouldApplyScaling = patch.scalingOverride !== undefined;
  const shouldApplyEffects = Boolean(patch.applyPixelEffects);
  if (!shouldApplyScaling && !shouldApplyEffects) {
    return { items, primaryByRole, changedCount: 0 };
  }

  const normalizedEffects = shouldApplyEffects
    ? clonePixelEffects(patch.pixelEffects)
    : undefined;

  let changedCount = 0;
  const nextItems = items.map((item) => {
    if (!selectedIds.has(item.id) || item.status !== "parsed") {
      return item;
    }
    const nextScaling = shouldApplyScaling
      ? patch.scalingOverride!
      : item.scalingOverride ?? "follow";
    const nextEffects = shouldApplyEffects
      ? clonePixelEffects(normalizedEffects)
      : item.pixelEffects;

    const scalingChanged =
      shouldApplyScaling && (item.scalingOverride ?? "follow") !== nextScaling;
    const effectsChanged =
      shouldApplyEffects &&
      JSON.stringify(item.pixelEffects ?? null) !==
        JSON.stringify(nextEffects ?? null);

    if (!scalingChanged && !effectsChanged) return item;
    changedCount++;
    return {
      ...item,
      ...(shouldApplyScaling ? { scalingOverride: nextScaling } : {}),
      ...(shouldApplyEffects ? { pixelEffects: nextEffects } : {}),
    };
  });

  return {
    items: changedCount > 0 ? nextItems : items,
    primaryByRole,
    changedCount,
  };
}
