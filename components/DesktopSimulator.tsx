"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Ban,
  Crosshair,
  FlipHorizontal,
  HelpCircle,
  Loader2,
  Moon,
  Move,
  Pencil,
  Sun,
} from "lucide-react";
import {
  encodeFrameCssPreview,
  usePrefersReducedMotion,
  type CachedCursorPreview,
} from "@/hooks/useAnimatedCssCursor";
import {
  SIMULATOR_PREVIEW_SIZES,
  pickSimulatorCursorSize,
  resolveSimulatorRoleBindings,
  type SimulatorPreviewSize,
  type SimulatorRoleBinding,
} from "@/lib/nkx/desktop-sim";
import { resolveEffectiveCursorAnimation } from "@/lib/nkx/effective-pipeline";
import { getRoleLabel } from "@/lib/nkx/role-labels";
import {
  DEFAULT_TARGET_SIZES,
  MIN_FRAME_DELAY_MS,
  type CursorFrame,
  type LoadedCursorItem,
  type ScaleAlgorithm,
  type TargetCursorSize,
  type ThemeBuildOptions,
} from "@/lib/nkx/types";
import { cn } from "@/lib/utils";

interface DesktopSimulatorProps {
  items: LoadedCursorItem[];
  primaryByRole?: Record<string, string>;
  options: ThemeBuildOptions;
  onToggleMirror?: () => void;
  onClose: () => void;
  onNotify?: (message: string, tone?: "success" | "info") => void;
}

interface CachedRoleEntry {
  cacheKey: string;
  frames: CursorFrame[];
  scaleAlgorithm: ScaleAlgorithm;
  previewMap: Map<number, CachedCursorPreview | null>;
}

const ZONE_LABELS: Record<string, string> = {
  left_ptr: "Desktop Canvas",
  hand2: "Link & Action Button",
  xterm: "Text & Input Field",
  fleur: "Window Titlebar (Drag)",
  sb_h_double_arrow: "Horizontal Resize Edge",
  sb_v_double_arrow: "Vertical Resize Edge",
  fd_double_arrow: "NW/SE Diagonal Resize",
  bd_double_arrow: "NE/SW Diagonal Resize",
  crossed_circle: "Disabled / Forbidden Zone",
  watch: "Busy Spinner",
  left_ptr_watch: "Background Task",
  crosshair: "Precision Target",
  question_arrow: "Help Button",
  pencil: "Sketch & Edit Pad",
  up_arrow: "Alternate Select",
};

const WINDOW_WIDTH = 310;
const WINDOW_HEIGHT = 248;

