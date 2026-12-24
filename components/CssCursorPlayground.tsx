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
}

export default function CssCursorPlayground({
  frame,
  scaleAlgorithm,
  roleName,
}: CssCursorPlaygroundProps) {
  const [copied, setCopied] = useState(false);

  // Encode PNG data URL strictly on input changes (zero timer spam during animation)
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
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  return (
    <div
      className="border-t pt-4"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
          <MousePointerClick className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
          Live CSS Playground
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-7 w-[88px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[var(--bg-subtle)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[#dae7f6] active:scale-[0.98]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-700" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy CSS
            </>
          )}
        </button>
      </div>

      <div
        data-testid="css-cursor-playground"
        data-cursor-css={preview.cssValue}
        className="grid grid-cols-3 gap-2 rounded-xl"
        style={{ cursor: preview.cssValue }}
      >
        <div className="flex flex-col items-center justify-center rounded-xl bg-[var(--bg-subtle)] px-2 py-3.5 text-[11px] font-medium text-[var(--ink-primary)]">
          Light Surface
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl bg-[var(--ink-primary)] px-2 py-3.5 text-[11px] font-medium text-white">
          Dark Surface
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl bg-[var(--bg-canvas)] px-2 py-3.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
          {preview.size}px ({preview.hotX},{preview.hotY})
        </div>
      </div>

      <p className="mt-2 truncate font-mono text-[11px] text-[var(--ink-secondary)]">
        {preview.snippet}
        {preview.clamped ? ` /* ${roleName}, clamped ≤128px */` : ` /* ${roleName} */`}
      </p>
    </div>
  );
}
