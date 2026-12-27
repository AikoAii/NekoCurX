"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Pause, Play, X } from "lucide-react";
import type { CursorFrame } from "@/lib/nkx/types";
import { cn } from "@/lib/utils";
import {
  formatPipMetaLabel,
  type PipSurfaceMode,
} from "@/lib/pip-preview";
import CursorCanvas from "./CursorCanvas";

interface CursorPipPreviewProps {
  visible: boolean;
  fileName: string;
  frames: CursorFrame[];
  frameIndex: number;
  isPlaying: boolean;
  speedMultiplier: number;
  showHotspot: boolean;
  hotspot: { x: number; y: number };
  surface: PipSurfaceMode;
  isRawMode?: boolean;
  onTogglePlay: () => void;
  onJumpToPreview: () => void;
  onDismiss: () => void;
}

export default function CursorPipPreview({
  visible,
  fileName,
  frames,
  frameIndex,
  isPlaying,
  speedMultiplier,
  showHotspot,
  hotspot,
  surface,
  isRawMode = false,
  onTogglePlay,
  onJumpToPreview,
  onDismiss,
}: CursorPipPreviewProps) {
  const [mounted, setMounted] = useState(false);
  const [isSmViewport, setIsSmViewport] = useState(true);

  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setIsSmViewport(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  const safeIdx =
    frames.length > 0
      ? ((Math.trunc(frameIndex) % frames.length) + frames.length) %
        frames.length
      : 0;
  const activeFrame = frames[safeIdx] ?? frames[0] ?? null;
  const isAnimated = frames.length > 1;

  const metaLabel = activeFrame
    ? formatPipMetaLabel({
        frameIndex: safeIdx,
        frameCount: frames.length,
        speedMultiplier: isRawMode ? 1 : speedMultiplier,
        width: activeFrame.width,
        height: activeFrame.height,
        isRaw: isRawMode,
      })
    : "—";

  const thumbDisplaySize = isSmViewport ? 76 : 54;

  return createPortal(
    <AnimatePresence>
      {visible && activeFrame && (
        <motion.aside
          key="cursor-pip-preview"
          role="complementary"
          aria-label="Floating cursor preview"
          data-testid="cursor-pip-preview"
          data-hotspot={`${hotspot.x},${hotspot.y}`}
          data-raw-mode={isRawMode ? "true" : "false"}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="neo-panel fixed bottom-3 right-3 z-40 max-w-[calc(100vw-1.5rem)] bg-[var(--bg-surface)] p-2 text-[var(--ink-primary)] sm:bottom-4 sm:right-4 sm:p-2.5"
        >
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Synchronized Mini Preview Stage (zero independent timer) */}
            <div
              data-testid="pip-stage"
              data-surface={surface}
              onClick={onJumpToPreview}
              title="Scroll back to main preview"
              className={cn(
                "relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-md border-[1.5px] transition-colors duration-100 sm:h-[88px] sm:w-[88px]",
                surface === "mist" && "checkerboard-mist",
                surface === "solid-light" && "bg-[#ffffff]",
                surface === "checker-dark" && "checkerboard-dark",
                surface === "grid" && "stage-grid-bg"
              )}
              style={{ borderColor: "var(--border-color)" }}
            >
              <CursorCanvas
                frames={frames}
                activeFrameIndex={safeIdx}
                isPlaying={false}
                displaySize={thumbDisplaySize}
                showHotspot={showHotspot}
                pixelated={true}
                respectAspectRatio={true}
                compactHotspot={true}
              />
              {isRawMode && (
                <span
                  data-testid="pip-raw-badge"
                  className="pointer-events-none absolute left-1 top-1 rounded border border-[var(--border-color)] bg-[var(--accent-note)] px-1 py-[1px] font-mono text-[9px] font-bold leading-none text-[#111318]"
                >
                  RAW
                </span>
              )}
            </div>

            {/* Info & Compact Controls */}
            <div className="flex w-[136px] min-w-0 flex-col gap-1.5 sm:w-[152px]">
              <div className="flex items-center justify-between gap-1">
                <p
                  data-testid="pip-filename"
                  title={fileName}
                  className="min-w-0 flex-1 truncate text-xs font-bold leading-tight text-[var(--ink-primary)]"
                >
                  {fileName}
                </p>
                <button
                  type="button"
                  data-testid="pip-dismiss-btn"
                  onClick={onDismiss}
                  aria-label="Hide floating preview"
                  title="Hide floating preview"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-[1.5px] border-transparent text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-color)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <p
                data-testid="pip-meta"
                className="truncate font-mono text-[11px] font-semibold leading-tight text-[var(--ink-secondary)] tabular-nums"
              >
                {metaLabel}
              </p>

              <div className="flex items-center gap-1.5 pt-0.5 pb-0.5 pr-0.5">
                {isAnimated && (
                  <button
                    type="button"
                    data-testid="pip-play-toggle"
                    onClick={onTogglePlay}
                    aria-label={
                      isPlaying
                        ? "Pause floating preview"
                        : "Play floating preview"
                    }
                    aria-pressed={isPlaying}
                    title={isPlaying ? "Pause animation" : "Play animation"}
                    className="neo-btn-sm inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap bg-[var(--accent)] px-2 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play
                          className="h-3 w-3 translate-x-[0.5px]"
                          aria-hidden="true"
                        />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  data-testid="pip-jump-btn"
                  onClick={onJumpToPreview}
                  aria-label="Scroll back to preview"
                  title="Scroll back to preview"
                  className={cn(
                    "neo-btn-sm inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]",
                    !isAnimated && "flex-1"
                  )}
                >
                  <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  <span className={cn(isAnimated ? "hidden sm:inline" : "inline")}>
                    Preview
                  </span>
                </button>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body
  );
}
