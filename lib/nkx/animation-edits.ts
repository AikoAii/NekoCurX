import {
  MIN_FRAME_DELAY_MS,
  type AnimationEditSettings,
  type CursorFrame,
  type CursorSize,
  type LoopMode,
} from "./types";

export const ANIMATION_SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const MIN_SPEED_MULTIPLIER = 0.25;
export const MAX_SPEED_MULTIPLIER = 4;

export const DEFAULT_ANIMATION_EDITS: AnimationEditSettings = {
  speedMultiplier: 1,
  loopMode: "normal",
  excludedFrameIndices: [],
  autoTrim: false,
};

export interface AlphaBoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface TrimOffsetInfo {
  offsetX: number;
  offsetY: number;
  rawWidth: number;
  rawHeight: number;
  trimmedWidth: number;
  trimmedHeight: number;
  wasTrimmed: boolean;
  skippedAllTransparent: boolean;
}

export interface EditedSizeResult {
  size: CursorSize;
  /** Raw 0-based frame indices corresponding 1:1 with `size.frames` */
  rawFrameIndices: number[];
  /** Trim offset applied to every frame in this size (null when autoTrim is off) */
  trimOffset: TrimOffsetInfo | null;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function sanitizeSpeedMultiplier(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  return clamp(Math.round(raw * 100) / 100, MIN_SPEED_MULTIPLIER, MAX_SPEED_MULTIPLIER);
}

export function sanitizeLoopMode(raw?: unknown): LoopMode {
  if (raw === "reverse" || raw === "ping-pong") {
    return raw;
  }
  return "normal";
}

export function sanitizeFrameDelayOverrides(
  raw?: Record<number, number>
): Record<number, number> | undefined {
  if (!raw) return undefined;
  const out: Record<number, number> = {};
  let hasAny = false;
  for (const [key, value] of Object.entries(raw)) {
    const idx = Number.parseInt(key, 10);
    if (!Number.isInteger(idx) || idx < 0) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      continue;
    }
    out[idx] = Math.max(MIN_FRAME_DELAY_MS, Math.round(value));
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

export function sanitizeExcludedIndices(
  totalRawFrames: number,
  excluded?: ReadonlyArray<number>
): number[] {
  if (!excluded || excluded.length === 0 || totalRawFrames <= 1) {
    return [];
  }
  const unique = new Set<number>();
  for (const entry of excluded) {
    if (
      typeof entry === "number" &&
      Number.isInteger(entry) &&
      entry >= 0 &&
      entry < totalRawFrames
    ) {
      unique.add(entry);
    }
  }
  const sorted = Array.from(unique).sort((a, b) => a - b);
  // Always keep at least 1 active raw frame.
  if (sorted.length >= totalRawFrames) {
    const trimmed = sorted.filter((idx) => idx !== 0);
    if (trimmed.length >= totalRawFrames) {
      return sorted.slice(0, totalRawFrames - 1);
    }
    return trimmed;
  }
  return sorted;
}

/**
 * Returns a clean, serializable copy of AnimationEditSettings.
 */
export function normalizeAnimationEdits(
  raw?: Partial<AnimationEditSettings> | null
): AnimationEditSettings {
  if (!raw) {
    return {
      speedMultiplier: 1,
      loopMode: "normal",
      excludedFrameIndices: [],
      autoTrim: false,
    };
  }
  const uniqueExcluded = Array.from(
    new Set(
      (raw.excludedFrameIndices ?? []).filter(
        (n) => typeof n === "number" && Number.isInteger(n) && n >= 0
      )
    )
  ).sort((a, b) => a - b);
  const cleanedDelays = sanitizeFrameDelayOverrides(raw.frameDelayOverrides);

  return {
    speedMultiplier: sanitizeSpeedMultiplier(raw.speedMultiplier),
    loopMode: sanitizeLoopMode(raw.loopMode),
    excludedFrameIndices: uniqueExcluded,
    ...(cleanedDelays ? { frameDelayOverrides: cleanedDelays } : {}),
    autoTrim: Boolean(raw.autoTrim),
  };
}

export function cloneAnimationEdits(
  edits?: AnimationEditSettings | null
): AnimationEditSettings | undefined {
  if (!edits || isDefaultAnimationEdits(edits)) return undefined;
  return normalizeAnimationEdits(edits);
}

export function isDefaultAnimationEdits(
  edits?: Partial<AnimationEditSettings> | null
): boolean {
  if (!edits) return true;
  const speed = sanitizeSpeedMultiplier(edits.speedMultiplier);
  const loopMode = sanitizeLoopMode(edits.loopMode);
  const excludedCount = edits.excludedFrameIndices?.length ?? 0;
  const delayCount = edits.frameDelayOverrides
    ? Object.keys(edits.frameDelayOverrides).length
    : 0;
  return (
    speed === 1 &&
    loopMode === "normal" &&
    excludedCount === 0 &&
    delayCount === 0 &&
    !edits.autoTrim
  );
}

/**
 * Toggles exclusion of a raw source frame index while guaranteeing at least
 * one active frame remains.
 */
export function toggleExcludedFrameIndex(
  totalRawFrames: number,
  currentExcluded: ReadonlyArray<number>,
  rawIndex: number
): number[] {
  if (
    totalRawFrames <= 0 ||
    !Number.isInteger(rawIndex) ||
    rawIndex < 0 ||
    rawIndex >= totalRawFrames
  ) {
    return sanitizeExcludedIndices(totalRawFrames, currentExcluded);
  }
  const sanitized = sanitizeExcludedIndices(totalRawFrames, currentExcluded);
  if (sanitized.includes(rawIndex)) {
    return sanitized.filter((idx) => idx !== rawIndex);
  }
  const activeCount = totalRawFrames - sanitized.length;
  if (activeCount <= 1) {
    return sanitized;
  }
  return [...sanitized, rawIndex].sort((a, b) => a - b);
}

export function getActiveRawFrameIndices(
  totalRawFrames: number,
  excluded?: ReadonlyArray<number>
): number[] {
  if (totalRawFrames <= 0) return [];
  const excludedSet = new Set(sanitizeExcludedIndices(totalRawFrames, excluded));
  const active: number[] = [];
  for (let i = 0; i < totalRawFrames; i++) {
    if (!excludedSet.has(i)) active.push(i);
  }
  return active.length > 0 ? active : [0];
}

/**
 * Builds the effective sequence of raw frame indices for the chosen loop mode.
 * `ping-pong` never duplicates the start or end frames:
 * - [0]         -> [0]
 * - [0,1]       -> [0,1]
 * - [0,1,2,3]   -> [0,1,2,3,2,1]
 */
export function buildEffectiveFrameOrder(
  activeRawIndices: ReadonlyArray<number>,
  loopMode: LoopMode
): number[] {
  if (activeRawIndices.length <= 1 || loopMode === "normal") {
    return activeRawIndices.slice();
  }
  if (loopMode === "reverse") {
    return activeRawIndices.slice().reverse();
  }
  // ping-pong
  if (activeRawIndices.length <= 2) {
    return activeRawIndices.slice();
  }
  return [
    ...activeRawIndices,
    ...activeRawIndices.slice(1, -1).reverse(),
  ];
}

/**
 * Computes effective frame delay in milliseconds.
 * Enforces the 16ms XCursor floor on animated outputs (2+ effective frames)
 * while preserving 0ms on static single-frame cursors.
 */
export function computeEffectiveDelayMs(
  rawDelayMs: number,
  speedMultiplier: number,
  isAnimatedOutput: boolean,
  delayOverrideMs?: number
): number {
  const safeSpeed = sanitizeSpeedMultiplier(speedMultiplier);
  const hasOverride =
    typeof delayOverrideMs === "number" &&
    Number.isFinite(delayOverrideMs) &&
    delayOverrideMs > 0;
  const baseDelay = hasOverride
    ? delayOverrideMs
    : Number.isFinite(rawDelayMs) && rawDelayMs > 0
    ? rawDelayMs
    : 0;

  if (!isAnimatedOutput) {
    if (baseDelay <= 0) return 0;
    return Math.max(MIN_FRAME_DELAY_MS, Math.round(baseDelay / safeSpeed));
  }

  const effectiveBase = baseDelay > 0 ? baseDelay : 100;
  return Math.max(MIN_FRAME_DELAY_MS, Math.round(effectiveBase / safeSpeed));
}

/**
 * Computes a shared union bounding box covering all non-transparent pixels
 * (alpha > 0) across all supplied frames so animated cursors never jitter.
 * Returns null if all frames are completely transparent or have mismatched dimensions.
 */
export function computeUnionAlphaBounds(
  frames: ReadonlyArray<CursorFrame>
): AlphaBoundingBox | null {
  if (frames.length === 0) return null;
  const refW = frames[0].width;
  const refH = frames[0].height;
  if (refW <= 0 || refH <= 0) return null;

  for (let f = 1; f < frames.length; f++) {
    if (frames[f].width !== refW || frames[f].height !== refH) {
      return null;
    }
  }

  let minX = refW;
  let minY = refH;
  let maxX = -1;
  let maxY = -1;

  for (let f = 0; f < frames.length; f++) {
    const px = frames[f].rgbaPixels;
    for (let y = 0; y < refH; y++) {
      const rowOffset = y * refW * 4;
      for (let x = 0; x < refW; x++) {
        if (px[rowOffset + x * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Crops a single frame to the given union bounding box without mutating input
 * pixels and shifts the hotspot by (-minX, -minY) clamped to trimmed bounds.
 */
export function trimFrameToBounds(
  frame: CursorFrame,
  bounds: AlphaBoundingBox,
  overrideDelayMs?: number
): CursorFrame {
  const newW = Math.max(1, bounds.width);
  const newH = Math.max(1, bounds.height);
  const out = new Uint8ClampedArray(newW * newH * 4);
  const src = frame.rgbaPixels;
  const rowBytes = newW * 4;

  for (let y = 0; y < newH; y++) {
    const srcStart = ((y + bounds.minY) * frame.width + bounds.minX) * 4;
    const dstStart = y * rowBytes;
    out.set(src.subarray(srcStart, srcStart + rowBytes), dstStart);
  }

  return {
    width: newW,
    height: newH,
    hotspotX: clamp(Math.round(frame.hotspotX - bounds.minX), 0, newW - 1),
    hotspotY: clamp(Math.round(frame.hotspotY - bounds.minY), 0, newH - 1),
    delayMs: overrideDelayMs !== undefined ? overrideDelayMs : frame.delayMs,
    rgbaPixels: out,
  };
}

/**
 * Applies non-destructive animation edits to one raw CursorSize without
 * mutating the source frame objects or pixel buffers.
 */
export function applyAnimationEditsToSize(
  size: CursorSize,
  rawEdits?: Partial<AnimationEditSettings> | null
): EditedSizeResult {
  const rawFrames = size.frames;
  if (rawFrames.length === 0) {
    return {
      size,
      rawFrameIndices: [],
      trimOffset: null,
    };
  }

  const edits = normalizeAnimationEdits(rawEdits);
  const activeRawIndices = getActiveRawFrameIndices(
    rawFrames.length,
    edits.excludedFrameIndices
  );
  const orderedRawIndices = buildEffectiveFrameOrder(
    activeRawIndices,
    edits.loopMode
  );
  const isAnimatedOutput = orderedRawIndices.length > 1;
  const activeRawFrames = activeRawIndices.map((idx) => rawFrames[idx]);

  const refW = activeRawFrames[0].width;
  const refH = activeRawFrames[0].height;
  let trimOffset: TrimOffsetInfo | null = null;
  let bounds: AlphaBoundingBox | null = null;

  if (edits.autoTrim) {
    bounds = computeUnionAlphaBounds(activeRawFrames);
    if (!bounds) {
      trimOffset = {
        offsetX: 0,
        offsetY: 0,
        rawWidth: refW,
        rawHeight: refH,
        trimmedWidth: refW,
        trimmedHeight: refH,
        wasTrimmed: false,
        skippedAllTransparent: true,
      };
    } else {
      const wasTrimmed =
        bounds.minX !== 0 ||
        bounds.minY !== 0 ||
        bounds.width !== refW ||
        bounds.height !== refH;
      trimOffset = {
        offsetX: bounds.minX,
        offsetY: bounds.minY,
        rawWidth: refW,
        rawHeight: refH,
        trimmedWidth: bounds.width,
        trimmedHeight: bounds.height,
        wasTrimmed,
        skippedAllTransparent: false,
      };
    }
  }

  const needsTrim = Boolean(bounds && trimOffset?.wasTrimmed);
  const nextFrames: CursorFrame[] = orderedRawIndices.map((rawIdx) => {
    const srcFrame = rawFrames[rawIdx];
    const overrideDelay = edits.frameDelayOverrides?.[rawIdx];
    const effectiveDelay = computeEffectiveDelayMs(
      srcFrame.delayMs,
      edits.speedMultiplier,
      isAnimatedOutput,
      overrideDelay
    );

    if (needsTrim && bounds) {
      return trimFrameToBounds(srcFrame, bounds, effectiveDelay);
    }

    if (effectiveDelay === srcFrame.delayMs) {
      return srcFrame;
    }

    return {
      ...srcFrame,
      delayMs: effectiveDelay,
    };
  });

  const nextNominalSize =
    needsTrim && bounds
      ? Math.max(bounds.width, bounds.height)
      : size.nominalSize;

  return {
    size: {
      ...size,
      nominalSize: nextNominalSize,
      frames: nextFrames,
    },
    rawFrameIndices: orderedRawIndices,
    trimOffset,
  };
}
