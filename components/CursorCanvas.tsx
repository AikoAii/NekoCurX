"use client";

import { useEffect, useRef } from "react";
import type { CursorFrame } from "@/lib/nkx/types";
import { cn } from "@/lib/utils";

interface CursorCanvasProps {
  frames: CursorFrame[];
  activeFrameIndex?: number;
  isPlaying?: boolean;
  displaySize: number;
  showHotspot?: boolean;
  pixelated?: boolean;
  className?: string;
}

export default function CursorCanvas({
  frames,
  activeFrameIndex = 0,
  isPlaying = true,
  displaySize,
  showHotspot = false,
  pixelated = false,
  className,
}: CursorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const internalIndexRef = useRef(0);
  const frameRef = useRef<CursorFrame | null>(null);

  // Sync controlled frame index when paused
  const currentFrame = frames.length
    ? frames[activeFrameIndex % frames.length]
    : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || frames.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = (frame: CursorFrame) => {
      canvas.width = frame.width;
      canvas.height = frame.height;
      const imageData = new ImageData(
        new Uint8ClampedArray(frame.rgbaPixels),
        frame.width,
        frame.height
      );
      ctx.putImageData(imageData, 0, 0);
      frameRef.current = frame;
    };

    if (!isPlaying || frames.length <= 1) {
      const idx = activeFrameIndex % frames.length;
      internalIndexRef.current = idx;
      draw(frames[idx]);
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const idx = internalIndexRef.current % frames.length;
      const frame = frames[idx];
      draw(frame);
      internalIndexRef.current = (idx + 1) % frames.length;
      const delay = Math.max(32, frame.delayMs || 100);
      timeoutId = setTimeout(tick, delay);
    };

    tick();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [frames, activeFrameIndex, isPlaying]);

  const hotspotFrame = isPlaying && frames.length > 1 ? frames[0] : currentFrame;
  const hotspotLeftPct =
    hotspotFrame && hotspotFrame.width > 0
      ? ((hotspotFrame.hotspotX + 0.5) / hotspotFrame.width) * 100
      : 0;
  const hotspotTopPct =
    hotspotFrame && hotspotFrame.height > 0
      ? ((hotspotFrame.hotspotY + 0.5) / hotspotFrame.height) * 100
      : 0;

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: displaySize, height: displaySize }}
    >
      <canvas
        ref={canvasRef}
        className={cn("h-full w-full select-none", pixelated && "[image-rendering:pixelated]")}
      />
      {showHotspot && hotspotFrame && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${hotspotLeftPct}%`,
            top: `${hotspotTopPct}%`,
          }}
        >
          <span className="block h-5 w-5 rounded-full border-2 border-[#ff2e63] shadow-[0_0_0_1px_rgba(255,255,255,0.9)]" />
          <span className="absolute left-1/2 top-1/2 block h-[1px] w-7 -translate-x-1/2 -translate-y-1/2 bg-[#ff2e63]" />
          <span className="absolute left-1/2 top-1/2 block h-7 w-[1px] -translate-x-1/2 -translate-y-1/2 bg-[#ff2e63]" />
        </div>
      )}
    </div>
  );
}
