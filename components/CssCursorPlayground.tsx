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
    if (typeof document === "undefined" || frame.width <= 0 || frame.height <= 0) {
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
      snippet: `cursor: url("data:image/png;base64,...") ${hotX} ${hotY}, auto; /* ${roleName}, ${safeFrame.width}px */`,
    };
  }, [frame, scaleAlgorithm, roleName]);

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
    <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <MousePointerClick className="h-3.5 w-3.5 text-[#1677ff]" />
          Live CSS Playground
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-[#1677ff]/40 hover:text-[#1677ff]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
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
        className="grid grid-cols-3 gap-2 rounded-lg border border-dashed border-slate-300 bg-white p-2.5 text-center"
        style={{ cursor: preview.cssValue }}
      >
        <div className="flex flex-col items-center justify-center rounded-md bg-slate-50 px-2 py-3 text-[10px] font-medium text-slate-600">
          Hover Area
        </div>
        <div className="flex flex-col items-center justify-center rounded-md bg-[#0b1226] px-2 py-3 text-[10px] font-semibold text-white">
          Dark Surface
        </div>
        <div className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-white px-2 py-3 font-mono text-[10px] text-slate-500">
          {preview.size}px ({preview.hotX},{preview.hotY})
        </div>
      </div>

      <p className="mt-1.5 truncate font-mono text-[10px] text-slate-500">
        {preview.snippet}
        {preview.clamped ? " (clamped ≤128px)" : ""}
      </p>
    </div>
  );
}
