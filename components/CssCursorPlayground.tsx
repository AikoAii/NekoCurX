"use client";

import { useMemo, useState } from "react";
import { Check, Copy, MousePointerClick } from "lucide-react";
import { scaleFrame } from "@/lib/nkx/scaler";
import type { CursorFrame, ScaleAlgorithm } from "@/lib/nkx/types";

const MAX_PLAYGROUND_CURSOR_SIZE = 128;

interface CssCursorPlaygroundProps {
  /** Single representative active frame (frame 0 while playing, selected frame while paused). */
  frame: CursorFrame;
  scaleAlgorithm: ScaleAlgorithm;
  roleName: string;
  onCopied?: (message: string) => void;
}

export default function CssCursorPlayground({
  frame,
  scaleAlgorithm,
  roleName,
  onCopied,
}: CssCursorPlaygroundProps) {
  const [copied, setCopied] = useState(false);

  const preview = useMemo(() => {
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
  }, [frame, scaleAlgorithm]);

  if (!preview) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`cursor: ${preview.cssValue};`);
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
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink-primary)]">
          <MousePointerClick className="h-3.5 w-3.5 text-[var(--accent-link)]" />
          Live CSS Playground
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
        data-cursor-css={preview.cssValue}
        className="flex flex-wrap items-center gap-2 pb-0.5 pr-0.5"
        style={{ cursor: preview.cssValue }}
      >
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[#ffffff] px-3 text-xs font-semibold text-[#111318] shadow-[2px_2px_0_var(--shadow-color)]">
          Light Surface
        </div>
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[#111318] px-3 text-xs font-semibold text-[#f3f5f8] shadow-[2px_2px_0_var(--shadow-color)]">
          Dark Surface
        </div>
        <div className="inline-flex h-9 items-center justify-center rounded-[7px] border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 font-mono text-xs font-semibold text-[var(--ink-primary)] shadow-[2px_2px_0_var(--shadow-color)] tabular-nums">
          {preview.size}px ({preview.hotX}, {preview.hotY})
        </div>
      </div>

      <p className="mt-2.5 truncate font-mono text-[12px] text-[var(--ink-secondary)]">
        {preview.snippet}
        {preview.clamped
          ? ` /* ${roleName}, clamped ≤128px */`
          : ` /* ${roleName} */`}
      </p>
    </div>
  );
}
