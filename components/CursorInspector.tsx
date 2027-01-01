"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Binary,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  Eye,
  Grid3X3,
  Link2,
  MousePointerClick,
  Pause,
  Play,
  SlidersHorizontal,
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
import { getSymlinksForRole, sanitizeExtraName } from "@/lib/nkx/detector";
import { getRoleDescription, getRoleLabel } from "@/lib/nkx/role-labels";
import { summarizeFrameTiming } from "@/lib/nkx/frame-timing";
import { inspectXcursorHeader, writeXcursor } from "@/lib/nkx/xcursor-writer";
import {
  DEFAULT_INSPECTOR_SECTIONS,
  readStoredInspectorSections,
  writeStoredInspectorSections,
  type InspectorSectionKey,
  type InspectorSectionsState,
} from "@/lib/inspector-sections";
import {
  STICKY_HEADER_OFFSET_PX,
  shouldShowCursorPip,
  type PipSurfaceMode,
} from "@/lib/pip-preview";
import AnimationEditorControls from "./AnimationEditorControls";
import CursorCanvas from "./CursorCanvas";
import CssCursorPlayground from "./CssCursorPlayground";
import FrameFilmstrip from "./FrameFilmstrip";
import InspectorSection from "./InspectorSection";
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
  previewSurface: PipSurfaceMode;
  onPreviewSurfaceChange: (surface: PipSurfaceMode) => void;
  compareRaw: boolean;
  onCompareRawChange: (next: boolean) => void;
  isPlaying: boolean;
  onIsPlayingChange: (next: boolean) => void;
  frameIndex: number;
  onFrameIndexChange: (next: number) => void;
  selectedSize: number | null;
  onSelectedSizeChange: (next: number | null) => void;
  showHotspot: boolean;
  onShowHotspotChange: (next: boolean) => void;
  isMainCanvasPlaying: boolean;
  isInspectActive?: boolean;
  panelVisibleHint?: string;
  previewStageRef?: React.RefObject<HTMLDivElement | null>;
  onCanvasScrolledOutChange?: (scrolledOut: boolean) => void;
  onCanvasVisibleResetDismiss?: () => void;
  onFrameTick?: (frameIndex: number) => void;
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
  onApplyPixelEffectsToAll?: (
    nextEffects: PixelEffectSettings | undefined
  ) => void;
  onNotify?: (message: string, tone?: "success" | "info") => void;
  onOpenDesktopSim?: () => void;
  viewMode?: "simple" | "advanced";
  advancedSection?: "all" | "animation" | "appearance" | "hotspot" | "preview" | "diagnostics";
  onOpenAdvanced?: (section?: "animation" | "appearance" | "organization" | "preview" | "diagnostics") => void;
}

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
  previewSurface,
  onPreviewSurfaceChange,
  compareRaw,
  onCompareRawChange,
  isPlaying,
  onIsPlayingChange,
  frameIndex,
  onFrameIndexChange,
  selectedSize,
  onSelectedSizeChange,
  showHotspot,
  onShowHotspotChange,
  isMainCanvasPlaying,
  isInspectActive = true,
  panelVisibleHint,
  previewStageRef: externalPreviewStageRef,
  onCanvasScrolledOutChange,
  onCanvasVisibleResetDismiss,
  onFrameTick,
  onHotspotChange,
  onAnimationEditChange,
  onScalingOverrideChange,
  onPixelEffectsChange,
  onApplyPixelEffectsToAll,
  onNotify,
  onOpenDesktopSim,
  viewMode = "simple",
  advancedSection = "all",
  onOpenAdvanced,
}: CursorInspectorProps) {
  const isSimple = viewMode === "simple";
  const showAdvancedAnim = !isSimple && (advancedSection === "all" || advancedSection === "animation");
  const showAdvancedAppearance = !isSimple && (advancedSection === "all" || advancedSection === "appearance");
  const showAdvancedHotspot = !isSimple && (advancedSection === "all" || advancedSection === "hotspot");
  const showAdvancedPreview = !isSimple && (advancedSection === "all" || advancedSection === "preview");
  const showAdvancedDiagnostics = !isSimple && (advancedSection === "all" || advancedSection === "diagnostics");
  const showStageAdvancedControls = showAdvancedAnim || showAdvancedHotspot || showAdvancedPreview || (!isSimple && advancedSection === "all");
  const [editHotspot, setEditHotspot] = useState(false);
  const [onionSkin, setOnionSkin] = useState(false);
  const [sectionsState, setSectionsState] = useState<InspectorSectionsState>(
    DEFAULT_INSPECTOR_SECTIONS
  );

  const internalPreviewStageRef = useRef<HTMLDivElement | null>(null);
  const previewStageRef = externalPreviewStageRef ?? internalPreviewStageRef;
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const rawHoldTimerRef = useRef<{ downAt: number; initialActive: boolean } | null>(
    null
  );
  const handledPointerReleaseAtRef = useRef(0);

  // Hydrate accordion state after mount to guarantee zero SSR hydration mismatch
  useEffect(() => {
    setSectionsState(readStoredInspectorSections());
  }, []);

  const handleToggleSection = useCallback((key: InspectorSectionKey) => {
    setSectionsState((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeStoredInspectorSections(next);
      return next;
    });
  }, []);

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

  const rawSizeSet = useMemo(
    () => new Set(item?.rawSizes ?? []),
    [item?.rawSizes]
  );

  // Reset onionSkin when switching to another cursor
  useEffect(() => {
    setOnionSkin(false);
    setEditHotspot(false);
  }, [item?.id]);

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

  useEffect(() => {
    const target = canvasWrapperRef.current;
    if (
      !isInspectActive ||
      !hasValidItem ||
      !target ||
      typeof IntersectionObserver === "undefined"
    ) {
      onCanvasScrolledOutChange?.(false);
      return;
    }

    const scrollParent = target.closest<HTMLElement>(".nb-scroll");
    const useInnerScrollRoot =
      Boolean(scrollParent) &&
      scrollParent!.scrollHeight > scrollParent!.clientHeight + 2;

    const headerHeight = (() => {
      if (useInnerScrollRoot && scrollParent) {
        return Math.round(scrollParent.getBoundingClientRect().top);
      }
      const h = document.querySelector("header")?.getBoundingClientRect().height;
      return h && h > 0 ? Math.round(h) : STICKY_HEADER_OFFSET_PX;
    })();

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const rect = entry.boundingClientRect;
        if (entry.isIntersecting) {
          onCanvasScrolledOutChange?.(false);
          onCanvasVisibleResetDismiss?.();
        } else {
          const topThreshold =
            useInnerScrollRoot && scrollParent
              ? Math.round(scrollParent.getBoundingClientRect().top)
              : headerHeight;
          onCanvasScrolledOutChange?.(
            shouldShowCursorPip({
              isInspectActive: true,
              isIntersecting: entry.isIntersecting,
              boundingTop: rect.top,
              boundingWidth: rect.width,
              boundingHeight: rect.height,
              headerHeight: topThreshold,
              dismissed: false,
            })
          );
        }
      },
      {
        root: useInnerScrollRoot ? scrollParent : null,
        rootMargin: useInnerScrollRoot
          ? "0px"
          : `-${headerHeight}px 0px 0px 0px`,
        threshold: 0,
      }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [
    isInspectActive,
    hasValidItem,
    item?.id,
    panelVisibleHint,
    onCanvasScrolledOutChange,
    onCanvasVisibleResetDismiss,
  ]);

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
  const rawFrames = rawSourceSize?.frames ?? frames;
  const safeRawFrameIdx =
    rawFrames.length > 0
      ? Math.max(0, Math.min(activeRawFrameIdx, rawFrames.length - 1))
      : 0;
  const rawFrameCount = rawSourceSize?.frames.length ?? frames.length;
  const activeRawFrameDelayMs =
    rawSourceSize?.frames[activeRawFrameIdx]?.delayMs ?? activeFrame.delayMs;

  const displayedFrames = compareRaw ? rawFrames : frames;
  const displayedFrameIdx = compareRaw ? safeRawFrameIdx : safeFrameIdx;
  const displayedActiveFrame =
    displayedFrames[displayedFrameIdx] ?? activeFrame;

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
    if (compareRaw) return;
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

  const handleComparePointerDown = () => {
    rawHoldTimerRef.current = {
      downAt: Date.now(),
      initialActive: compareRaw,
    };
    handledPointerReleaseAtRef.current = 0;
    if (!compareRaw) {
      onCompareRawChange(true);
    }
  };

  const handleComparePointerRelease = () => {
    const hold = rawHoldTimerRef.current;
    if (!hold) return;
    rawHoldTimerRef.current = null;
    handledPointerReleaseAtRef.current = Date.now();
    const elapsed = Date.now() - hold.downAt;
    if (elapsed >= 180) {
      onCompareRawChange(hold.initialActive);
    } else {
      onCompareRawChange(!hold.initialActive);
    }
  };

  const handleComparePointerCancelOrLeave = () => {
    const hold = rawHoldTimerRef.current;
    if (!hold) return;
    rawHoldTimerRef.current = null;
    onCompareRawChange(hold.initialActive);
  };

  const handleCompareClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (
      e.detail !== 0 &&
      Date.now() - handledPointerReleaseAtRef.current < 300
    ) {
      handledPointerReleaseAtRef.current = 0;
      return;
    }
    handledPointerReleaseAtRef.current = 0;
    onCompareRawChange(!compareRaw);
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
        data-testid="inspector-preview-stage"
        data-surface={previewSurface}
        className={cn(
          "relative flex h-[196px] items-center justify-center rounded-lg border-[1.5px] transition-colors duration-100",
          previewSurface === "mist" && "checkerboard-mist",
          previewSurface === "solid-light" && "bg-[#ffffff]",
          previewSurface === "checker-dark" && "checkerboard-dark",
          previewSurface === "grid" && "stage-grid-bg"
        )}
        style={{ borderColor: "var(--border-color)" }}
      >
        <div ref={canvasWrapperRef} className="inline-flex">
          <CursorCanvas
            frames={displayedFrames}
            activeFrameIndex={displayedFrameIdx}
            isPlaying={isMainCanvasPlaying}
            displaySize={136}
            showHotspot={showHotspot}
            pixelated={compareRaw ? false : effectivePixelated}
            interactiveHotspot={editHotspot && !compareRaw}
            onHotspotPick={applyHotspot}
            onionSkin={compareRaw ? false : onionSkin}
            prevFrame={compareRaw ? null : prevFrame}
            nextFrame={compareRaw ? null : nextFrame}
            onFrameTick={onFrameTick}
          />
        </div>

        {/* Coordinate Readout + RAW Indicator */}
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <div
            data-testid="inspector-coords"
            className="rounded-md border-[1.5px] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--ink-primary)] tabular-nums"
            style={{ borderColor: "var(--border-color)" }}
          >
            {displayedActiveFrame.width}×{displayedActiveFrame.height} · hot (
            {displayedActiveFrame.hotspotX}, {displayedActiveFrame.hotspotY})
            {!compareRaw && activeSizeMeta?.wasTrimmed ? " · Trimmed" : ""}
            {!compareRaw && mirrorLeftHanded ? " · Mirrored" : ""}
          </div>
          {compareRaw && (
            <span
              data-testid="inspector-raw-badge"
              className="rounded-md border-[1.5px] border-[var(--border-color)] bg-[var(--accent-note)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#111318]"
            >
              RAW
            </span>
          )}
        </div>

        {editHotspot && !compareRaw && (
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
          {showStageAdvancedControls && (
            <>
              <button
                type="button"
                data-testid="compare-raw-btn"
                aria-pressed={compareRaw}
                onPointerDown={handleComparePointerDown}
                onPointerUp={handleComparePointerRelease}
                onPointerLeave={handleComparePointerCancelOrLeave}
                onPointerCancel={handleComparePointerCancelOrLeave}
                onClick={handleCompareClick}
                title="Click or press-and-hold to compare raw unedited source"
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold transition-colors",
                  compareRaw
                    ? "bg-[var(--accent-note)] text-[#111318]"
                    : "text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                <span>Raw</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onShowHotspotChange(true);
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
                onClick={() => onShowHotspotChange(!showHotspot)}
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
            </>
          )}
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
              onClick={() => onPreviewSurfaceChange(opt.id)}
              aria-label={opt.title}
              title={opt.title}
              className={cn(
                "h-4 w-4 rounded-sm border-[1.5px]",
                opt.bg,
                previewSurface === opt.id
                  ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/40"
                  : "border-[var(--border-color)]/60"
              )}
            />
          ))}
        </div>
      </div>

      {/* Inline Hotspot Coordinates Bar */}
      {editHotspot && !compareRaw && (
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
                onClick={() => onSelectedSizeChange(cs.nominalSize)}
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
                onClick={() => onIsPlayingChange(!isPlaying)}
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
                  onIsPlayingChange(false);
                  onFrameIndexChange(
                    (safeFrameIdx - 1 + frames.length) % frames.length
                  );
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
                  onIsPlayingChange(false);
                  onFrameIndexChange((safeFrameIdx + 1) % frames.length);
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

          {!isSimple && (
            <FrameFilmstrip
              frames={frames}
              activeFrameIndex={safeFrameIdx}
              isPlaying={isPlaying}
              pixelated={compareRaw ? false : effectivePixelated}
              onSelectFrame={(idx) => {
                onIsPlayingChange(false);
                onFrameIndexChange(idx);
              }}
            />
          )}
        </div>
      )}

      {/* Simple Workspace quiet entry point into Advanced Tools */}
      {isSimple && onOpenAdvanced && (
        <div
          className="border-t-[1.5px] pt-3.5"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <button
            type="button"
            data-testid="inspector-open-advanced-btn"
            onClick={() => onOpenAdvanced(isAnimated ? "animation" : "appearance")}
            className="neo-btn-sm inline-flex h-9 w-full items-center justify-center gap-1.5 bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-note)] hover:text-[#111318]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Customize in Advanced Tools
          </button>
        </div>
      )}

      {/* Scaling Filter, Effects, and Animation Edits (Advanced Tools only) */}
      {(showAdvancedAnim || showAdvancedAppearance) && (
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
          previewSurface={previewSurface}
          onPreviewSurfaceChange={onPreviewSurfaceChange}
          sectionsState={sectionsState}
          onToggleSection={handleToggleSection}
          onToggleOnionSkin={() => {
            setOnionSkin((prev) => {
              const next = !prev;
              if (next) onIsPlayingChange(false);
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
          onApplyPixelEffectsToAll={onApplyPixelEffectsToAll}
          visibleSections={
            advancedSection === "animation"
              ? ["animation"]
              : advancedSection === "appearance"
              ? ["scaling", "effects"]
              : undefined
          }
        />
      )}

      {/* Live CSS Cursor Playground (Advanced Preview) */}
      {showAdvancedPreview && (
        <InspectorSection
          id="inspector-css-playground"
          testId="inspector-section-css"
          title="Live CSS Playground"
          icon={
            <MousePointerClick
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]"
              aria-hidden="true"
            />
          }
          open={sectionsState.cssPlayground}
          onToggle={() => handleToggleSection("cssPlayground")}
        >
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
        </InspectorSection>
      )}

      {/* XCursor Binary Spec & Aliases (Advanced Diagnostics) */}
      {showAdvancedDiagnostics && (
        <>
          <InspectorSection
            id="inspector-binary-spec"
            testId="inspector-section-binary"
            title="XCursor Binary"
            icon={
              <Binary
                className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]"
                aria-hidden="true"
              />
            }
            summary={
              !sectionsState.binarySpec && xcursorMeta
                ? formatBytes(xcursorMeta.header.byteLength)
                : undefined
            }
            open={sectionsState.binarySpec}
            onToggle={() => handleToggleSection("binarySpec")}
          >
            <div
              className="grid grid-cols-2 gap-4 text-xs"
              data-testid="inspector-xcursor-spec"
              data-pending={isMetaPending ? "true" : "false"}
            >
              <div>
                <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)]">
                  <span className="whitespace-nowrap">Header</span>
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
          </InspectorSection>

          {symlinks.length > 0 && (
            <InspectorSection
              id="inspector-aliases"
              testId="inspector-section-aliases"
              title="Aliases"
              icon={
                <Link2
                  className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]"
                  aria-hidden="true"
                />
              }
              summary={`(${symlinks.length})`}
              open={sectionsState.aliases}
              onToggle={() => handleToggleSection("aliases")}
            >
              <p className="font-mono text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                {symlinks.join(" · ")}
              </p>
            </InspectorSection>
          )}
        </>
      )}
    </div>
  );
}
