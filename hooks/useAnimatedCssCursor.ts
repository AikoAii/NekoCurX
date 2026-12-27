"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scaleFrame } from "@/lib/nkx/scaler";
import {
  MIN_FRAME_DELAY_MS,
  type CursorFrame,
  type ScaleAlgorithm,
} from "@/lib/nkx/types";

export const DEFAULT_MAX_CSS_CURSOR_SIZE = 128;

export interface CachedCursorPreview {
  dataUrl: string;
  hotX: number;
  hotY: number;
  size: number;
  clamped: boolean;
  cssValue: string;
  snippet: string;
}

export function encodeFrameCssPreview(
  frame: CursorFrame,
  scaleAlgorithm: ScaleAlgorithm,
  maxSize: number = DEFAULT_MAX_CSS_CURSOR_SIZE,
  cssFallback: string = "auto"
): CachedCursorPreview | null {
  if (
    typeof document === "undefined" ||
    frame.width <= 0 ||
    frame.height <= 0
  ) {
    return null;
  }
  const maxDim = Math.max(frame.width, frame.height);
  const safeFrame =
    maxDim > maxSize ? scaleFrame(frame, maxSize, scaleAlgorithm) : frame;

  const canvas = document.createElement("canvas");
  canvas.width = safeFrame.width;
  canvas.height = safeFrame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.putImageData(
    new ImageData(
      new Uint8ClampedArray(safeFrame.rgbaPixels),
      safeFrame.width,
      safeFrame.height
    ),
    0,
    0
  );
  const dataUrl = canvas.toDataURL("image/png");
  const hotX = Math.max(
    0,
    Math.min(Math.round(safeFrame.hotspotX), safeFrame.width - 1)
  );
  const hotY = Math.max(
    0,
    Math.min(Math.round(safeFrame.hotspotY), safeFrame.height - 1)
  );

  return {
    dataUrl,
    hotX,
    hotY,
    size: safeFrame.width,
    clamped: maxDim > maxSize,
    cssValue: `url("${dataUrl}") ${hotX} ${hotY}, ${cssFallback}`,
    snippet: `cursor: url("data:image/png;base64,...") ${hotX} ${hotY}, ${cssFallback};`,
  };
}

export function usePrefersReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  return prefersReducedMotion;
}

function getSafeIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((Math.trunc(index) % length) + length) % length;
}

interface UseAnimatedCssCursorParams {
  frames: CursorFrame[];
  scaleAlgorithm: ScaleAlgorithm;
  activeFrameIndex?: number;
  isPlaying?: boolean;
  isActive?: boolean;
  maxSize?: number;
  cssFallback?: string;
}

/**
 * Shared lazy PNG data-URL cache and delayMs-accurate cursor animation timer
 * used by both CssCursorPlayground and DesktopSimulator.
 */
export function useAnimatedCssCursor({
  frames,
  scaleAlgorithm,
  activeFrameIndex = 0,
  isPlaying = true,
  isActive = false,
  maxSize = DEFAULT_MAX_CSS_CURSOR_SIZE,
  cssFallback = "auto",
}: UseAnimatedCssCursorParams) {
  const [animFrameIdx, setAnimFrameIdx] = useState(0);
  const prefersReducedMotion = usePrefersReducedMotion();

  const cacheRef = useRef<{
    frames: CursorFrame[];
    scaleAlgorithm: ScaleAlgorithm;
    maxSize: number;
    cssFallback: string;
    map: Map<number, CachedCursorPreview | null>;
  }>({
    frames,
    scaleAlgorithm,
    maxSize,
    cssFallback,
    map: new Map(),
  });

  const getCachedPreview = useCallback(
    (idx: number): CachedCursorPreview | null => {
      if (frames.length === 0) return null;
      const safeIdx = getSafeIndex(idx, frames.length);
      if (
        cacheRef.current.frames !== frames ||
        cacheRef.current.scaleAlgorithm !== scaleAlgorithm ||
        cacheRef.current.maxSize !== maxSize ||
        cacheRef.current.cssFallback !== cssFallback
      ) {
        cacheRef.current = {
          frames,
          scaleAlgorithm,
          maxSize,
          cssFallback,
          map: new Map(),
        };
      }
      if (cacheRef.current.map.has(safeIdx)) {
        return cacheRef.current.map.get(safeIdx) ?? null;
      }
      const encoded = encodeFrameCssPreview(
        frames[safeIdx],
        scaleAlgorithm,
        maxSize,
        cssFallback
      );
      cacheRef.current.map.set(safeIdx, encoded);
      return encoded;
    },
    [frames, scaleAlgorithm, maxSize, cssFallback]
  );

  const isAnimated = frames.length > 1;
  const shouldAnimate =
    isAnimated && isPlaying && isActive && !prefersReducedMotion;
  const safePausedIndex = getSafeIndex(activeFrameIndex, frames.length);
  const baseIndex = isPlaying && isAnimated ? 0 : safePausedIndex;

  useEffect(() => {
    if (!shouldAnimate) {
      setAnimFrameIdx(0);
    }
  }, [shouldAnimate, frames, scaleAlgorithm]);

  useEffect(() => {
    if (!shouldAnimate) return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let current = 0;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = Math.max(
        MIN_FRAME_DELAY_MS,
        frames[current]?.delayMs || 100
      );
      timeoutId = setTimeout(() => {
        if (cancelled) return;
        current = (current + 1) % frames.length;
        getCachedPreview(current);
        setAnimFrameIdx(current);
        scheduleNext();
      }, delay);
    };

    setAnimFrameIdx(0);
    getCachedPreview(0);
    scheduleNext();

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, [shouldAnimate, frames, getCachedPreview]);

  const basePreview = useMemo(() => {
    if (frames.length === 0) return null;
    return getCachedPreview(baseIndex);
  }, [frames.length, baseIndex, getCachedPreview]);

  const displayedIndex = shouldAnimate ? animFrameIdx : baseIndex;
  const activePreview = useMemo(() => {
    if (frames.length === 0) return null;
    return getCachedPreview(displayedIndex) ?? basePreview;
  }, [frames.length, displayedIndex, getCachedPreview, basePreview]);

  return {
    basePreview,
    activePreview,
    displayedIndex,
    isAnimated,
    shouldAnimate,
    prefersReducedMotion,
  };
}
