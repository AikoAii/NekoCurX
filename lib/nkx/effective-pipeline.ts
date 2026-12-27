import {
  applyAnimationEditsToSize,
  buildEffectiveFrameOrder,
  computeEffectiveDelayMs,
  computeUnionAlphaBounds,
  getActiveRawFrameIndices,
  isDefaultAnimationEdits,
  normalizeAnimationEdits,
  type TrimOffsetInfo,
} from "./animation-edits";
import {
  applyPixelEffectsToAnimation,
  isDefaultPixelEffects,
} from "./pixel-effects";
import { normalizeCursorAnimation } from "./scaler";
import { mapRoleForHandedness, mirrorFrameHorizontal } from "./transforms";
import type {
  CursorAnimation,
  DownscaleAlgorithm,
  FitMode,
  LoadedCursorItem,
  ScaleAlgorithm,
  ScalingOverride,
  ThemeBuildOptions,
} from "./types";

export interface ResolvedScalingOptions {
  fitMode: FitMode;
  allowUpscaling: boolean;
  upscaleAlgorithm: ScaleAlgorithm;
  downscaleAlgorithm: DownscaleAlgorithm;
  effectiveOverride: ScalingOverride;
}

export interface EffectiveSizeMeta {
  nominalSize: number;
  rawNominalSize: number;
  rawWidth: number;
  rawHeight: number;
  trimOffsetX: number;
  trimOffsetY: number;
  trimWidth: number;
  trimHeight: number;
  padOffsetX: number;
  padOffsetY: number;
  workWidth: number;
  workHeight: number;
  displayWidth: number;
  displayHeight: number;
  mirrorLeftHanded: boolean;
  /** Raw 0-based frame indices matching 1:1 with resolved frames in this size */
  rawFrameIndices: number[];
  wasTrimmed: boolean;
  trimSkippedAllTransparent: boolean;
}

export interface EffectiveCursorResult {
  animation: CursorAnimation;
  /** Logical role mapped for handedness (or "extras" if unmapped) */
  role: string;
  /** Per-effective-nominalSize geometry metadata for exact hotspot round-tripping */
  sizeMetaByNominal: Record<number, EffectiveSizeMeta>;
  /** Effective scaling options resolved for this item */
  scaling: ResolvedScalingOptions;
  /** Pipeline stage summary */
  appliedStages: {
    animationEdits: boolean;
    autoTrimmed: boolean;
    scalingOverride: ScalingOverride;
    pixelEffects: boolean;
    mirrored: boolean;
  };
}

