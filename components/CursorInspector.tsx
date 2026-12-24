"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  Grid3X3,
  Link2,
  Pause,
  Play,
} from "lucide-react";
import type { LoadedCursorItem, ScaleAlgorithm } from "@/lib/nkx/types";
import { normalizeCursorAnimation } from "@/lib/nkx/scaler";
import { getSymlinksForRole, sanitizeExtraName } from "@/lib/nkx/detector";
import { inspectXcursorHeader, writeXcursor } from "@/lib/nkx/xcursor-writer";
import CursorCanvas from "./CursorCanvas";
import CssCursorPlayground from "./CssCursorPlayground";
import { cn } from "@/lib/utils";

interface CursorInspectorProps {
  item: LoadedCursorItem | null;
  linuxFriendly: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  onHotspotChange: (
    itemId: string,
    sourceNominalSize: number,
    hotspotX: number,
    hotspotY: number
  ) => void;
}

type BackdropMode = "checker-light" | "checker-dark" | "solid-white" | "solid-dark";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CursorInspector({
  item,
  linuxFriendly,
  scaleAlgorithm,
  onHotspotChange,
}: CursorInspectorProps) {
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [backdrop, setBackdrop] = useState<BackdropMode>("checker-light");
  const [showHotspot, setShowHotspot] = useState(true);
  const [editHotspot, setEditHotspot] = useState(false);
  const [pixelated, setPixelated] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);

  const normalized = useMemo(() => {
    if (!item?.animation) return null;
    return normalizeCursorAnimation(
      item.animation,
      linuxFriendly,
      scaleAlgorithm
    );
  }, [item, linuxFriendly, scaleAlgorithm]);

  const rawSizeSet = useMemo(
    () => new Set(item?.rawSizes ?? []),
    [item?.rawSizes]
  );

  useEffect(() => {
    if (!normalized || normalized.sizes.length === 0) {
      setSelectedSize(null);
      setFrameIndex(0);
      setIsPlaying(true);
      return;
    }
    const preferred =
      normalized.sizes.find((s) => s.nominalSize === 64) ??
      normalized.sizes[normalized.sizes.length - 1];
    setSelectedSize(preferred.nominalSize);
    setFrameIndex(0);
    setIsPlaying(preferred.frames.length > 1);
  }, [item?.id, normalized?.sizes.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeSizeObj = useMemo(() => {
    if (!normalized || normalized.sizes.length === 0) return null;
    return (
      normalized.sizes.find((s) => s.nominalSize === selectedSize) ??
      normalized.sizes[normalized.sizes.length - 1]
    );
  }, [normalized, selectedSize]);

  const xcursorMeta = useMemo(() => {
    if (!normalized) return null;
    try {
      const bytes = writeXcursor(normalized);
      return { bytes, header: inspectXcursorHeader(bytes) };
    } catch {
      return null;
    }
  }, [normalized]);

  if (!item || !normalized || !activeSizeObj) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
          <Crosshair className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
          Select a cursor to inspect
        </h3>
        <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[var(--ink-secondary)]">
          Preview frames, tune hotspot coordinates, test live CSS rendering, and
          download individual XCursor binaries.
        </p>
      </div>
    );
  }

  const frames = activeSizeObj.frames;
  const safeFrameIdx = frames.length > 0 ? frameIndex % frames.length : 0;
  const activeFrame = frames[safeFrameIdx];
  const playgroundFrame =
    isPlaying && frames.length > 1 ? frames[0] : activeFrame;
  const isAnimated = frames.length > 1;
  const roleLabel = item.isExtra
    ? `extras/${sanitizeExtraName(item.fileName)}`
    : item.assignedRole;
  const symlinks =
    !item.isExtra && item.assignedRole
      ? getSymlinksForRole(item.assignedRole)
      : [];

  const handleDownloadSingle = () => {
    if (!xcursorMeta) return;
    const downloadName = item.isExtra
      ? sanitizeExtraName(item.fileName)
      : item.assignedRole || sanitizeExtraName(item.fileName);
    const buffer = xcursorMeta.bytes.slice().buffer as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyHotspot = (hx: number, hy: number) => {
    const clampedX = Math.max(
      0,
      Math.min(Math.round(hx), Math.max(0, activeFrame.width - 1))
    );
    const clampedY = Math.max(
      0,
      Math.min(Math.round(hy), Math.max(0, activeFrame.height - 1))
    );
    onHotspotChange(item.id, activeSizeObj.nominalSize, clampedX, clampedY);
  };

  return (
    <div className="space-y-3.5 p-4">
      {/* Item Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-[var(--ink-primary)]">
            {item.fileName}
          </h3>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-secondary)]">
            {normalized.sourceFormat} →{" "}
            {item.isExtra
              ? `extras/${sanitizeExtraName(item.fileName)}`
              : `cursors/${item.assignedRole}`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSingle}
          disabled={!xcursorMeta}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[#dae7f6] disabled:opacity-40 active:scale-[0.98]"
          title="Download standalone Linux XCursor binary"
        >
          <Download className="h-3.5 w-3.5" />
          XCursor
        </button>
      </div>

      {/* Preview Stage */}
      <div
        className={cn(
          "relative flex h-[196px] items-center justify-center rounded-xl transition-colors duration-150",
          backdrop === "checker-light" && "checkerboard-light",
          backdrop === "checker-dark" && "checkerboard-dark",
          backdrop === "solid-white" && "bg-[#f8fbff]",
          backdrop === "solid-dark" && "bg-[var(--ink-primary)]"
        )}
      >
        <CursorCanvas
          frames={frames}
          activeFrameIndex={safeFrameIdx}
          isPlaying={isPlaying}
          displaySize={136}
          showHotspot={showHotspot}
          pixelated={pixelated}
          interactiveHotspot={editHotspot}
          onHotspotPick={applyHotspot}
        />

        {/* Coordinate Readout */}
        <div
          data-testid="inspector-coords"
          className="absolute left-2.5 top-2.5 rounded-lg bg-white/92 px-2 py-1 font-mono text-[11px] font-medium text-[var(--ink-primary)] tabular-nums shadow-[0_1px_3px_rgba(18,32,51,0.1)] backdrop-blur-sm"
        >
          {activeFrame.width}×{activeFrame.height} · hot ({activeFrame.hotspotX},{" "}
          {activeFrame.hotspotY})
        </div>

        {editHotspot && (
          <div className="absolute right-2.5 top-2.5 rounded-lg bg-[#e11d48] px-2 py-1 text-[11px] font-semibold text-white shadow-sm">
            Click canvas
          </div>
        )}

        {/* Stage Controls */}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-white/92 p-1 shadow-[0_1px_3px_rgba(18,32,51,0.1)] backdrop-blur-sm">
          <button
            type="button"
            onClick={() => {
              setShowHotspot(true);
              setEditHotspot((v) => !v);
            }}
            aria-pressed={editHotspot}
            className={cn(
              "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors duration-150",
              editHotspot
                ? "bg-[#e11d48] text-white"
                : "text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            )}
            title="Click or drag on canvas to set hotspot"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => setShowHotspot((v) => !v)}
            aria-label="Toggle hotspot crosshair"
            className={cn(
              "rounded-md p-1 transition-colors duration-150",
              showHotspot
                ? "bg-[#e11d48]/10 text-[#e11d48]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            )}
            title="Toggle hotspot crosshair"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPixelated((v) => !v)}
            aria-label="Toggle nearest-neighbor pixel grid"
            className={cn(
              "rounded-md p-1 transition-colors duration-150",
              pixelated
                ? "bg-[var(--bg-subtle)] text-[var(--accent-ink)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            )}
            title="Toggle nearest-neighbor pixel grid"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
          <span
            className="mx-0.5 h-3.5 w-px"
            style={{ backgroundColor: "var(--border-hairline)" }}
            aria-hidden="true"
          />
          {(
            [
              { id: "checker-light", bg: "checkerboard-sm", title: "Light checkerboard" },
              { id: "checker-dark", bg: "checkerboard-dark", title: "Dark checkerboard" },
              { id: "solid-white", bg: "bg-white", title: "Light background" },
              { id: "solid-dark", bg: "bg-[var(--ink-primary)]", title: "Dark background" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setBackdrop(opt.id)}
              aria-label={opt.title}
              title={opt.title}
              className={cn(
                "h-4 w-4 rounded border transition-transform duration-150",
                opt.bg,
                backdrop === opt.id
                  ? "scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/25"
                  : "border-slate-300"
              )}
            />
          ))}
        </div>
      </div>

      {/* Inline Hotspot Coordinates Bar */}
      {editHotspot && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#fff1f2] px-3 py-2 text-xs text-[var(--ink-primary)]">
          <span className="font-semibold text-[#be123c]">Hotspot</span>
          <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)]">
            X
            <input
              type="number"
              aria-label="Hotspot X"
              min={0}
              max={Math.max(0, activeFrame.width - 1)}
              value={activeFrame.hotspotX}
              onChange={(e) =>
                applyHotspot(Number(e.target.value), activeFrame.hotspotY)
              }
              className="w-14 rounded-lg border border-rose-200 bg-white px-1.5 py-0.5 text-center font-mono text-xs text-[var(--ink-primary)] tabular-nums outline-none focus:border-[#e11d48]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)]">
            Y
            <input
              type="number"
              aria-label="Hotspot Y"
              min={0}
              max={Math.max(0, activeFrame.height - 1)}
              value={activeFrame.hotspotY}
              onChange={(e) =>
                applyHotspot(activeFrame.hotspotX, Number(e.target.value))
              }
              className="w-14 rounded-lg border border-rose-200 bg-white px-1.5 py-0.5 text-center font-mono text-xs text-[var(--ink-primary)] tabular-nums outline-none focus:border-[#e11d48]"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              applyHotspot(
                Math.floor(activeFrame.width / 2),
                Math.floor(activeFrame.height / 2)
              )
            }
            className="ml-auto rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.06)] transition-colors hover:bg-rose-50 active:scale-[0.98]"
          >
            Center
          </button>
        </div>
      )}

      {/* Sizes Strip */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--ink-primary)]">
            Sizes{" "}
            <span className="font-mono font-normal text-[var(--ink-secondary)] tabular-nums">
              ({normalized.sizes.length})
            </span>
          </span>
          {linuxFriendly && (
            <span className="font-mono text-[11px] text-[var(--accent-ink)]">
              {scaleAlgorithm}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {normalized.sizes.map((cs) => {
            const isSynthetic = !rawSizeSet.has(cs.nominalSize);
            const active = cs.nominalSize === activeSizeObj.nominalSize;
            return (
              <button
                key={cs.nominalSize}
                type="button"
                onClick={() => setSelectedSize(cs.nominalSize)}
                className={cn(
                  "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 font-mono text-xs font-medium tabular-nums transition-all duration-150 ease-out active:scale-[0.98]",
                  active
                    ? "bg-[var(--accent-solid)] text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[#dae7f6]"
                )}
              >
                {cs.nominalSize}px
                {isSynthetic && (
                  <span
                    className={cn(
                      "text-[10px]",
                      active ? "text-white/85" : "text-[var(--ink-secondary)]"
                    )}
                  >
                    *
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Flat Animation Timeline */}
      {isAnimated && (
        <div
          className="border-t pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? "Pause animation" : "Play animation"}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-solid)] text-white transition-transform duration-150 hover:bg-[#1d4ed8] active:scale-[0.95]"
                title={isPlaying ? "Pause animation" : "Play animation"}
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFrameIndex((i) => (i - 1 + frames.length) % frames.length);
                }}
                aria-label="Previous frame"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-primary)] transition-colors hover:bg-[#dae7f6] active:scale-[0.95]"
                title="Previous frame"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFrameIndex((i) => (i + 1) % frames.length);
                }}
                aria-label="Next frame"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-primary)] transition-colors hover:bg-[#dae7f6] active:scale-[0.95]"
                title="Next frame"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              Frame{" "}
              {isPlaying
                ? `1–${frames.length}`
                : `${safeFrameIdx + 1}/${frames.length}`}{" "}
              · {activeFrame.delayMs} ms
            </div>
          </div>

          <div className="mt-2.5 flex gap-1 overflow-x-auto pb-0.5">
            {frames.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFrameIndex(idx);
                }}
                aria-label={`Jump to frame ${idx + 1}`}
                className={cn(
                  "h-1.5 min-w-[14px] flex-1 rounded-full transition-colors duration-150",
                  !isPlaying && idx === safeFrameIdx
                    ? "bg-[var(--accent-solid)]"
                    : "bg-[var(--bg-subtle)] hover:bg-[#c8dbf0]"
                )}
                title={`Jump to frame ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Live CSS Cursor Playground */}
      <CssCursorPlayground
        frame={playgroundFrame}
        scaleAlgorithm={scaleAlgorithm}
        roleName={roleLabel}
      />

      {/* Flat XCursor Binary Spec */}
      {xcursorMeta && (
        <div
          className="grid grid-cols-2 gap-4 border-t pt-4 text-xs"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              XCursor Binary
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
              {xcursorMeta.header.magic} v{xcursorMeta.header.version} ·{" "}
              {formatBytes(xcursorMeta.header.byteLength)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Embedded Chunks
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
              {xcursorMeta.header.imageCount} image
              {xcursorMeta.header.imageCount === 1 ? "" : "s"}
              {normalized.jifRate ? ` · ${normalized.jifRate} jif` : ""}
            </div>
          </div>
        </div>
      )}

      {/* Flat Compatibility Aliases */}
      {symlinks.length > 0 && (
        <div
          className="border-t pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            Aliases{" "}
            <span className="font-mono font-normal text-[var(--ink-secondary)] tabular-nums">
              ({symlinks.length})
            </span>
          </div>
          <p className="font-mono text-[11px] leading-relaxed text-[var(--ink-secondary)]">
            {symlinks.join(" · ")}
          </p>
        </div>
      )}
    </div>
  );
}
