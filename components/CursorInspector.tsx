"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import type {
  AnimationEditSettings,
  DownscaleAlgorithm,
  FitMode,
  LoadedCursorItem,
  PixelEffectSettings,
  ScaleAlgorithm,
  ScalingOverride,
  TargetCursorSize,
} from "@/lib/nkx/types";
import {
  mapDisplayPointToRawHotspot,
  resolveEffectiveCursorAnimation,
} from "@/lib/nkx/effective-pipeline";
import { normalizeAnimationEdits } from "@/lib/nkx/animation-edits";
import { getSymlinksForRole, sanitizeExtraName } from "@/lib/nkx/detector";
import { getRoleDescription, getRoleLabel } from "@/lib/nkx/role-labels";
import { summarizeFrameTiming } from "@/lib/nkx/frame-timing";
import { inspectXcursorHeader, writeXcursor } from "@/lib/nkx/xcursor-writer";
import AnimationEditorControls from "./AnimationEditorControls";
import CursorCanvas from "./CursorCanvas";
import CursorPipPreview from "./CursorPipPreview";
import {
  STICKY_HEADER_OFFSET_PX,
  getPipScrollBehavior,
  shouldShowCursorPip,
} from "@/lib/pip-preview";
import CssCursorPlayground from "./CssCursorPlayground";
import { cn } from "@/lib/utils";

interface CursorInspectorProps {
  item: LoadedCursorItem | null;
  linuxFriendly: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  targetSizes?: TargetCursorSize[];
  fitMode?: FitMode;
  allowUpscaling?: boolean;
  upscaleAlgorithm?: ScaleAlgorithm;
  downscaleAlgorithm?: DownscaleAlgorithm;
  mirrorLeftHanded?: boolean;
  togglePlaySignal?: number;
  onHotspotChange: (
    itemId: string,
    sourceNominalSize: number,
    hotspotX: number,
    hotspotY: number
  ) => void;
  onAnimationEditChange?: (
    itemId: string,
    nextEdits: AnimationEditSettings | undefined,
    coalesceKey?: string | null
  ) => void;
  onScalingOverrideChange?: (itemId: string, override: ScalingOverride) => void;
  onPixelEffectsChange?: (
    itemId: string,
    nextEffects: PixelEffectSettings | undefined,
    coalesceKey?: string | null
  ) => void;
  onNotify?: (message: string, tone?: "success" | "info") => void;
  onOpenDesktopSim?: () => void;
  isInspectActive?: boolean;
  panelVisibleHint?: string;
}

