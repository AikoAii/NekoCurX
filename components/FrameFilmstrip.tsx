"use client";

import { useEffect, useRef } from "react";
import type { CursorFrame } from "@/lib/nkx/types";
import { cn } from "@/lib/utils";

interface FrameFilmstripProps {
  frames: CursorFrame[];
  activeFrameIndex: number;
  isPlaying: boolean;
  pixelated: boolean;
  onSelectFrame: (index: number) => void;
}

const MAX_THUMBNAIL_FRAMES = 64;

let sharedThumbScratchCanvas: HTMLCanvasElement | null = null;

function getSharedScratchCanvas(): HTMLCanvasElement {
  if (!sharedThumbScratchCanvas) {
    sharedThumbScratchCanvas = document.createElement("canvas");
  }
  return sharedThumbScratchCanvas;
}

function FrameThumbCanvas({
  frame,
  pixelated,
}: {
  frame: CursorFrame;
  pixelated: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height, rgbaPixels } = frame;
    if (width <= 0 || height <= 0 || rgbaPixels.byteLength < width * height * 4) {
      return;
    }

    const scratch = getSharedScratchCanvas();
    if (scratch.width !== width) scratch.width = width;
    if (scratch.height !== height) scratch.height = height;
    const sctx = scratch.getContext("2d");
    if (!sctx) return;

    // Build ImageData directly from current buffer bytes (no WeakMap) so mutated buffers can never serve stale thumbnails.
    const data = new Uint8ClampedArray(width * height * 4);
    data.set(rgbaPixels.subarray(0, width * height * 4));
    sctx.clearRect(0, 0, width, height);
    sctx.putImageData(new ImageData(data, width, height), 0, 0);

    const target = 32;
    if (canvas.width !== target) canvas.width = target;
    if (canvas.height !== target) canvas.height = target;
    ctx.clearRect(0, 0, target, target);
    ctx.imageSmoothingEnabled = !pixelated;
    const scale = Math.min(target / width, target / height);
    const drawW = Math.max(1, Math.round(width * scale));
    const drawH = Math.max(1, Math.round(height * scale));
    const dx = Math.floor((target - drawW) / 2);
    const dy = Math.floor((target - drawH) / 2);
    ctx.drawImage(scratch, 0, 0, width, height, dx, dy, drawW, drawH);
  }, [frame, pixelated]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={32}
      className={cn("h-8 w-8", pixelated && "[image-rendering:pixelated]")}
      aria-hidden="true"
    />
  );
}

export default function FrameFilmstrip({
  frames,
  activeFrameIndex,
  isPlaying,
  pixelated,
  onSelectFrame,
}: FrameFilmstripProps) {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const showThumbs = frames.length <= MAX_THUMBNAIL_FRAMES;

  useEffect(() => {
    if (isPlaying || !stripRef.current) return;
    const activeBtn = stripRef.current.querySelector<HTMLButtonElement>(
      `[data-frame-idx="${activeFrameIndex}"]`
    );
    if (!activeBtn) return;
    const container = stripRef.current;
    const left = activeBtn.offsetLeft;
    const right = left + activeBtn.offsetWidth;
    if (left < container.scrollLeft) {
      container.scrollLeft = Math.max(0, left - 8);
    } else if (right > container.scrollLeft + container.clientWidth) {
      container.scrollLeft = right - container.clientWidth + 8;
    }
  }, [activeFrameIndex, isPlaying]);

  if (!showThumbs) {
    return (
      <div
        ref={stripRef}
        className="mt-2.5 flex gap-1 overflow-x-auto pb-0.5"
        data-testid="frame-filmstrip-compact"
      >
        {frames.map((_, idx) => (
          <button
            key={idx}
            type="button"
            data-frame-idx={idx}
            onClick={() => onSelectFrame(idx)}
            aria-label={`Jump to frame ${idx + 1}`}
            className={cn(
              "h-2 min-w-[14px] flex-1 rounded-sm border transition-colors",
              !isPlaying && idx === activeFrameIndex
                ? "border-[var(--border-color)] bg-[var(--accent)]"
                : "border-[var(--border-color)]/35 bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)]"
            )}
            title={`Jump to frame ${idx + 1}`}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={stripRef}
      data-testid="frame-filmstrip"
      className="mt-2.5 flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 pt-0.5"
      role="listbox"
      aria-label="Animation frame filmstrip"
    >
      {frames.map((frame, idx) => {
        const active = !isPlaying && idx === activeFrameIndex;
        return (
          <button
            key={idx}
            type="button"
            role="option"
            aria-selected={active}
            data-frame-idx={idx}
            data-testid={`filmstrip-frame-${idx}`}
            onClick={() => onSelectFrame(idx)}
            title={`Frame #${idx + 1}${frame.delayMs > 0 ? ` · ${frame.delayMs} ms` : ""}`}
            className={cn(
              "group flex shrink-0 flex-col items-center gap-0.5 rounded-md border-[1.5px] p-1 transition-colors",
              active
                ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                : "border-[var(--border-color)]/35 bg-[var(--bg-surface)] hover:border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
            )}
          >
            <span className="checkerboard-mist inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--border-color)]/20">
              <FrameThumbCanvas frame={frame} pixelated={pixelated} />
            </span>
            <span className="font-mono text-[9.5px] font-semibold leading-none text-[var(--ink-secondary)] tabular-nums">
              #{idx + 1}
              {frame.delayMs > 0 ? `·${frame.delayMs}` : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}