export default function DesktopSimulator({
  items,
  primaryByRole,
  options,
  onToggleMirror,
  onClose,
  onNotify,
}: DesktopSimulatorProps) {
  const [wallpaper, setWallpaper] = useState<"light" | "dark">("light");
  const [hoveredRole, setHoveredRole] = useState<string>("left_ptr");
  const [animFrameIdx, setAnimFrameIdx] = useState(0);
  const [hitPoint, setHitPoint] = useState<{ dx: number; dy: number } | null>(null);
  const [inputText, setInputText] = useState("Try selecting or typing here");
  const [sketchActive, setSketchActive] = useState(false);
  const [previewSizeOverride, setPreviewSizeOverride] =
    useState<SimulatorPreviewSize | null>(null);

  // Draggable mini window state (clamped within simulator container)
  const [winPos, setWinPos] = useState({ x: 24, y: 18 });
  const windowPaneRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const prefersReducedMotion = usePrefersReducedMotion();
  const roleCacheRef = useRef<Map<string, CachedRoleEntry>>(new Map());

  const defaultTargetSize = useMemo(
    () => pickSimulatorCursorSize(options.targetSizes, options.linuxFriendly),
    [options.targetSizes, options.linuxFriendly]
  );
  const targetCursorSize = previewSizeOverride ?? defaultTargetSize;
  const configuredTargetSizes = useMemo(
    () =>
      options.linuxFriendly
        ? options.targetSizes ?? DEFAULT_TARGET_SIZES
        : ([] as TargetCursorSize[]),
    [options.linuxFriendly, options.targetSizes]
  );
  const isPreviewOnlySize = !configuredTargetSizes.includes(
    targetCursorSize as TargetCursorSize
  );

  const bindings = useMemo(
    () =>
      resolveSimulatorRoleBindings(
        items,
        primaryByRole,
        options,
        targetCursorSize
      ),
    [items, primaryByRole, options, targetCursorSize]
  );

  // Lazily resolve effective frames and encode frame-0 PNG per role ONLY when cacheKey changes
  const basePreviewByRole = useMemo(() => {
    const out: Record<
      string,
      { preview: CachedCursorPreview | null; frames: CursorFrame[]; scaleAlgorithm: ScaleAlgorithm }
    > = {};

    for (const [logicalRole, binding] of Object.entries(bindings)) {
      const existing = roleCacheRef.current.get(logicalRole);
      if (existing && existing.cacheKey === binding.cacheKey) {
        const f0 = existing.previewMap.get(0) ?? null;
        out[logicalRole] = {
          preview: f0,
          frames: existing.frames,
          scaleAlgorithm: existing.scaleAlgorithm,
        };
        continue;
      }

      if (!binding.item || !binding.item.animation) {
        const entry: CachedRoleEntry = {
          cacheKey: binding.cacheKey,
          frames: [],
          scaleAlgorithm: options.scaleAlgorithm ?? "bilinear",
          previewMap: new Map([[0, null]]),
        };
        roleCacheRef.current.set(logicalRole, entry);
        out[logicalRole] = { preview: null, frames: [], scaleAlgorithm: entry.scaleAlgorithm };
        continue;
      }

      const effective = resolveEffectiveCursorAnimation(binding.item, options);
      const sizes = effective?.animation.sizes ?? [];
      let chosenSize = sizes.find((s) => s.nominalSize === targetCursorSize);
      if (!chosenSize && binding.item) {
        const previewEffective = resolveEffectiveCursorAnimation(binding.item, {
          ...options,
          linuxFriendly: true,
          targetSizes: [targetCursorSize as TargetCursorSize],
          allowUpscaling: true,
        });
        chosenSize = previewEffective?.animation.sizes.find(
          (s) => s.nominalSize === targetCursorSize
        );
      }
      chosenSize =
        chosenSize ??
        sizes.find((s) => s.nominalSize === 32) ??
        sizes[sizes.length - 1];
      const frames = chosenSize?.frames ?? [];
      const algo: ScaleAlgorithm =
        chosenSize?.origin === "upscaled"
          ? effective?.scaling.upscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear"
          : effective?.scaling.downscaleAlgorithm ?? options.scaleAlgorithm ?? "bilinear";

      const previewMap = new Map<number, CachedCursorPreview | null>();
      const f0 =
        frames.length > 0
          ? encodeFrameCssPreview(frames[0], algo, 64, binding.cssFallback)
          : null;
      previewMap.set(0, f0);

      roleCacheRef.current.set(logicalRole, {
        cacheKey: binding.cacheKey,
        frames,
        scaleAlgorithm: algo,
        previewMap,
      });
      out[logicalRole] = { preview: f0, frames, scaleAlgorithm: algo };
    }

    return out;
  }, [bindings, options, targetCursorSize]);

  const getRoleFramePreview = useCallback(
    (logicalRole: string, frameIndex: number): CachedCursorPreview | null => {
      const cached = roleCacheRef.current.get(logicalRole);
      const binding = bindings[logicalRole];
      if (!cached || !binding || cached.frames.length === 0) return null;
      const safeIdx =
        ((Math.trunc(frameIndex) % cached.frames.length) + cached.frames.length) %
        cached.frames.length;
      if (cached.previewMap.has(safeIdx)) {
        return cached.previewMap.get(safeIdx) ?? null;
      }
      const encoded = encodeFrameCssPreview(
        cached.frames[safeIdx],
        cached.scaleAlgorithm,
        64,
        binding.cssFallback
      );
      cached.previewMap.set(safeIdx, encoded);
      return encoded;
    },
    [bindings]
  );

  const hoveredFrames = useMemo(
    () => basePreviewByRole[hoveredRole]?.frames ?? [],
    [basePreviewByRole, hoveredRole]
  );
  const shouldAnimateHovered =
    hoveredFrames.length > 1 && !prefersReducedMotion;

  useEffect(() => {
    if (!shouldAnimateHovered) {
      setAnimFrameIdx(0);
      return;
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let current = 0;

    const tick = () => {
      if (cancelled) return;
      const delay = Math.max(
        MIN_FRAME_DELAY_MS,
        hoveredFrames[current]?.delayMs || 100
      );
      timerId = setTimeout(() => {
        if (cancelled) return;
        current = (current + 1) % hoveredFrames.length;
        getRoleFramePreview(hoveredRole, current);
        setAnimFrameIdx(current);
        tick();
      }, delay);
    };

    setAnimFrameIdx(0);
    getRoleFramePreview(hoveredRole, 0);
    tick();

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [shouldAnimateHovered, hoveredRole, hoveredFrames, getRoleFramePreview]);

  // Clear animation timer & hover state safely when switching wallpaper
  const handleWallpaperChange = (next: "light" | "dark") => {
    setWallpaper(next);
    setAnimFrameIdx(0);
  };

  const getCursorCss = (logicalRole: string): string => {
    const binding = bindings[logicalRole];
    if (!binding) return "default";
    if (logicalRole === hoveredRole && shouldAnimateHovered) {
      const animated = getRoleFramePreview(logicalRole, animFrameIdx);
      if (animated) return animated.cssValue;
    }
    return basePreviewByRole[logicalRole]?.preview?.cssValue ?? binding.cssFallback;
  };

  const getZoneProps = (
    logicalRole: string,
    extraStyle?: React.CSSProperties
  ) => {
    const cssValue = getCursorCss(logicalRole);
    const isAnim = logicalRole === hoveredRole && shouldAnimateHovered;
    return {
      "data-sim-role": logicalRole,
      "data-sim-cursor": cssValue,
      "data-sim-anim-frame": logicalRole === hoveredRole ? String(animFrameIdx) : "0",
      "data-sim-animating": isAnim ? "true" : "false",
      style: { ...extraStyle, cursor: cssValue } as React.CSSProperties,
      onFocus: () => setHoveredRole(logicalRole),
    };
  };

  const handleStagePointerOver = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest("[data-sim-role]");
    const role = target?.getAttribute("data-sim-role");
    if (role && role !== hoveredRole) {
      setHoveredRole(role);
    }
  };

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: winPos.x,
      startY: winPos.y,
    };
    setHoveredRole("fleur");
  };

  const handleTitlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const paneRect = windowPaneRef.current?.getBoundingClientRect();
    const actualWinW = paneRect
      ? Math.min(WINDOW_WIDTH, Math.max(200, paneRect.width - 16))
      : WINDOW_WIDTH;
    const maxW = paneRect ? Math.max(8, paneRect.width - actualWinW - 8) : 260;
    const maxH = paneRect ? Math.max(8, paneRect.height - WINDOW_HEIGHT - 8) : 48;
    const nextX = Math.max(
      8,
      Math.min(maxW, Math.round(drag.startX + (e.clientX - drag.startClientX)))
    );
    const nextY = Math.max(
      8,
      Math.min(maxH, Math.round(drag.startY + (e.clientY - drag.startClientY)))
    );
    setWinPos({ x: nextX, y: nextY });
  };

  const handleTitlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const activeBinding: SimulatorRoleBinding | undefined = bindings[hoveredRole];
  const activePreview = basePreviewByRole[hoveredRole]?.preview ?? null;
  const isDark = wallpaper === "dark";
  const swappedFrom =
    activeBinding && activeBinding.sourceRole !== activeBinding.logicalRole
      ? activeBinding.sourceRole
      : null;

  return (
    <section
      data-testid="desktop-simulator"
      aria-label="Interactive desktop cursor simulator"
      className="neo-panel overflow-hidden"
    >
      {/* Simulator Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 bg-[var(--bg-subtle)] px-4 py-2.5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="close-desktop-sim-btn"
            onClick={onClose}
            className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Playground
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-[var(--ink-primary)]">
              Desktop Simulator
            </h2>
            <p className="hidden truncate text-[11px] text-[var(--ink-secondary)] sm:block">
              Hover any desktop surface to preview all 15 XCursor roles live
            </p>
          </div>
        </div>

        {/* Size + Mirror + Independent Light / Dark Wallpaper Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Simulator cursor preview size"
            className="inline-flex items-center gap-0.5 rounded-[7px] border-[1.5px] bg-[var(--bg-surface)] p-0.5"
            style={{ borderColor: "var(--border-color)" }}
          >
            {SIMULATOR_PREVIEW_SIZES.map((sz) => {
              const active = targetCursorSize === sz;
              const configured = configuredTargetSizes.includes(
                sz as TargetCursorSize
              );
              return (
                <button
                  key={sz}
                  type="button"
                  data-testid={`sim-size-${sz}`}
                  aria-pressed={active}
                  title={
                    configured
                      ? `Preview at ${sz}px`
                      : `Preview at ${sz}px (not in Export target sizes)`
                  }
                  onClick={() => {
                    setPreviewSizeOverride(sz);
                    setAnimFrameIdx(0);
                  }}
                  className={cn(
                    "inline-flex h-7 items-center rounded-[5px] px-2 font-mono text-[11px] font-semibold tabular-nums transition-colors",
                    active
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  )}
                >
                  {sz}
                  {!configured ? "*" : ""}
                </button>
              );
            })}
          </div>

          {onToggleMirror && (
            <button
              type="button"
              data-testid="sim-mirror-toggle"
              aria-pressed={Boolean(options.mirrorLeftHanded)}
              onClick={onToggleMirror}
              title="Toggle Left-Handed horizontal cursor mirror & diagonal swap"
              className={cn(
                "neo-btn-sm inline-flex h-8 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-semibold",
                options.mirrorLeftHanded
                  ? "bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                  : "bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
              )}
            >
              <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Mirror
            </button>
          )}

          <div
            role="group"
            aria-label="Simulator wallpaper theme"
            className="inline-flex items-center gap-1 rounded-[7px] border-[1.5px] bg-[var(--bg-surface)] p-0.5"
            style={{ borderColor: "var(--border-color)" }}
          >
            <button
              type="button"
              data-testid="sim-wallpaper-light"
              aria-pressed={!isDark}
              onClick={() => handleWallpaperChange("light")}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-[5px] px-2 text-xs font-semibold transition-colors",
                !isDark
                  ? "bg-[var(--accent-note)] text-[#111318]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              )}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              data-testid="sim-wallpaper-dark"
              aria-pressed={isDark}
              onClick={() => handleWallpaperChange("dark")}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-[5px] px-2 text-xs font-semibold transition-colors",
                isDark
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              )}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>
      </div>

      {/* Compact HUD Readout Bar */}
      <div
        data-testid="desktop-sim-hud"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b-[1.5px] px-4 py-2 font-mono text-[11.5px]"
        style={{
          borderColor: "var(--border-color)",
          backgroundColor: isDark ? "#1e2532" : "#f8fafc",
          color: isDark ? "#f3f5f8" : "#111318",
        }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-sans font-bold">
            {ZONE_LABELS[hoveredRole] ?? getRoleLabel(hoveredRole)}
          </span>
          <span style={{ color: isDark ? "#cbd5e1" : "#334155" }}>
            {hoveredRole}
          </span>
          {swappedFrom && (
            <span
              className="rounded border px-1.5 py-[1px] text-[10px] font-bold"
              style={{
                borderColor: isDark ? "#fbbf24" : "#b45309",
                backgroundColor: isDark ? "#451a03" : "#fef3c7",
                color: isDark ? "#fde68a" : "#78350f",
              }}
            >
              mirrored ← {swappedFrom}
            </span>
          )}
        </div>
        <div
          className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums"
          style={{ color: isDark ? "#cbd5e1" : "#334155" }}
        >
          <span>
            {activePreview
              ? `${activePreview.size}px${isPreviewOnlySize ? " (preview)" : ""} · hot (${activePreview.hotX}, ${activePreview.hotY})`
              : "browser default"}
          </span>
          {hoveredFrames.length > 1 && (
            <span>
              {shouldAnimateHovered
                ? `f${animFrameIdx + 1}/${hoveredFrames.length}`
                : `${hoveredFrames.length}f static`}
            </span>
          )}
          <span
            className="rounded border px-1.5 py-[0.5px] text-[10.5px] font-bold"
            style={{
              borderColor: isDark ? "#475569" : "#94a3b8",
              backgroundColor: isDark ? "#273040" : "#e2e8f0",
              color: isDark ? "#f3f5f8" : "#111318",
            }}
          >
            {activeBinding
              ? activeBinding.sourceLabel === "Missing"
                ? "Missing → browser default"
                : activeBinding.sourceLabel
              : "Missing → browser default"}
          </span>
        </div>
      </div>

      {/* Interactive Desktop Canvas */}
      <div
        data-sim-wallpaper={wallpaper}
        {...getZoneProps("left_ptr", {
          backgroundColor: isDark ? "#161b24" : "#eef2f7",
          backgroundImage: isDark
            ? "radial-gradient(#2b3444 1.25px, transparent 1.25px)"
            : "radial-gradient(#cbd5e1 1.25px, transparent 1.25px)",
          backgroundSize: "18px 18px",
        })}
        onPointerOver={handleStagePointerOver}
        onPointerLeave={() => setHoveredRole("left_ptr")}
        className="relative grid min-h-[420px] grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-12"
      >
        {/* Left Column: Action Widgets & Status Controls */}
        <div className="z-10 flex flex-col gap-3 lg:col-span-5">
          <div
            className="rounded-[10px] border-2 p-3"
            style={{
              borderColor: isDark ? "#475569" : "#111318",
              backgroundColor: isDark ? "#1f2633" : "#ffffff",
              color: isDark ? "#f3f5f8" : "#111318",
              boxShadow: isDark ? "3px 3px 0 #090c12" : "3px 3px 0 #111318",
            }}
          >
            <div
              className="mb-2 text-[11px] font-bold uppercase tracking-wide"
              style={{ color: isDark ? "#cbd5e1" : "#334155" }}
            >
              Interactive Controls
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                {...getZoneProps("hand2")}
                onClick={() => onNotify?.("Primary action clicked (hand2)", "info")}
                className="inline-flex h-8 items-center rounded-[7px] border-[1.5px] border-[#111318] bg-[#2b59ff] px-3 text-xs font-bold text-white"
              >
                Primary Link
              </button>
              <button
                type="button"
                {...getZoneProps("up_arrow", {
                  borderColor: isDark ? "#475569" : "#111318",
                  backgroundColor: isDark ? "#273040" : "#f1f5f9",
                  color: isDark ? "#f3f5f8" : "#111318",
                })}
                className="inline-flex h-8 items-center gap-1 rounded-[7px] border-[1.5px] px-2.5 text-xs font-semibold"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                Alt Select
              </button>
              <button
                type="button"
                {...getZoneProps("question_arrow", {
                  borderColor: isDark ? "#475569" : "#111318",
                  backgroundColor: isDark ? "#273040" : "#f1f5f9",
                  color: isDark ? "#f3f5f8" : "#111318",
                })}
                aria-label="Help cursor preview"
                className="inline-flex h-8 items-center gap-1 rounded-[7px] border-[1.5px] px-2.5 text-xs font-semibold"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Help
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-disabled="true"
                {...getZoneProps("crossed_circle", {
                  borderColor: isDark ? "#fda4af" : "#9f1239",
                  backgroundColor: isDark ? "#3f1d24" : "#ffe4e6",
                  color: isDark ? "#fda4af" : "#9f1239",
                })}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border-[1.5px] border-dashed px-2.5 text-xs font-semibold"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Forbidden Drop
              </button>
              <div
                {...getZoneProps("watch", {
                  borderColor: isDark ? "#475569" : "#111318",
                  backgroundColor: isDark ? "#273040" : "#e2e8f0",
                  color: isDark ? "#f3f5f8" : "#111318",
                })}
                tabIndex={0}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border-[1.5px] px-2.5 text-xs font-semibold"
              >
                <Loader2 className="h-3.5 w-3.5" aria-hidden="true" />
                Busy (watch)
              </div>
              <div
                {...getZoneProps("left_ptr_watch", {
                  borderColor: isDark ? "#475569" : "#111318",
                  backgroundColor: isDark ? "#273040" : "#e2e8f0",
                  color: isDark ? "#f3f5f8" : "#111318",
                })}
                tabIndex={0}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border-[1.5px] px-2.5 text-xs font-semibold"
              >
                Working
              </div>
            </div>
          </div>

          {/* Precision Crosshair + Sketch Pad */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              {...getZoneProps("crosshair", {
                borderColor: isDark ? "#475569" : "#111318",
                backgroundColor: isDark ? "#1f2633" : "#ffffff",
                color: isDark ? "#f3f5f8" : "#111318",
                boxShadow: isDark ? "3px 3px 0 #090c12" : "3px 3px 0 #111318",
              })}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const dx = Math.round(e.clientX - (rect.left + rect.width / 2));
                const dy = Math.round(e.clientY - (rect.top + rect.height / 2));
                setHitPoint({ dx, dy });
              }}
              className="relative flex h-28 flex-col items-center justify-center gap-1 rounded-[10px] border-2 p-2 text-center"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#e11d48] bg-[#e11d48]/25"
              />
              <Crosshair
                className="pointer-events-none h-4 w-4 opacity-0"
                aria-hidden="true"
              />
              <span className="mt-auto text-[11px] font-bold">Precision Target</span>
              <span
                className="font-mono text-[10px] tabular-nums"
                style={{ color: isDark ? "#cbd5e1" : "#334155" }}
              >
                {hitPoint ? `Δ(${hitPoint.dx}, ${hitPoint.dy})` : "Click center dot"}
              </span>
            </button>

            <button
              type="button"
              {...getZoneProps("pencil", {
                borderColor: isDark ? "#475569" : "#111318",
                backgroundColor: sketchActive
                  ? isDark
                    ? "#273040"
                    : "#fef9c3"
                  : isDark
                  ? "#1f2633"
                  : "#ffffff",
                color: isDark ? "#f3f5f8" : "#111318",
                boxShadow: isDark ? "3px 3px 0 #090c12" : "3px 3px 0 #111318",
              })}
              onClick={() => setSketchActive((v) => !v)}
              className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-[10px] border-2 border-dashed p-2 text-center"
            >
              <Pencil className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-bold">Sketch Pad</span>
              <span
                className="text-[10px]"
                style={{ color: isDark ? "#cbd5e1" : "#334155" }}
              >
                pencil cursor
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Draggable Mini Window with 8 Resize Handles */}
        <div ref={windowPaneRef} className="relative min-h-[290px] lg:col-span-7">
          <div
            data-testid="sim-mini-window"
            className="absolute rounded-[10px] border-2"
            style={{
              left: winPos.x,
              top: winPos.y,
              width: `min(calc(100% - 16px), ${WINDOW_WIDTH}px)`,
              minHeight: WINDOW_HEIGHT,
              borderColor: isDark ? "#475569" : "#111318",
              backgroundColor: isDark ? "#1f2633" : "#ffffff",
              color: isDark ? "#f3f5f8" : "#111318",
              boxShadow: isDark ? "4px 4px 0 #090c12" : "4px 4px 0 #111318",
            }}
          >
            {/* Corner Resize Handles (fd_double_arrow & bd_double_arrow) */}
            <div
              {...getZoneProps("fd_double_arrow")}
              aria-label="Top-left diagonal resize handle"
              className="absolute -left-1.5 -top-1.5 z-20 h-4 w-4 rounded-tl"
            />
            <div
              {...getZoneProps("bd_double_arrow")}
              aria-label="Top-right diagonal resize handle"
              className="absolute -right-1.5 -top-1.5 z-20 h-4 w-4 rounded-tr"
            />
            <div
              {...getZoneProps("bd_double_arrow")}
              aria-label="Bottom-left diagonal resize handle"
              className="absolute -bottom-1.5 -left-1.5 z-20 h-4 w-4 rounded-bl"
            />
            <div
              {...getZoneProps("fd_double_arrow")}
              aria-label="Bottom-right diagonal resize handle"
              className="absolute -bottom-1.5 -right-1.5 z-20 h-4 w-4 rounded-br"
            />

            {/* Edge Resize Handles (sb_h_double_arrow & sb_v_double_arrow) */}
            <div
              {...getZoneProps("sb_v_double_arrow")}
              aria-label="Top edge resize handle"
              className="absolute -top-1.5 left-3 right-3 z-10 h-2.5"
            />
            <div
              {...getZoneProps("sb_v_double_arrow")}
              aria-label="Bottom edge resize handle"
              className="absolute -bottom-1.5 left-3 right-3 z-10 h-2.5"
            />
            <div
              {...getZoneProps("sb_h_double_arrow")}
              aria-label="Left edge resize handle"
              className="absolute -left-1.5 bottom-3 top-3 z-10 w-2.5"
            />
            <div
              {...getZoneProps("sb_h_double_arrow")}
              aria-label="Right edge resize handle"
              className="absolute -right-1.5 bottom-3 top-3 z-10 w-2.5"
            />

            {/* Draggable Window Titlebar (fleur) */}
            <div
              data-testid="sim-window-titlebar"
              {...getZoneProps("fleur", {
                borderColor: isDark ? "#475569" : "#111318",
                backgroundColor: isDark ? "#273040" : "#e2e8f0",
                color: isDark ? "#f3f5f8" : "#111318",
                touchAction: "none",
              })}
              onPointerDown={handleTitlePointerDown}
              onPointerMove={handleTitlePointerMove}
              onPointerUp={handleTitlePointerUp}
              onPointerCancel={handleTitlePointerUp}
              className="flex select-none items-center justify-between gap-2 rounded-t-[8px] border-b-2 px-3 py-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Move className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Drag Titlebar</span>
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#f87171]" />
              </div>
            </div>

            {/* Window Interior: Text Select & Input (xterm) + Resize Guide */}
            <div className="space-y-3 p-3.5">
              <div
                {...getZoneProps("xterm", {
                  borderColor: isDark ? "#475569" : "#cbd5e1",
                  backgroundColor: isDark ? "#161b24" : "#f8fafc",
                  color: isDark ? "#cbd5e1" : "#334155",
                })}
                className="rounded-[7px] border p-2.5 text-xs leading-relaxed"
              >
                <p className="font-semibold" style={{ color: isDark ? "#f3f5f8" : "#111318" }}>
                  Selectable paragraph
                </p>
                <p className="mt-1">
                  Hover this text or the input below to test your I-beam cursor.
                </p>
              </div>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                aria-label="Test text cursor input"
                {...getZoneProps("xterm", {
                  borderColor: isDark ? "#475569" : "#111318",
                  backgroundColor: isDark ? "#161b24" : "#ffffff",
                  color: isDark ? "#f3f5f8" : "#111318",
                })}
                className="w-full rounded-[7px] border-[1.5px] px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#2b59ff]"
              />

              <div
                className="flex items-center justify-between text-[10.5px] font-medium"
                style={{ color: isDark ? "#cbd5e1" : "#334155" }}
              >
                <span>Hover edges to test horizontal / vertical</span>
                <span className="font-mono">corners: ↘ ↙</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
