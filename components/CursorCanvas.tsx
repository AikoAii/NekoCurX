"use client";

import { useEffect, useRef, useState } from "react";
import { MIN_FRAME_DELAY_MS, type CursorFrame } from "@/lib/nkx/types";
import { cn } from "@/lib/utils";

interface CursorCanvasProps {
  frames: CursorFrame[];
  activeFrameIndex?: number;
  isPlaying?: boolean;
  displaySize: number;
  showHotspot?: boolean;
  pixelated?: boolean;
  interactiveHotspot?: boolean;
  onHotspotPick?: (x: number, y: number) => void;
  onionSkin?: boolean;
  prevFrame?: CursorFrame | null;
  nextFrame?: CursorFrame | null;
  onFrameTick?: (frameIndex: number) => void;
  respectAspectRatio?: boolean;
  compactHotspot?: boolean;
  className?: string;
}

const ONION_PREV_TINT = "#2b59ff";
const ONION_NEXT_TINT = "#e11d48";
const ONION_PREV_ALPHA = 0.28;
const ONION_NEXT_ALPHA = 0.24;

const frameImageDataCache = new WeakMap<CursorFrame, ImageData>();

function getFrameImageData(frame: CursorFrame): ImageData {
  const cached = frameImageDataCache.get(frame);
  if (
    cached &&
    cached.width === frame.width &&
    cached.height === frame.height
  ) {
    return cached;
  }
  const copy = new Uint8ClampedArray(frame.rgbaPixels);
  const imageData = new ImageData(copy, frame.width, frame.height);
  frameImageDataCache.set(frame, imageData);
  return imageData;
}

function renderFrameToCanvas(
  target: HTMLCanvasElement,
  frame: CursorFrame
): void {
  if (target.width !== frame.width) target.width = frame.width;
  if (target.height !== frame.height) target.height = frame.height;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.putImageData(getFrameImageData(frame), 0, 0);
}

function drawTintedGhost(
  destCtx: CanvasRenderingContext2D,
  ghostCanvas: HTMLCanvasElement,
  frame: CursorFrame,
  tintColor: string,
  alpha: number,
  destW: number,
  destH: number
): void {
  renderFrameToCanvas(ghostCanvas, frame);
  const ghostCtx = ghostCanvas.getContext("2d");
  if (!ghostCtx) return;
  ghostCtx.save();
  ghostCtx.globalCompositeOperation = "source-in";
  ghostCtx.fillStyle = tintColor;
  ghostCtx.fillRect(0, 0, ghostCanvas.width, ghostCanvas.height);
  ghostCtx.restore();

  destCtx.save();
  destCtx.globalAlpha = alpha;
  destCtx.imageSmoothingEnabled = false;
  destCtx.drawImage(ghostCanvas, 0, 0, destW, destH);
  destCtx.restore();
}

function getSafeIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((Math.trunc(index) % length) + length) % length;
}