type BackdropMode = "mist" | "solid-light" | "checker-dark" | "grid";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CursorInspector({
  item,
  linuxFriendly,
  scaleAlgorithm,
  targetSizes,
  fitMode = "pad",
  allowUpscaling = false,
  upscaleAlgorithm,
  downscaleAlgorithm,
  mirrorLeftHanded = false,
  togglePlaySignal = 0,
  onHotspotChange,
  onAnimationEditChange,
  onScalingOverrideChange,
  onPixelEffectsChange,
  onNotify,
  onOpenDesktopSim,
  isInspectActive = true,
  panelVisibleHint,
}: CursorInspectorProps) {
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [backdrop, setBackdrop] = useState<BackdropMode>("mist");
  const [showHotspot, setShowHotspot] = useState(true);
  const [editHotspot, setEditHotspot] = useState(false);
  const [onionSkin, setOnionSkin] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isCanvasScrolledOut, setIsCanvasScrolledOut] = useState(false);
  const [pipDismissed, setPipDismissed] = useState(false);
  const [pipFrameIndex, setPipFrameIndex] = useState(0);

  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const liveFrameRef = useRef(0);
  const pipVisibleRef = useRef(false);

  const effective = useMemo(() => {
    if (!item?.animation) return null;
    return resolveEffectiveCursorAnimation(item, {
      themeName: "",
      comment: "",
      author: "",
      linuxFriendly,
      scaleAlgorithm,
      targetSizes,
      fitMode,
      allowUpscaling,
      upscaleAlgorithm,
      downscaleAlgorithm,
      mirrorLeftHanded,
    });
  }, [
    item,
    linuxFriendly,
    scaleAlgorithm,
    targetSizes,
    fitMode,
    allowUpscaling,
    upscaleAlgorithm,
    downscaleAlgorithm,
    mirrorLeftHanded,
  ]);

  const normalized = effective?.animation ?? null;
  const effectiveDownscaleAlgo: DownscaleAlgorithm =
    effective?.scaling.downscaleAlgorithm ??
    downscaleAlgorithm ??
    (scaleAlgorithm === "nearest" ||
    scaleAlgorithm === "bicubic" ||
    scaleAlgorithm === "bilinear"
      ? scaleAlgorithm
      : "bilinear");
  const effectiveUpscaleAlgo: ScaleAlgorithm =
    effective?.scaling.upscaleAlgorithm ?? upscaleAlgorithm ?? scaleAlgorithm;

  const [pixelated, setPixelated] = useState(
    effectiveDownscaleAlgo === "nearest"
  );

  useEffect(() => {
    setPixelated(effectiveDownscaleAlgo === "nearest");
  }, [effectiveDownscaleAlgo]);

  useEffect(() => {
    if (togglePlaySignal > 0) {
      setIsPlaying((prev) => !prev);
    }
  }, [togglePlaySignal]);

  const rawSizeSet = useMemo(
    () => new Set(item?.rawSizes ?? []),
    [item?.rawSizes]
  );

  // Reset playback state when switching to a different cursor item
  useEffect(() => {
    if (!normalized || normalized.sizes.length === 0) {
      setSelectedSize(null);
      setFrameIndex(0);
      setIsPlaying(true);
      setOnionSkin(false);
      return;
    }
    const preferred =
      normalized.sizes.find((s) => s.nominalSize === 64) ??
      normalized.sizes[normalized.sizes.length - 1];
    setSelectedSize(preferred.nominalSize);
    setFrameIndex(0);
    setIsPlaying(preferred.frames.length > 1);
  }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep selectedSize valid when Auto-Trim or targetSizes change available sizes
  useEffect(() => {
    if (!normalized || normalized.sizes.length === 0) return;
    if (
      selectedSize !== null &&
      normalized.sizes.some((s) => s.nominalSize === selectedSize)
    ) {
      return;
    }
    const preferred =
      normalized.sizes.find((s) => s.nominalSize === 64) ??
      normalized.sizes[normalized.sizes.length - 1];
    setSelectedSize(preferred.nominalSize);
  }, [normalized, selectedSize]);

  const activeSizeObj = useMemo(() => {
    if (!normalized || normalized.sizes.length === 0) return null;
    return (
      normalized.sizes.find((s) => s.nominalSize === selectedSize) ??
      normalized.sizes[normalized.sizes.length - 1]
    );
  }, [normalized, selectedSize]);

  const [xcursorMeta, setXcursorMeta] = useState<{
    source: typeof normalized;
    bytes: Uint8Array;
    header: ReturnType<typeof inspectXcursorHeader>;
  } | null>(null);
  const [isMetaPending, setIsMetaPending] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!normalized) {
      setXcursorMeta(null);
      setIsMetaPending(false);
      return;
    }

    setIsMetaPending(true);
    const timerId = setTimeout(() => {
      if (!mountedRef.current) return;
      try {
        const bytes = writeXcursor(normalized);
        setXcursorMeta({
          source: normalized,
          bytes,
          header: inspectXcursorHeader(bytes),
        });
      } catch {
        setXcursorMeta(null);
      } finally {
        if (mountedRef.current) {
          setIsMetaPending(false);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timerId);
    };
  }, [normalized]);

  const hasValidItem = Boolean(item && effective && normalized && activeSizeObj);
  const pipVisible =
    isInspectActive && hasValidItem && isCanvasScrolledOut && !pipDismissed;

  useEffect(() => {
    pipVisibleRef.current = pipVisible;
    if (pipVisible) {
      setPipFrameIndex(isPlaying ? liveFrameRef.current : frameIndex);
    }
  }, [pipVisible, isPlaying, frameIndex]);

  useEffect(() => {
    const target = canvasWrapperRef.current;
    if (
      !isInspectActive ||
      !hasValidItem ||
      !target ||
      typeof IntersectionObserver === "undefined"
    ) {
      setIsCanvasScrolledOut(false);
      return;
    }

    const headerHeight = (() => {
      const h = document.querySelector("header")?.getBoundingClientRect().height;
      return h && h > 0 ? Math.round(h) : STICKY_HEADER_OFFSET_PX;
    })();

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const rect = entry.boundingClientRect;
        if (entry.isIntersecting) {
          setIsCanvasScrolledOut(false);
          setPipDismissed(false);
        } else {
          setIsCanvasScrolledOut(
            shouldShowCursorPip({
              isInspectActive: true,
              isIntersecting: entry.isIntersecting,
              boundingTop: rect.top,
              boundingWidth: rect.width,
              boundingHeight: rect.height,
              headerHeight,
              dismissed: false,
            })
          );
        }
      },
      {
        root: null,
        rootMargin: `-${headerHeight}px 0px 0px 0px`,
        threshold: 0,
      }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [isInspectActive, hasValidItem, item?.id, panelVisibleHint]);

  const handleCanvasFrameTick = useCallback((idx: number) => {
    liveFrameRef.current = idx;
    if (pipVisibleRef.current) {
      setPipFrameIndex(idx);
    }
  }, []);

  const handleJumpToPreview = useCallback(() => {
    const stage = previewStageRef.current;
    if (!stage) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const behavior = getPipScrollBehavior(reducedMotion);
    const headerHeight =
      document.querySelector("header")?.getBoundingClientRect().height ??
      STICKY_HEADER_OFFSET_PX;

    const scrollParent = stage.closest<HTMLElement>(".nb-scroll");
    if (scrollParent && scrollParent.scrollHeight > scrollParent.clientHeight + 2) {
      if (scrollParent.scrollTop > 0) {
        scrollParent.scrollTo({ top: 0, behavior });
      }
      const parentRect = scrollParent.getBoundingClientRect();
      if (parentRect.top < headerHeight + 12) {
        const targetTop = Math.max(
          0,
          window.scrollY + parentRect.top - (headerHeight + 16)
        );
        window.scrollTo({ top: targetTop, behavior });
      }
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (rect.top < headerHeight + 12) {
      const targetTop = Math.max(
        0,
        window.scrollY + rect.top - (headerHeight + 16)
      );
      window.scrollTo({ top: targetTop, behavior });
    } else {
      stage.scrollIntoView({ behavior, block: "nearest" });
    }
  }, []);

  if (!item || !effective || !normalized || !activeSizeObj) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center p-8 text-center">
        <div
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border-[1.5px] bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
          style={{ borderColor: "var(--border-color)" }}
        >
          <Crosshair className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">
          Select a cursor to inspect
        </h3>
        <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[var(--ink-secondary)]">
          Preview frames, edit hotspot coordinates, check CSS cursor output, or
          download a single XCursor binary.
        </p>
      </div>
    );
  }

  const frames = activeSizeObj.frames;
  const safeFrameIdx = frames.length > 0 ? frameIndex % frames.length : 0;
  const activeFrame = frames[safeFrameIdx];
  const prevFrame =
    frames.length > 1
      ? frames[(safeFrameIdx - 1 + frames.length) % frames.length]
      : null;
  const nextFrame =
    frames.length > 1 ? frames[(safeFrameIdx + 1) % frames.length] : null;
  const isAnimated = frames.length > 1;
  const timingSummary = summarizeFrameTiming(frames, safeFrameIdx);
  const activeSizeMeta = effective.sizeMetaByNominal[activeSizeObj.nominalSize];
  const activeRawFrameIdx = activeSizeMeta?.rawFrameIndices[safeFrameIdx] ?? 0;
  const rawSourceSize =
    item.animation?.sizes.find(
      (s) => s.nominalSize === activeSizeMeta?.rawNominalSize
    ) ?? item.animation?.sizes[0];
  const rawFrameCount = rawSourceSize?.frames.length ?? frames.length;
  const activeRawFrameDelayMs =
    rawSourceSize?.frames[activeRawFrameIdx]?.delayMs ?? activeFrame.delayMs;

  const mappedRole = effective.role;
  const humanRoleLabel = getRoleLabel(mappedRole);
  const roleDescription = getRoleDescription(mappedRole);
  const roleLabel = item.isExtra
    ? `extras/${sanitizeExtraName(item.fileName)}`
    : mappedRole;
  const symlinks =
    !item.isExtra && mappedRole ? getSymlinksForRole(mappedRole) : [];
  const activeOrigin =
    activeSizeObj.origin ??
    (rawSizeSet.has(activeSizeObj.nominalSize) ? "original" : "downscaled");
  const overrideTag =
    effective.scaling.effectiveOverride !== "follow" ? " (item)" : "";
  const activeFilterSummary = !linuxFriendly
    ? ""
    : allowUpscaling
    ? `↑${effectiveUpscaleAlgo} · ↓${effectiveDownscaleAlgo}${overrideTag}`
    : `${effectiveDownscaleAlgo}${overrideTag}`;
  const effectivePixelated =
    pixelated ||
    (activeOrigin === "upscaled" && effectiveUpscaleAlgo === "scale2x");

  const handleDownloadSingle = () => {
    if (!normalized) return;
    let bytes: Uint8Array;
    try {
      // Always export fresh bytes if the 200ms preview debounce hasn't settled yet
      bytes =
        xcursorMeta && xcursorMeta.source === normalized
          ? xcursorMeta.bytes
          : writeXcursor(normalized);
    } catch {
      return;
    }
    const downloadName = item.isExtra
      ? sanitizeExtraName(item.fileName)
      : mappedRole || sanitizeExtraName(item.fileName);
    const buffer = bytes.slice().buffer as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyHotspot = (hx: number, hy: number) => {
    if (activeSizeMeta) {
      const mapped = mapDisplayPointToRawHotspot(activeSizeMeta, hx, hy);
      onHotspotChange(item.id, mapped.sourceNominalSize, mapped.x, mapped.y);
      return;
    }
    const clampedX = Math.max(
      0,
      Math.min(Math.round(hx), Math.max(0, activeFrame.width - 1))
    );
    const clampedY = Math.max(
      0,
      Math.min(Math.round(hy), Math.max(0, activeFrame.height - 1))
    );
    const sourceX = mirrorLeftHanded
      ? Math.max(0, activeFrame.width - 1 - clampedX)
      : clampedX;
    onHotspotChange(item.id, activeSizeObj.nominalSize, sourceX, clampedY);
  };

  return (
    <div className="space-y-4 p-4">
      {/* Item Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-bold tracking-normal text-[var(--ink-primary)]">
            {item.fileName}
          </h3>
          <p
            className="mt-0.5 flex flex-col gap-0.5 text-[12.5px] font-medium text-[var(--ink-secondary)] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5"
            title={roleDescription}
          >
            <span className="font-semibold text-[var(--ink-primary)]">
              {humanRoleLabel}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="font-mono text-[12px]">
              {normalized.sourceFormat} →{" "}
              {item.isExtra
                ? `extras/${sanitizeExtraName(item.fileName)}`
                : `cursors/${mappedRole}`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSingle}
          disabled={!normalized}
          className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          title="Download standalone Linux XCursor binary"
        >
          <Download className="h-3.5 w-3.5" />
          XCursor
        </button>
      </div>

      {/* Preview Stage */}
      <div
        ref={previewStageRef}
        className={cn(
          "relative flex h-[196px] items-center justify-center rounded-lg border-[1.5px] transition-colors duration-100",
          backdrop === "mist" && "checkerboard-mist",
          backdrop === "solid-light" && "bg-[#ffffff]",
          backdrop === "checker-dark" && "checkerboard-dark",
          backdrop === "grid" && "stage-grid-bg"
        )}
        style={{ borderColor: "var(--border-color)" }}
      >
        <div ref={canvasWrapperRef} className="inline-flex">
          <CursorCanvas
            frames={frames}
            activeFrameIndex={safeFrameIdx}
            isPlaying={isPlaying}
            displaySize={136}
            showHotspot={showHotspot}
            pixelated={effectivePixelated}
            interactiveHotspot={editHotspot}
            onHotspotPick={applyHotspot}
            onionSkin={onionSkin}
            prevFrame={prevFrame}
            nextFrame={nextFrame}
            onFrameTick={handleCanvasFrameTick}
          />
        </div>

        {/* Coordinate Readout */}
        <div
          data-testid="inspector-coords"
          className="absolute left-2.5 top-2.5 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--ink-primary)] tabular-nums"
          style={{ borderColor: "var(--border-color)" }}
        >
          {activeFrame.width}×{activeFrame.height} · hot ({activeFrame.hotspotX},{" "}
          {activeFrame.hotspotY})
          {activeSizeMeta?.wasTrimmed ? " · Trimmed" : ""}
          {mirrorLeftHanded ? " · Mirrored" : ""}
        </div>

        {editHotspot && (
          <div
            className="absolute right-2.5 top-2.5 rounded-md border-[1.5px] bg-[#e11d48] px-2 py-1 text-[11px] font-bold text-white"
            style={{ borderColor: "var(--border-color)" }}
          >
            Click canvas
          </div>
        )}

        {/* Stage Controls */}
        <div
          className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-md border-[1.5px] bg-[var(--bg-surface)] p-1"
          style={{ borderColor: "var(--border-color)" }}
        >
          <button
            type="button"
            onClick={() => {
              setShowHotspot(true);
              setEditHotspot((v) => !v);
            }}
            aria-pressed={editHotspot}
            className={cn(
              "rounded px-2 py-1 text-[11px] font-bold transition-colors",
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
              "rounded p-1 transition-colors",
              showHotspot
                ? "bg-[#e11d48]/15 text-[var(--accent-danger)]"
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
              "rounded p-1 transition-colors",
              pixelated
                ? "bg-[var(--accent-soft)] text-[var(--accent-link)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            )}
            title="Toggle nearest-neighbor pixel grid"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
          <span
            className="mx-0.5 h-3.5 w-[1.5px]"
            style={{ backgroundColor: "var(--border-hairline)" }}
            aria-hidden="true"
          />
          {(
            [
              { id: "mist", bg: "checkerboard-sm", title: "Mist checkerboard" },
              { id: "solid-light", bg: "bg-[#ffffff]", title: "Light background" },
              { id: "checker-dark", bg: "checkerboard-dark", title: "Dark checkerboard" },
              { id: "grid", bg: "stage-grid-bg", title: "Blueprint grid" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setBackdrop(opt.id)}
              aria-label={opt.title}
              title={opt.title}
              className={cn(
                "h-4 w-4 rounded-sm border-[1.5px]",
                opt.bg,
                backdrop === opt.id
                  ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/40"
                  : "border-[var(--border-color)]/60"
              )}
            />
          ))}
        </div>
      </div>

      {/* Inline Hotspot Coordinates Bar */}
      {editHotspot && (
        <div
          className="space-y-2 rounded-lg border-[1.5px] bg-[var(--accent-warn)] px-3 py-2.5 text-xs text-[var(--ink-primary)]"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[var(--accent-warn-ink)]">
              Hotspot
            </span>
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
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
                className="w-14 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-1.5 py-0.5 text-center font-mono text-xs text-[var(--ink-primary)] tabular-nums outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-color)" }}
              />
            </label>
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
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
                className="w-14 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-1.5 py-0.5 text-center font-mono text-xs text-[var(--ink-primary)] tabular-nums outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-color)" }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const cx = Math.floor(activeFrame.width / 2);
                const cy = Math.floor(activeFrame.height / 2);
                applyHotspot(cx, cy);
                onNotify?.(`Hotspot centered at (${cx}, ${cy})`, "info");
              }}
              className="neo-btn-sm ml-auto bg-[var(--bg-btn-secondary)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Center
            </button>
          </div>
          <p className="text-[11px] leading-snug text-[var(--accent-warn-ink)]">
            Origin is top-left (0, 0). Clamped to frame bounds and scaled
            proportionally to all generated sizes.
          </p>
        </div>
      )}

      {/* Sizes Strip */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-bold text-[var(--ink-primary)]">
            Sizes{" "}
            <span className="font-mono font-normal text-[var(--ink-secondary)] tabular-nums">
              ({normalized.sizes.length})
            </span>
          </span>
          {linuxFriendly && (
            <span className="font-mono text-[11px] font-semibold text-[var(--accent-link)]">
              {activeFilterSummary}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 pb-1 pr-1">
          {normalized.sizes.map((cs) => {
            const origin =
              cs.origin ??
              (rawSizeSet.has(cs.nominalSize) ? "original" : "downscaled");
            const active = cs.nominalSize === activeSizeObj.nominalSize;
            const originLabel =
              origin === "original"
                ? "Original"
                : origin === "upscaled"
                ? "Upscaled"
                : "Downscaled";
            const compactOrigin =
              origin === "original"
                ? "Orig"
                : origin === "upscaled"
                ? "Up"
                : "Down";
            const fullDesc = `${cs.nominalSize} × ${cs.nominalSize} (${originLabel})`;
            const usedFilter =
              origin === "upscaled"
                ? effectiveUpscaleAlgo
                : effectiveDownscaleAlgo;
            return (
              <button
                key={cs.nominalSize}
                type="button"
                onClick={() => setSelectedSize(cs.nominalSize)}
                aria-label={fullDesc}
                title={
                  origin === "original"
                    ? `${cs.nominalSize} × ${cs.nominalSize} — original source size`
                    : `${cs.nominalSize} × ${cs.nominalSize} — ${originLabel.toLowerCase()} via ${usedFilter}`
                }
                className={cn(
                  "neo-btn-sm inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-semibold tabular-nums",
                  active
                    ? "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                    : "bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                <span className="font-mono">
                  {cs.nominalSize} × {cs.nominalSize}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "font-sans text-[10.5px] font-semibold",
                    active ? "text-white" : "text-[var(--ink-secondary)]"
                  )}
                >
                  · <span className="hidden sm:inline">{originLabel}</span>
                  <span className="sm:hidden">{compactOrigin}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animation Timeline */}
      {isAnimated && (
        <div
          className="border-t-[1.5px] pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? "Pause animation" : "Play animation"}
                className="neo-btn-sm inline-flex h-8 w-8 items-center justify-center bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                title={isPlaying ? "Pause animation (Space)" : "Play animation (Space)"}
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
                className="neo-btn-sm inline-flex h-8 w-8 items-center justify-center bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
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
                className="neo-btn-sm inline-flex h-8 w-8 items-center justify-center bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                title="Next frame"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div
              data-testid="inspector-timing"
              className="min-w-0 font-mono text-[11.5px] font-medium leading-snug text-[var(--ink-secondary)] tabular-nums sm:text-right"
            >
              {!isPlaying && (
                <span className="font-semibold text-[var(--ink-primary)]">
                  #{safeFrameIdx + 1}/{frames.length} ·{" "}
                </span>
              )}
              {timingSummary.summaryText}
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
                  "h-2 min-w-[14px] flex-1 rounded-sm border transition-colors",
                  !isPlaying && idx === safeFrameIdx
                    ? "border-[var(--border-color)] bg-[var(--accent)]"
                    : "border-[var(--border-color)]/35 bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)]"
                )}
                title={`Jump to frame ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Animation Edits & Per-Cursor Scaling Override */}
      <AnimationEditorControls
        linuxFriendly={linuxFriendly}
        scalingOverride={item.scalingOverride ?? "follow"}
        onScalingOverrideChange={(override) =>
          onScalingOverrideChange?.(item.id, override)
        }
        rawFrameCount={rawFrameCount}
        activeRawFrameIndex={activeRawFrameIdx}
        activeRawFrameDelayMs={activeRawFrameDelayMs}
        effectiveFrameCount={frames.length}
        animationEdits={item.animationEdits}
        pixelEffects={item.pixelEffects}
        onionSkin={onionSkin}
        wasTrimmed={Boolean(activeSizeMeta?.wasTrimmed)}
        trimSkippedAllTransparent={Boolean(
          activeSizeMeta?.trimSkippedAllTransparent
        )}
        trimmedDimensionsLabel={
          activeSizeMeta
            ? `${activeSizeMeta.trimWidth}×${activeSizeMeta.trimHeight}`
            : undefined
        }
        onToggleOnionSkin={() => {
          setOnionSkin((prev) => {
            const next = !prev;
            if (next) setIsPlaying(false);
            return next;
          });
        }}
        onAnimationEditChange={(nextEdits, coalesceKey) => {
          onAnimationEditChange?.(item.id, nextEdits, coalesceKey);
        }}
        onPixelEffectsChange={
          onPixelEffectsChange
            ? (nextEffects, coalesceKey) => {
                onPixelEffectsChange(item.id, nextEffects, coalesceKey);
              }
            : undefined
        }
      />

      {/* Live CSS Cursor Playground */}
      <CssCursorPlayground
        frames={frames}
        activeFrameIndex={safeFrameIdx}
        isPlaying={isPlaying}
        scaleAlgorithm={
          activeOrigin === "upscaled"
            ? effectiveUpscaleAlgo
            : effectiveDownscaleAlgo
        }
        roleName={roleLabel}
        onCopied={(msg) => onNotify?.(msg, "success")}
        onOpenDesktopSim={onOpenDesktopSim}
      />

      {/* XCursor Binary Spec (debounced 200ms with fixed-height row to prevent layout shift) */}
      <div
        className="grid grid-cols-2 gap-4 border-t-[1.5px] pt-4 text-xs"
        style={{ borderColor: "var(--border-hairline)" }}
        data-testid="inspector-xcursor-spec"
        data-pending={isMetaPending ? "true" : "false"}
      >
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)]">
            <span className="whitespace-nowrap">XCursor Binary</span>
            <span
              aria-live="polite"
              className={cn(
                "sr-only font-mono text-[10.5px] font-medium text-[var(--ink-secondary)] transition-opacity duration-100 sm:not-sr-only sm:inline-block sm:w-[66px]",
                isMetaPending ? "sm:opacity-100" : "sm:opacity-0"
              )}
            >
              {isMetaPending ? "Updating…" : ""}
            </span>
          </div>
          <div
            className={cn(
              "mt-0.5 min-h-[1.25rem] font-mono text-[12.5px] font-semibold text-[var(--ink-primary)] tabular-nums transition-opacity duration-100",
              isMetaPending && "opacity-65"
            )}
          >
            {xcursorMeta
              ? `${xcursorMeta.header.magic} v${xcursorMeta.header.version} · ${formatBytes(xcursorMeta.header.byteLength)}`
              : "—"}
          </div>
        </div>
        <div>
          <div className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
            Embedded Chunks
          </div>
          <div
            className={cn(
              "mt-0.5 min-h-[1.25rem] font-mono text-[12.5px] font-semibold text-[var(--ink-primary)] tabular-nums transition-opacity duration-100",
              isMetaPending && "opacity-65"
            )}
          >
            {xcursorMeta
              ? `${xcursorMeta.header.imageCount} image${
                  xcursorMeta.header.imageCount === 1 ? "" : "s"
                }${normalized.jifRate ? ` · ${normalized.jifRate} jif` : ""}`
              : "—"}
          </div>
        </div>
      </div>

      {/* Compatibility Aliases */}
      {symlinks.length > 0 && (
        <div
          className="border-t-[1.5px] pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink-primary)]">
            <Link2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            Aliases{" "}
            <span className="font-mono font-medium text-[var(--ink-secondary)] tabular-nums">
              ({symlinks.length})
            </span>
          </div>
          <p className="font-mono text-[12px] leading-relaxed text-[var(--ink-secondary)]">
            {symlinks.join(" · ")}
          </p>
        </div>
      )}

      <CursorPipPreview
        visible={pipVisible}
        fileName={item.fileName}
        frames={frames}
        frameIndex={isPlaying ? pipFrameIndex : safeFrameIdx}
        isPlaying={isPlaying}
        speedMultiplier={normalizeAnimationEdits(item.animationEdits).speedMultiplier}
        showHotspot={showHotspot}
        hotspot={{
          x: activeFrame.hotspotX,
          y: activeFrame.hotspotY,
        }}
        surface={backdrop}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onJumpToPreview={handleJumpToPreview}
        onDismiss={() => setPipDismissed(true)}
      />
    </div>
  );
}
