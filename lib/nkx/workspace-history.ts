import { cloneAnimationEdits } from "./animation-edits";
import { clonePixelEffects } from "./pixel-effects";
import type {
  AnimationEditSettings,
  DownscaleAlgorithm,
  FitMode,
  LoadedCursorItem,
  PixelEffectSettings,
  ScaleAlgorithm,
  ScalingOverride,
  TargetCursorSize,
  ThemeBuildOptions,
} from "./types";

export interface ItemMetaSnapshot {
  assignedRole: string;
  isExtra: boolean;
  matchSource: LoadedCursorItem["matchSource"];
  matchReason?: string;
  /** nominalSize -> { x, y } hotspot coordinates (numbers only — never pixel buffers) */
  hotspots: Record<number, { x: number; y: number }>;
  animationEdits?: AnimationEditSettings;
  scalingOverride?: ScalingOverride;
  pixelEffects?: PixelEffectSettings;
}

export interface WorkspaceHistoryOptions {
  linuxFriendly: boolean;
  scaleAlgorithm?: ScaleAlgorithm;
  targetSizes?: TargetCursorSize[];
  fitMode?: FitMode;
  allowUpscaling?: boolean;
  upscaleAlgorithm?: ScaleAlgorithm;
  downscaleAlgorithm?: DownscaleAlgorithm;
  mirrorLeftHanded?: boolean;
}

export interface WorkspaceHistoryState {
  itemOrder: string[];
  itemMeta: Record<string, ItemMetaSnapshot>;
  primaryByRole: Record<string, string>;
  options: WorkspaceHistoryOptions;
}

const TRACKED_OPTION_KEYS = new Set<keyof ThemeBuildOptions>([
  "linuxFriendly",
  "scaleAlgorithm",
  "targetSizes",
  "fitMode",
  "allowUpscaling",
  "upscaleAlgorithm",
  "downscaleAlgorithm",
  "mirrorLeftHanded",
]);

export function hasTrackedOptionChange(
  patch: Partial<ThemeBuildOptions>
): boolean {
  for (const key of Object.keys(patch) as Array<keyof ThemeBuildOptions>) {
    if (TRACKED_OPTION_KEYS.has(key)) return true;
  }
  return false;
}

export function extractHistoryOptions(
  options: ThemeBuildOptions
): WorkspaceHistoryOptions {
  return {
    linuxFriendly: options.linuxFriendly,
    scaleAlgorithm: options.scaleAlgorithm,
    targetSizes: options.targetSizes ? [...options.targetSizes] : undefined,
    fitMode: options.fitMode,
    allowUpscaling: options.allowUpscaling,
    upscaleAlgorithm: options.upscaleAlgorithm,
    downscaleAlgorithm: options.downscaleAlgorithm,
    mirrorLeftHanded: options.mirrorLeftHanded,
  };
}

/**
 * Captures a lightweight metadata-only snapshot of the workspace without
 * copying any `Uint8ClampedArray` pixel buffers.
 */
export function captureHistoryState(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>,
  options: ThemeBuildOptions
): WorkspaceHistoryState {
  const itemOrder: string[] = [];
  const itemMeta: Record<string, ItemMetaSnapshot> = {};

  for (const item of items) {
    itemOrder.push(item.id);
    const hotspots: Record<number, { x: number; y: number }> = {};
    if (item.animation) {
      for (const cs of item.animation.sizes) {
        const first = cs.frames[0];
        if (first) {
          hotspots[cs.nominalSize] = { x: first.hotspotX, y: first.hotspotY };
        }
      }
    }
    itemMeta[item.id] = {
      assignedRole: item.assignedRole,
      isExtra: item.isExtra,
      matchSource: item.matchSource,
      matchReason: item.matchReason,
      hotspots,
      ...(item.animationEdits
        ? { animationEdits: cloneAnimationEdits(item.animationEdits) }
        : {}),
      ...(item.scalingOverride && item.scalingOverride !== "follow"
        ? { scalingOverride: item.scalingOverride }
        : {}),
      ...(item.pixelEffects
        ? { pixelEffects: clonePixelEffects(item.pixelEffects) }
        : {}),
    };
  }

  return {
    itemOrder,
    itemMeta,
    primaryByRole: { ...primaryByRole },
    options: extractHistoryOptions(options),
  };
}

