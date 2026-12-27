"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, MousePointerClick } from "lucide-react";
import { scaleFrame } from "@/lib/nkx/scaler";
import {
  MIN_FRAME_DELAY_MS,
  type CursorFrame,
  type ScaleAlgorithm,
} from "@/lib/nkx/types";

const MAX_PLAYGROUND_CURSOR_SIZE = 128;

interface CachedCursorPreview {
  dataUrl: string;
  hotX: number;
  hotY: number;
  size: number;
  clamped: boolean;
  cssValue: string;
  snippet: string;
}

interface CssCursorPlaygroundProps {
  frames: CursorFrame[];
  activeFrameIndex?: number;
  isPlaying?: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  roleName: string;
  onCopied?: (message: string) => void;
}

function encodeFramePreview(
  frame: CursorFrame,
  scaleAlgorithm: ScaleAlgorithm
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
    maxDim > MAX_PLAYGROUND_CURSOR_SIZE
      ? scaleFrame(frame, MAX_PLAYGROUND_CURSOR_SIZE, scaleAlgorithm)
      : frame;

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
    clamped: maxDim > MAX_PLAYGROUND_CURSOR_SIZE,
    cssValue: `url("${dataUrl}") ${hotX} ${hotY}, auto`,
    snippet: `cursor: url("data:image/png;base64,...") ${hotX} ${hotY}, auto;`,
  };
}

function getSafeIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((Math.trunc(index) % length) + length) % length;
}

export default function CssCursorPlayground({
  frames,
  activeFrameIndex = 0,
  isPlaying = true,
  scaleAlgorithm,
  roleName,
  onCopied,
}: CssCursorPlaygroundProps) {
  const [copied, setCopied] = useState(false);
  const [isActiveArea, setIsActiveArea] = useState(false);
  const [animFrameIdx, setAnimFrameIdx] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Lazy per-frame PNG data URL cache scoped strictly to the current (frames, scaleAlgorithm) pair
  const cacheRef = useRef<{
    frames: CursorFrame[];
    scaleAlgorithm: ScaleAlgorithm;
    map: Map<number, CachedCursorPreview | null>;
  }>({ frames, scaleAlgorithm, map: new Map() });

  const getCachedPreview = useCallback(
    (idx: number): CachedCursorPreview | null => {
      if (frames.length === 0) return null;
      const safeIdx = getSafeIndex(idx, frames.length);
      if (
        cacheRef.current.frames !== frames ||
        cacheRef.current.scaleAlgorithm !== scaleAlgorithm
      ) {
        cacheRef.current = {
          frames,
          scaleAlgorithm,
          map: new Map(),
        };
      }
      if (cacheRef.current.map.has(safeIdx)) {
        return cacheRef.current.map.get(safeIdx) ?? null;
      }
      const encoded = encodeFramePreview(frames[safeIdx], scaleAlgorithm);
      cacheRef.current.map.set(safeIdx, encoded);
      return encoded;
    },
    [frames, scaleAlgorithm]
  );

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

  const isAnimated = frames.length > 1;
  const shouldAnimate =
    isAnimated && isPlaying && isActiveArea && !prefersReducedMotion;
  const safePausedIndex = getSafeIndex(activeFrameIndex, frames.length);
  const baseIndex = isPlaying && isAnimated ? 0 : safePausedIndex;

  // Reset cached animation cursor index whenever frames/playback stop or change
  useEffect(() => {
    if (!shouldAnimate) {
      setAnimFrameIdx(0);
    }
  }, [shouldAnimate, frames, scaleAlgorithm]);

  // Run setTimeout-driven inline cursor URL swap only while active & playing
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
        // Warm cache once before updating React state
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

  if (!basePreview || !activePreview) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`cursor: ${basePreview.cssValue};`);
      setCopied(true);
      onCopied?.("CSS cursor snippet copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div
      className="border-t-[1.5px] pt-4"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink-primary)]">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]" />
          <span className="whitespace-nowrap">Live CSS Playground</span>
          {isAnimated && !prefersReducedMotion && isPlaying && (
            <span className="hidden truncate font-mono text-[10.5px] font-medium text-[var(--ink-secondary)] sm:inline">
              · {shouldAnimate ? "animating" : "hover to animate"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="neo-btn-sm inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy CSS
            </>
          )}
        </button>
      </div>

      <div
        data-testid="css-cursor-playground"
        data-cursor-css={basePreview.cssValue}
        data-css-anim-frame={String(displayedIndex)}
        data-css-animating={shouldAnimate ? "true" : "false"}
        tabIndex={0}
        onPointerEnter={() => setIsActiveArea(true)}
        onPointerLeave={() => setIsActiveArea(false)}
        onFocusCapture={() => setIsActiveArea(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsActiveArea(false);
          }
        }}
        className="flex flex-wrap items-center gap-2 pb-0.5 pr-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
        style={{ cursor: activePreview.cssValue }}
      >
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[#ffffff] px-3 text-xs font-semibold text-[#111318] shadow-[2px_2px_0_var(--shadow-color)]">
          Light Surface
        </div>
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[#111318] px-3 text-xs font-semibold text-[#f3f5f8] shadow-[2px_2px_0_var(--shadow-color)]">
          Dark Surface
        </div>
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 font-mono text-xs font-semibold text-[var(--ink-primary)] shadow-[2px_2px_0_var(--shadow-color)] tabular-nums">
          {basePreview.size}px ({basePreview.hotX}, {basePreview.hotY})
        </div>
      </div>

      <p className="mt-2.5 truncate font-mono text-[12px] text-[var(--ink-secondary)]">
        {basePreview.snippet}
        {basePreview.clamped
          ? ` /* ${roleName}, clamped ≤128px */`
          : ` /* ${roleName} */`}
      </p>
    </div>
  );
}
