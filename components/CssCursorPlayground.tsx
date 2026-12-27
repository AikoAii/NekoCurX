"use client";

import { useState } from "react";
import { Check, Copy, Monitor, MousePointerClick } from "lucide-react";
import { useAnimatedCssCursor } from "@/hooks/useAnimatedCssCursor";
import type { CursorFrame, ScaleAlgorithm } from "@/lib/nkx/types";

interface CssCursorPlaygroundProps {
  frames: CursorFrame[];
  activeFrameIndex?: number;
  isPlaying?: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  roleName: string;
  onCopied?: (message: string) => void;
  onOpenDesktopSim?: () => void;
}

export default function CssCursorPlayground({
  frames,
  activeFrameIndex = 0,
  isPlaying = true,
  scaleAlgorithm,
  roleName,
  onCopied,
  onOpenDesktopSim,
}: CssCursorPlaygroundProps) {
  const [copied, setCopied] = useState(false);
  const [isActiveArea, setIsActiveArea] = useState(false);

  const {
    basePreview,
    activePreview,
    displayedIndex,
    isAnimated,
    shouldAnimate,
    prefersReducedMotion,
  } = useAnimatedCssCursor({
    frames,
    scaleAlgorithm,
    activeFrameIndex,
    isPlaying,
    isActive: isActiveArea,
  });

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
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink-primary)]">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]" />
          <span className="whitespace-nowrap">Live CSS Playground</span>
          {isAnimated && !prefersReducedMotion && isPlaying && (
            <span className="hidden truncate font-mono text-[10.5px] font-medium text-[var(--ink-secondary)] sm:inline">
              · {shouldAnimate ? "animating" : "hover to animate"}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenDesktopSim && (
            <button
              type="button"
              data-testid="open-desktop-sim-btn"
              onClick={onOpenDesktopSim}
              className="neo-btn-sm inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--accent-note)] px-2.5 text-xs font-semibold text-[#111318] hover:bg-[var(--accent-note-hover)]"
              title="Test all 15 cursor roles inside the full-width mini desktop simulator"
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop Sim
            </button>
          )}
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
