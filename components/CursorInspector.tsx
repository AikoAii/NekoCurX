"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  Pause,
  Play,
  Sparkles,
  Link2,
  Grid3X3,
} from "lucide-react";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import { normalizeCursorAnimation } from "@/lib/nkx/types";
import { getSymlinksForRole, sanitizeExtraName } from "@/lib/nkx/detector";
import { inspectXcursorHeader, writeXcursor } from "@/lib/nkx/xcursor-writer";
import CursorCanvas from "./CursorCanvas";
import { cn } from "@/lib/utils";

interface CursorInspectorProps {
  item: LoadedCursorItem | null;
  linuxFriendly: boolean;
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
}: CursorInspectorProps) {
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [backdrop, setBackdrop] = useState<BackdropMode>("checker-light");
  const [showHotspot, setShowHotspot] = useState(true);
  const [pixelated, setPixelated] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);

  const normalized = useMemo(() => {
    if (!item?.animation) return null;
    return normalizeCursorAnimation(item.animation, linuxFriendly);
  }, [item, linuxFriendly]);

  const rawSizeSet = useMemo(
    () => new Set(item?.rawSizes ?? []),
    [item?.rawSizes]
  );

  // Choose sensible default size when cursor changes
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
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Crosshair className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-semibold text-[#0b1226]">
          Cursor Inspector
        </h3>
        <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-500">
          Select any loaded <span className="font-mono">.ani</span> or{" "}
          <span className="font-mono">.cur</span> file to inspect frames,
          hotspot coordinates, synthesized sizes, and XCursor binary headers.
        </p>
      </div>
    );
  }

  const frames = activeSizeObj.frames;
  const safeFrameIdx = frames.length > 0 ? frameIndex % frames.length : 0;
  const activeFrame = frames[safeFrameIdx];
  const isAnimated = frames.length > 1;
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

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-bold text-[#0b1226]">
              {item.fileName}
            </h3>
            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
              {normalized.sourceFormat}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
            → {item.isExtra ? `extras/${sanitizeExtraName(item.fileName)}` : `cursors/${item.assignedRole}`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSingle}
          disabled={!xcursorMeta}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1226] transition hover:border-[#1677ff]/40 hover:bg-[#1677ff]/5 hover:text-[#1677ff] disabled:opacity-40"
          title="Download standalone Linux XCursor binary"
        >
          <Download className="h-3.5 w-3.5" />
          XCursor
        </button>
      </div>

      {/* Preview Stage */}
      <div className="p-4">
        <div
          className={cn(
            "relative flex h-[220px] items-center justify-center rounded-xl border border-slate-200/80 transition-colors",
            backdrop === "checker-light" && "checkerboard-light",
            backdrop === "checker-dark" && "checkerboard-dark border-slate-700",
            backdrop === "solid-white" && "bg-white",
            backdrop === "solid-dark" && "bg-[#0b1226] border-slate-800"
          )}
        >
          <CursorCanvas
            frames={frames}
            activeFrameIndex={safeFrameIdx}
            isPlaying={isPlaying}
            displaySize={148}
            showHotspot={showHotspot}
            pixelated={pixelated}
          />

          {/* Top-left coordinate badge */}
          <div className="absolute left-2.5 top-2.5 rounded-md bg-white/90 px-2 py-1 font-mono text-[10px] font-medium text-slate-700 shadow-sm backdrop-blur">
            {activeFrame.width}×{activeFrame.height} · hot ({activeFrame.hotspotX},{" "}
            {activeFrame.hotspotY})
          </div>

          {/* Bottom controls bar */}
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-white/90 p-1 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => setShowHotspot((v) => !v)}
              className={cn(
                "rounded-md p-1 transition",
                showHotspot
                  ? "bg-[#ff2e63]/10 text-[#ff2e63]"
                  : "text-slate-500 hover:bg-slate-100"
              )}
              title="Toggle hotspot crosshair"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPixelated((v) => !v)}
              className={cn(
                "rounded-md p-1 transition",
                pixelated
                  ? "bg-[#1677ff]/10 text-[#1677ff]"
                  : "text-slate-500 hover:bg-slate-100"
              )}
              title="Toggle nearest-neighbor pixel grid"
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-3.5 w-px bg-slate-200" />
            {(
              [
                { id: "checker-light", bg: "checkerboard-sm", title: "Light checkerboard" },
                { id: "checker-dark", bg: "checkerboard-dark", title: "Dark checkerboard" },
                { id: "solid-white", bg: "bg-white", title: "White background" },
                { id: "solid-dark", bg: "bg-[#0b1226]", title: "Dark background" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackdrop(opt.id)}
                title={opt.title}
                className={cn(
                  "h-4 w-4 rounded border transition",
                  opt.bg,
                  backdrop === opt.id
                    ? "border-[#1677ff] ring-2 ring-[#1677ff]/25"
                    : "border-slate-300"
                )}
              />
            ))}
          </div>
        </div>

        {/* Size selector */}
        <div className="mt-3.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Sizes ({normalized.sizes.length})</span>
            {linuxFriendly && (
              <span className="inline-flex items-center gap-1 normal-case tracking-normal text-[#7c5cfc]">
                <Sparkles className="h-3 w-3" />
                --linux-friendly active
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
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition",
                    active
                      ? "border-[#1677ff] bg-[#1677ff] text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"
                  )}
                >
                  {cs.nominalSize}px
                  {isSynthetic && (
                    <span
                      className={cn(
                        "rounded px-1 text-[9px] font-semibold uppercase",
                        active
                          ? "bg-white/25 text-white"
                          : "bg-[#7c5cfc]/10 text-[#7c5cfc]"
                      )}
                    >
                      scaled
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Animation Timeline */}
        {isAnimated && (
          <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0b1226] text-white transition hover:bg-[#1677ff]"
                  title={isPlaying ? "Pause animation" : "Play animation"}
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 translate-x-[1px]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((i) => (i - 1 + frames.length) % frames.length);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100"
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100"
                  title="Next frame"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-600">
                Frame {isPlaying ? `1–${frames.length}` : `${safeFrameIdx + 1}/${frames.length}`} ·{" "}
                {activeFrame.delayMs} ms
              </div>
            </div>
            <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
              {frames.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex(idx);
                  }}
                  className={cn(
                    "h-2 min-w-[14px] flex-1 rounded-full transition",
                    !isPlaying && idx === safeFrameIdx
                      ? "bg-[#1677ff]"
                      : "bg-slate-200 hover:bg-slate-300"
                  )}
                  title={`Jump to frame ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* XCursor Binary Verification + Metadata */}
        {xcursorMeta && (
          <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                XCursor Output
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#0b1226]">
                {xcursorMeta.header.magic} v{xcursorMeta.header.version} ·{" "}
                {formatBytes(xcursorMeta.header.byteLength)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Embedded Chunks
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#0b1226]">
                {xcursorMeta.header.imageCount} image
                {xcursorMeta.header.imageCount === 1 ? "" : "s"}
                {normalized.jifRate ? ` · ${normalized.jifRate} jif` : ""}
              </div>
            </div>
          </div>
        )}

        {/* Compatibility Symlinks */}
        {symlinks.length > 0 && (
          <div className="mt-3.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Link2 className="h-3 w-3" />
              Compatibility Aliases ({symlinks.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {symlinks.map((alias) => (
                <span
                  key={alias}
                  className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                >
                  {alias}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