export default function CursorCanvas({
  frames,
  activeFrameIndex = 0,
  isPlaying = true,
  displaySize,
  showHotspot = false,
  pixelated = false,
  interactiveHotspot = false,
  onHotspotPick,
  onionSkin = false,
  prevFrame = null,
  nextFrame = null,
  onFrameTick,
  respectAspectRatio = false,
  compactHotspot = false,
  className,
}: CursorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const internalIndexRef = useRef(0);
  const draggingHotspotRef = useRef(false);
  const onFrameTickRef = useRef(onFrameTick);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    onFrameTickRef.current = onFrameTick;
  }, [onFrameTick]);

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

  const shouldPlay = isPlaying && frames.length > 1 && !prefersReducedMotion;
  const safeActiveIndex = getSafeIndex(activeFrameIndex, frames.length);
  const currentFrame = frames.length ? frames[safeActiveIndex] : null;
  const showOnion =
    Boolean(onionSkin) &&
    !shouldPlay &&
    frames.length > 1 &&
    Boolean(prevFrame || nextFrame);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || frames.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = (frame: CursorFrame, idx: number, withOnion: boolean) => {
      if (canvas.width !== frame.width) canvas.width = frame.width;
      if (canvas.height !== frame.height) canvas.height = frame.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (withOnion && typeof document !== "undefined") {
        if (!scratchCanvasRef.current) {
          scratchCanvasRef.current = document.createElement("canvas");
        }
        const scratch = scratchCanvasRef.current;
        if (prevFrame) {
          drawTintedGhost(
            ctx,
            scratch,
            prevFrame,
            ONION_PREV_TINT,
            ONION_PREV_ALPHA,
            canvas.width,
            canvas.height
          );
        }
        if (nextFrame && nextFrame !== prevFrame) {
          drawTintedGhost(
            ctx,
            scratch,
            nextFrame,
            ONION_NEXT_TINT,
            ONION_NEXT_ALPHA,
            canvas.width,
            canvas.height
          );
        }
        renderFrameToCanvas(scratch, frame);
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(scratch, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      } else {
        ctx.putImageData(getFrameImageData(frame), 0, 0);
      }

      canvas.dataset.frameIndex = String(idx);
    };

    if (!shouldPlay) {
      internalIndexRef.current = safeActiveIndex;
      draw(frames[safeActiveIndex], safeActiveIndex, showOnion);
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const idx = getSafeIndex(internalIndexRef.current, frames.length);
      const frame = frames[idx];
      draw(frame, idx, false);
      onFrameTickRef.current?.(idx);
      internalIndexRef.current = (idx + 1) % frames.length;
      const delay = Math.max(MIN_FRAME_DELAY_MS, frame.delayMs || 100);
      timeoutId = setTimeout(tick, delay);
    };

    tick();

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };
  }, [frames, safeActiveIndex, shouldPlay, showOnion, prevFrame, nextFrame]);

  const hotspotFrame = shouldPlay ? frames[0] : currentFrame;

  const emitHotspotFromPointer = (clientX: number, clientY: number) => {
    if (!onHotspotPick || !hotspotFrame) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    const px = Math.max(
      0,
      Math.min(Math.floor(relX * hotspotFrame.width), hotspotFrame.width - 1)
    );
    const py = Math.max(
      0,
      Math.min(Math.floor(relY * hotspotFrame.height), hotspotFrame.height - 1)
    );
    onHotspotPick(px, py);
  };

  const hotspotLeftPct =
    hotspotFrame && hotspotFrame.width > 0
      ? ((hotspotFrame.hotspotX + 0.5) / hotspotFrame.width) * 100
      : 0;
  const hotspotTopPct =
    hotspotFrame && hotspotFrame.height > 0
      ? ((hotspotFrame.hotspotY + 0.5) / hotspotFrame.height) * 100
      : 0;

  const aspectFrame = shouldPlay ? frames[0] : currentFrame;
  const maxDim = aspectFrame ? Math.max(1, aspectFrame.width, aspectFrame.height) : 1;
  const boxWidth =
    respectAspectRatio && aspectFrame
      ? Math.max(1, Math.round((aspectFrame.width / maxDim) * displaySize))
      : displaySize;
  const boxHeight =
    respectAspectRatio && aspectFrame
      ? Math.max(1, Math.round((aspectFrame.height / maxDim) * displaySize))
      : displaySize;

  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center",
        interactiveHotspot && "cursor-crosshair touch-none",
        className
      )}
      style={{ width: boxWidth, height: boxHeight }}
      onPointerDown={(e) => {
        if (!interactiveHotspot || !onHotspotPick) return;
        e.preventDefault();
        draggingHotspotRef.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        emitHotspotFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!interactiveHotspot || !draggingHotspotRef.current) return;
        emitHotspotFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (!draggingHotspotRef.current) return;
        draggingHotspotRef.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      onPointerCancel={() => {
        draggingHotspotRef.current = false;
      }}
    >
      <canvas
        ref={canvasRef}
        data-playing={shouldPlay ? "true" : "false"}
        data-onion-skin={showOnion ? "true" : "false"}
        className={cn(
          "h-full w-full select-none",
          pixelated && "[image-rendering:pixelated]"
        )}
      />
      {showHotspot && hotspotFrame && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${hotspotLeftPct}%`,
            top: `${hotspotTopPct}%`,
          }}
        >
          <span
            className={cn(
              "block rounded-full border-2 border-[#e11d48] shadow-[0_0_0_1px_rgba(255,255,255,0.92)]",
              compactHotspot ? "h-3.5 w-3.5" : "h-5 w-5"
            )}
          />
          <span
            className={cn(
              "absolute left-1/2 top-1/2 block h-[1px] -translate-x-1/2 -translate-y-1/2 bg-[#e11d48]",
              compactHotspot ? "w-4" : "w-7"
            )}
          />
          <span
            className={cn(
              "absolute left-1/2 top-1/2 block w-[1px] -translate-x-1/2 -translate-y-1/2 bg-[#e11d48]",
              compactHotspot ? "h-4" : "h-7"
            )}
          />
        </div>
      )}
    </div>
  );
}