export interface EffectivePreflightSizeInfo {
  nominalSize: number;
  rawWidth: number;
  rawHeight: number;
  effectiveWidth: number;
  effectiveHeight: number;
  effectiveFrameCount: number;
  effectiveDelaysMs: number[];
  /** True when at least one active raw frame is 100% transparent */
  emptyActiveRawFrameIndices: number[];
  hasOutOfBoundsHotspot: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function getLegacyDesiredSizes(maxSize: number): number[] {
  if (maxSize >= 128) return [32, 48, 64];
  if (maxSize >= 64) return [32, 48];
  if (maxSize >= 48) return [32];
  return [];
}

/**
 * Resolves effective per-cursor scaling algorithms without mutating global options.
 * When `scalingOverride` is `"scale2x"`, upscaling uses `"scale2x"` while downscaling
 * safely falls back to the theme's global downscale algorithm.
 */
export function resolveEffectiveScalingOptions(
  options: ThemeBuildOptions,
  scalingOverride?: ScalingOverride
): ResolvedScalingOptions {
  const fitMode: FitMode = options.fitMode ?? "pad";
  const allowUpscaling = Boolean(options.allowUpscaling);
  const globalDownscale: DownscaleAlgorithm =
    options.downscaleAlgorithm ??
    (options.scaleAlgorithm === "nearest" ||
    options.scaleAlgorithm === "bicubic" ||
    options.scaleAlgorithm === "bilinear"
      ? options.scaleAlgorithm
      : "bilinear");
  const globalUpscale: ScaleAlgorithm =
    options.upscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear";

  const override: ScalingOverride = scalingOverride ?? "follow";
  if (override === "follow") {
    return {
      fitMode,
      allowUpscaling,
      upscaleAlgorithm: globalUpscale,
      downscaleAlgorithm: globalDownscale,
      effectiveOverride: "follow",
    };
  }
  if (override === "scale2x") {
    return {
      fitMode,
      allowUpscaling,
      upscaleAlgorithm: "scale2x",
      downscaleAlgorithm: globalDownscale,
      effectiveOverride: "scale2x",
    };
  }
  return {
    fitMode,
    allowUpscaling,
    upscaleAlgorithm: override,
    downscaleAlgorithm: override,
    effectiveOverride: override,
  };
}

/**
 * Resolves the effective Linux role name (including left-handed diagonal swap).
 */
export function resolveEffectiveRole(
  item: LoadedCursorItem,
  mirrorLeftHanded: boolean
): string {
  if (item.isExtra || !item.assignedRole || item.assignedRole === "extras") {
    return "extras";
  }
  return mapRoleForHandedness(item.assignedRole, mirrorLeftHanded);
}

/**
 * Single source of truth resolver for v1.2-A:
 *   1. Animation Edits (exclude raw frames min 1 -> order -> delay floor 16ms -> union Auto-Trim)
 *   2. Per-Item Scaling (`scalingOverride` or theme global)
 *   3. [Reserved hook slot for Pixel Effects in v1.2-B — no-op in v1.2-A]
 *   4. Handedness Mirror (`mirrorFrameHorizontal` + `mapRoleForHandedness`)
 *
 * Never mutates raw `item.animation` or pixel buffers in memory.
 */
export function resolveEffectiveCursorAnimation(
  item: LoadedCursorItem,
  options: ThemeBuildOptions
): EffectiveCursorResult | null {
  if (!item.animation) return null;

  const mirrorLeftHanded = Boolean(options.mirrorLeftHanded);
  const scaling = resolveEffectiveScalingOptions(options, item.scalingOverride);
  const hasAnimEdits = !isDefaultAnimationEdits(item.animationEdits);
  const hasPixelEffects = !isDefaultPixelEffects(item.pixelEffects);

  // Stage 1: Non-destructive animation micro-edits
  const editedSizes = [];
  const rawIndexBySourceNominal = new Map<number, number[]>();
  const sourceGeomByNominal = new Map<
    number,
    {
      rawNominalSize: number;
      rawWidth: number;
      rawHeight: number;
      trimOffset: TrimOffsetInfo | null;
      trimmedWidth: number;
      trimmedHeight: number;
      padOffsetX: number;
      padOffsetY: number;
      workWidth: number;
      workHeight: number;
    }
  >();

  let anyAutoTrimmed = false;

  for (const rawSize of item.animation.sizes) {
    const firstRaw = rawSize.frames[0];
    const edited = applyAnimationEditsToSize(rawSize, item.animationEdits);
    editedSizes.push(edited.size);

    const firstEdited = edited.size.frames[0];
    const trimmedWidth = firstEdited?.width ?? firstRaw?.width ?? edited.size.nominalSize;
    const trimmedHeight = firstEdited?.height ?? firstRaw?.height ?? edited.size.nominalSize;
    const workSide = Math.max(trimmedWidth, trimmedHeight);
    const shouldPad =
      options.linuxFriendly &&
      scaling.fitMode === "pad" &&
      trimmedWidth !== trimmedHeight;
    const padOffsetX = shouldPad ? Math.floor((workSide - trimmedWidth) / 2) : 0;
    const padOffsetY = shouldPad ? Math.floor((workSide - trimmedHeight) / 2) : 0;
    const workWidth = shouldPad ? workSide : trimmedWidth;
    const workHeight = shouldPad ? workSide : trimmedHeight;

    if (edited.trimOffset?.wasTrimmed) {
      anyAutoTrimmed = true;
    }

    const effNominal = firstEdited
      ? Math.max(firstEdited.width, firstEdited.height)
      : edited.size.nominalSize;

    rawIndexBySourceNominal.set(effNominal, edited.rawFrameIndices);
    sourceGeomByNominal.set(effNominal, {
      rawNominalSize: rawSize.nominalSize,
      rawWidth: firstRaw?.width ?? trimmedWidth,
      rawHeight: firstRaw?.height ?? trimmedHeight,
      trimOffset: edited.trimOffset,
      trimmedWidth,
      trimmedHeight,
      padOffsetX,
      padOffsetY,
      workWidth,
      workHeight,
    });
  }

  const stage1Animation: CursorAnimation = {
    ...item.animation,
    sizes: editedSizes,
  };

  // Pick largest source size metadata for synthesized (downscaled/upscaled) targets
  let bestSourceGeom = Array.from(sourceGeomByNominal.values())[0];
  let bestSourceNominal = -1;
  let bestRawIndices: number[] = [];
  for (const [nom, geom] of sourceGeomByNominal.entries()) {
    if (nom > bestSourceNominal) {
      bestSourceNominal = nom;
      bestSourceGeom = geom;
      bestRawIndices = rawIndexBySourceNominal.get(nom) ?? [];
    }
  }

  // Stage 2: Per-item scaling (mirror deferred until after Stage 3 Pixel Effects)
  const scaled = normalizeCursorAnimation(
    stage1Animation,
    options.linuxFriendly,
    scaling.downscaleAlgorithm,
    {
      targetSizes: options.targetSizes,
      fitMode: scaling.fitMode,
      allowUpscaling: scaling.allowUpscaling,
      upscaleAlgorithm: scaling.upscaleAlgorithm,
      downscaleAlgorithm: scaling.downscaleAlgorithm,
      mirrorLeftHanded: false,
    }
  );

  // Stage 3: Pixel Effects (Invert RGB -> Auto Outline clipped inside canvas)
  // Running after scaling keeps 1-2px outline thickness consistent across 24-96px targets.
  const effected = hasPixelEffects
    ? applyPixelEffectsToAnimation(scaled, item.pixelEffects)
    : scaled;

  // Stage 4: Handedness Mirror
  const normalized: CursorAnimation = mirrorLeftHanded
    ? {
        ...effected,
        sizes: effected.sizes.map((cs) => ({
          ...cs,
          frames: cs.frames.map((frame) => mirrorFrameHorizontal(frame)),
        })),
      }
    : effected;

  const sizeMetaByNominal: Record<number, EffectiveSizeMeta> = {};
  for (const cs of normalized.sizes) {
    const first = cs.frames[0];
    const displayWidth = first?.width ?? cs.nominalSize;
    const displayHeight = first?.height ?? cs.nominalSize;
    const geom = sourceGeomByNominal.get(cs.nominalSize) ?? bestSourceGeom;
    const rawFrameIndices =
      rawIndexBySourceNominal.get(cs.nominalSize) ?? bestRawIndices;

    sizeMetaByNominal[cs.nominalSize] = {
      nominalSize: cs.nominalSize,
      rawNominalSize: geom?.rawNominalSize ?? cs.nominalSize,
      rawWidth: geom?.rawWidth ?? displayWidth,
      rawHeight: geom?.rawHeight ?? displayHeight,
      trimOffsetX: geom?.trimOffset?.offsetX ?? 0,
      trimOffsetY: geom?.trimOffset?.offsetY ?? 0,
      trimWidth: geom?.trimmedWidth ?? displayWidth,
      trimHeight: geom?.trimmedHeight ?? displayHeight,
      padOffsetX: geom?.padOffsetX ?? 0,
      padOffsetY: geom?.padOffsetY ?? 0,
      workWidth: geom?.workWidth ?? displayWidth,
      workHeight: geom?.workHeight ?? displayHeight,
      displayWidth,
      displayHeight,
      mirrorLeftHanded,
      rawFrameIndices,
      wasTrimmed: Boolean(geom?.trimOffset?.wasTrimmed),
      trimSkippedAllTransparent: Boolean(
        geom?.trimOffset?.skippedAllTransparent
      ),
    };
  }

  return {
    animation: normalized,
    role: resolveEffectiveRole(item, mirrorLeftHanded),
    sizeMetaByNominal,
    scaling,
    appliedStages: {
      animationEdits: hasAnimEdits,
      autoTrimmed: anyAutoTrimmed,
      scalingOverride: scaling.effectiveOverride,
      pixelEffects: hasPixelEffects,
      mirrored: mirrorLeftHanded,
    },
  };
}

/**
 * Inverse coordinate mapping from a clicked display canvas pixel back to the
 * raw source frame coordinate space, accounting for:
 *   mirrorLeftHanded -> scaling -> padToSquare -> autoTrim
 */
export function mapDisplayPointToRawHotspot(
  meta: EffectiveSizeMeta,
  clickX: number,
  clickY: number
): { x: number; y: number; sourceNominalSize: number } {
  const dispW = Math.max(1, meta.displayWidth);
  const dispH = Math.max(1, meta.displayHeight);
  const clampedX = clamp(Math.round(clickX), 0, dispW - 1);
  const clampedY = clamp(Math.round(clickY), 0, dispH - 1);

  // 1. Undo horizontal mirror
  const unMirroredX = meta.mirrorLeftHanded ? dispW - 1 - clampedX : clampedX;

  // 2. Undo scale to working canvas
  const scaleX = meta.workWidth / dispW;
  const scaleY = meta.workHeight / dispH;
  const workX = unMirroredX * scaleX;
  const workY = clampedY * scaleY;

  // 3. Undo square padding
  const trimX = workX - meta.padOffsetX;
  const trimY = workY - meta.padOffsetY;

  // 4. Undo union auto-trim offset
  const rawX = Math.round(trimX + meta.trimOffsetX);
  const rawY = Math.round(trimY + meta.trimOffsetY);

  return {
    x: clamp(rawX, 0, Math.max(0, meta.rawWidth - 1)),
    y: clamp(rawY, 0, Math.max(0, meta.rawHeight - 1)),
    sourceNominalSize: meta.rawNominalSize,
  };
}

/**
 * Lightweight preflight inspection helper that evaluates effective frame counts,
 * delays, transparency, and trimmed dimensions without running expensive pixel
 * resampling (bilinear/bicubic/scale2x).
 */
export function inspectEffectiveSizesForPreflight(
  item: LoadedCursorItem,
  options: ThemeBuildOptions
): {
  sizes: EffectivePreflightSizeInfo[];
  estimatedBytes: number;
} {
  const rawSizes = item.animation?.sizes ?? [];
  if (rawSizes.length === 0) {
    return { sizes: [], estimatedBytes: 0 };
  }

  const edits = normalizeAnimationEdits(item.animationEdits);
  const sizes: EffectivePreflightSizeInfo[] = [];
  const sourceNominals = new Set<number>();
  let maxNominal = 0;
  let bestFrameCount = 0;
  let totalBytes = 0;

  for (const sz of rawSizes) {
    const rawFrames = sz.frames;
    if (rawFrames.length === 0) continue;

    const activeRawIndices = getActiveRawFrameIndices(
      rawFrames.length,
      edits.excludedFrameIndices
    );
    const orderedRawIndices = buildEffectiveFrameOrder(
      activeRawIndices,
      edits.loopMode
    );
    const isAnimatedOutput = orderedRawIndices.length > 1;
    const activeFrames = activeRawIndices.map((i) => rawFrames[i]);
    const refW = activeFrames[0].width;
    const refH = activeFrames[0].height;

    const emptyActiveRawFrameIndices: number[] = [];
    let hasOutOfBoundsHotspot = false;
    for (const rawIdx of activeRawIndices) {
      const f = rawFrames[rawIdx];
      if (
        f.hotspotX < 0 ||
        f.hotspotY < 0 ||
        f.hotspotX >= f.width ||
        f.hotspotY >= f.height
      ) {
        hasOutOfBoundsHotspot = true;
      }
      const px = f.rgbaPixels;
      let isEmpty = !px || px.length < 4;
      if (!isEmpty) {
        isEmpty = true;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] > 0) {
            isEmpty = false;
            break;
          }
        }
      }
      if (isEmpty) {
        emptyActiveRawFrameIndices.push(rawIdx);
      }
    }

    let effW = refW;
    let effH = refH;
    if (edits.autoTrim) {
      const bounds = computeUnionAlphaBounds(activeFrames);
      if (bounds) {
        effW = bounds.width;
        effH = bounds.height;
      }
    }

    const effectiveDelaysMs = orderedRawIndices.map((rawIdx) =>
      computeEffectiveDelayMs(
        rawFrames[rawIdx].delayMs,
        edits.speedMultiplier,
        isAnimatedOutput,
        edits.frameDelayOverrides?.[rawIdx]
      )
    );

    const computedNominal = Math.max(effW, effH);
    sourceNominals.add(computedNominal);
    if (computedNominal > maxNominal) {
      maxNominal = computedNominal;
      bestFrameCount = orderedRawIndices.length;
    }

    if (options.linuxFriendly) {
      totalBytes += computedNominal * computedNominal * 4 * orderedRawIndices.length;
    } else {
      totalBytes += effW * effH * 4 * orderedRawIndices.length;
    }

    sizes.push({
      nominalSize: computedNominal,
      rawWidth: refW,
      rawHeight: refH,
      effectiveWidth: effW,
      effectiveHeight: effH,
      effectiveFrameCount: orderedRawIndices.length,
      effectiveDelaysMs,
      emptyActiveRawFrameIndices,
      hasOutOfBoundsHotspot,
    });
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
        : getLegacyDesiredSizes(maxNominal);

    for (const ds of desiredSizes) {
      if (sourceNominals.has(ds)) continue;
      if (ds > maxNominal && !options.allowUpscaling) continue;
      totalBytes += ds * ds * 4 * bestFrameCount;
    }
  }

  return { sizes, estimatedBytes: totalBytes };
}