/**
 * Reconstructs active workspace items from the item reference pool and a
 * lightweight history snapshot. Pixel buffers (`rgbaPixels`) are ALWAYS reused
 * by reference and never cloned.
 */
export function applyHistoryState(
  state: WorkspaceHistoryState,
  pool: ReadonlyMap<string, LoadedCursorItem>,
  currentOptions: ThemeBuildOptions
): {
  items: LoadedCursorItem[];
  primaryByRole: Record<string, string>;
  options: ThemeBuildOptions;
} {
  const restoredItems: LoadedCursorItem[] = [];

  for (const id of state.itemOrder) {
    const base = pool.get(id);
    const meta = state.itemMeta[id];
    if (!base || !meta) continue;

    let animation = base.animation;
    if (animation) {
      let anyHotspotChanged = false;
      const sizes = animation.sizes.map((cs) => {
        const target = meta.hotspots[cs.nominalSize];
        if (!target) return cs;
        const first = cs.frames[0];
        if (first && first.hotspotX === target.x && first.hotspotY === target.y) {
          return cs;
        }
        anyHotspotChanged = true;
        return {
          ...cs,
          frames: cs.frames.map((frame) => ({
            ...frame,
            hotspotX: Math.max(
              0,
              Math.min(target.x, Math.max(0, frame.width - 1))
            ),
            hotspotY: Math.max(
              0,
              Math.min(target.y, Math.max(0, frame.height - 1))
            ),
          })),
        };
      });
      if (anyHotspotChanged) {
        animation = { ...animation, sizes };
      }
    }

    restoredItems.push({
      ...base,
      assignedRole: meta.assignedRole,
      isExtra: meta.isExtra,
      matchSource: meta.matchSource,
      matchReason: meta.matchReason,
      animation,
      animationEdits: cloneAnimationEdits(meta.animationEdits),
      scalingOverride: meta.scalingOverride ?? "follow",
      pixelEffects: clonePixelEffects(meta.pixelEffects),
    });
  }

  return {
    items: restoredItems,
    primaryByRole: { ...state.primaryByRole },
    options: {
      ...currentOptions,
      linuxFriendly: state.options.linuxFriendly,
      scaleAlgorithm: state.options.scaleAlgorithm,
      targetSizes: state.options.targetSizes
        ? [...state.options.targetSizes]
        : undefined,
      fitMode: state.options.fitMode,
      allowUpscaling: state.options.allowUpscaling,
      upscaleAlgorithm: state.options.upscaleAlgorithm,
      downscaleAlgorithm: state.options.downscaleAlgorithm,
      mirrorLeftHanded: state.options.mirrorLeftHanded,
    },
  };
}

/**
 * Deterministic lightweight fingerprint for comparing a restored history state
 * against the clean Demo baseline.
 */
export function historyFingerprint(state: WorkspaceHistoryState): string {
  const sortedPrimary: Record<string, string> = {};
  for (const key of Object.keys(state.primaryByRole).sort()) {
    sortedPrimary[key] = state.primaryByRole[key];
  }
  return JSON.stringify({
    order: state.itemOrder,
    meta: state.itemOrder.map((id) => {
      const m = state.itemMeta[id];
      return m
        ? [
            id,
            m.assignedRole,
            m.isExtra,
            m.matchSource,
            Object.keys(m.hotspots)
              .sort((a, b) => Number(a) - Number(b))
              .map((s) => {
                const h = m.hotspots[Number(s)];
                return [s, h.x, h.y];
              }),
            m.animationEdits ?? null,
            m.scalingOverride ?? "follow",
            m.pixelEffects ?? null,
          ]
        : [id];
    }),
    primary: sortedPrimary,
    opts: state.options,
  });
}
