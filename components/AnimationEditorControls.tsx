"use client";

import {
  Eye,
  EyeOff,
  Film,
  Layers,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  ANIMATION_SPEED_PRESETS,
  isDefaultAnimationEdits,
  normalizeAnimationEdits,
  toggleExcludedFrameIndex,
} from "@/lib/nkx/animation-edits";
import {
  DEFAULT_TINT_COLOR,
  EFFECT_PRESETS,
  MAX_BRIGHTNESS_PCT,
  MAX_HUE_ROTATE_DEG,
  MAX_SATURATION_PCT,
  MAX_TINT_STRENGTH_PCT,
  MIN_BRIGHTNESS_PCT,
  MIN_HUE_ROTATE_DEG,
  MIN_SATURATION_PCT,
  MIN_TINT_STRENGTH_PCT,
  OUTLINE_DARK_COLOR,
  OUTLINE_LIGHT_COLOR,
  compactPixelEffects,
  isDefaultPixelEffects,
  normalizePixelEffects,
  sanitizeHexColor,
} from "@/lib/nkx/pixel-effects";
import { useI18n } from "@/lib/i18n";
import {
  MIN_FRAME_DELAY_MS,
  type AnimationEditSettings,
  type LoopMode,
  type OutlineMode,
  type PixelEffectSettings,
  type ScalingOverride,
} from "@/lib/nkx/types";
import type {
  InspectorSectionKey,
  InspectorSectionsState,
} from "@/lib/inspector-sections";
import {
  getQuickSurfaceChoice,
  quickSurfaceToPipSurface,
  type PipSurfaceMode,
  type QuickSurfaceChoice,
} from "@/lib/pip-preview";
import InspectorSection from "./InspectorSection";
import { cn } from "@/lib/utils";

interface AnimationEditorControlsProps {
  linuxFriendly: boolean;
  scalingOverride: ScalingOverride;
  onScalingOverrideChange: (override: ScalingOverride) => void;
  rawFrameCount: number;
  activeRawFrameIndex: number;
  activeRawFrameDelayMs: number;
  effectiveFrameCount: number;
  animationEdits?: AnimationEditSettings;
  pixelEffects?: PixelEffectSettings;
  onionSkin: boolean;
  wasTrimmed: boolean;
  trimSkippedAllTransparent: boolean;
  trimmedDimensionsLabel?: string;
  previewSurface: PipSurfaceMode;
  onPreviewSurfaceChange: (surface: PipSurfaceMode) => void;
  sectionsState: InspectorSectionsState;
  onToggleSection: (key: InspectorSectionKey) => void;
  onToggleOnionSkin: () => void;
  onAnimationEditChange: (
    nextEdits: AnimationEditSettings | undefined,
    coalesceKey?: string | null
  ) => void;
  onPixelEffectsChange?: (
    nextEffects: PixelEffectSettings | undefined,
    coalesceKey?: string | null
  ) => void;
  onApplyPixelEffectsToAll?: (
    nextEffects: PixelEffectSettings | undefined
  ) => void;
  visibleSections?: ReadonlyArray<"scaling" | "effects" | "animation">;
}

const SCALING_OPTIONS: ReadonlyArray<{ value: ScalingOverride; label: string }> =
  [
    { value: "follow", label: "Follow theme" },
    { value: "nearest", label: "Nearest (pixel art)" },
    { value: "bilinear", label: "Bilinear (smooth)" },
    { value: "bicubic", label: "Bicubic (sharp)" },
    { value: "scale2x", label: "Scale2x (upscale)" },
  ];

const LOOP_OPTIONS: ReadonlyArray<{ value: LoopMode; label: string }> = [
  { value: "normal", label: "Normal" },
  { value: "reverse", label: "Reverse" },
  { value: "ping-pong", label: "Ping-pong" },
];

const QUICK_SURFACES: ReadonlyArray<{ id: QuickSurfaceChoice; label: string }> = [
  { id: "checker", label: "Checker" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export default function AnimationEditorControls({
  linuxFriendly,
  scalingOverride,
  onScalingOverrideChange,
  rawFrameCount,
  activeRawFrameIndex,
  activeRawFrameDelayMs,
  effectiveFrameCount,
  animationEdits,
  pixelEffects,
  onionSkin,
  wasTrimmed,
  trimSkippedAllTransparent,
  trimmedDimensionsLabel,
  previewSurface,
  onPreviewSurfaceChange,
  sectionsState,
  onToggleSection,
  onToggleOnionSkin,
  onAnimationEditChange,
  onPixelEffectsChange,
  onApplyPixelEffectsToAll,
  visibleSections,
}: AnimationEditorControlsProps) {
  const showScaling = !visibleSections || visibleSections.includes("scaling");
  const showEffects = !visibleSections || visibleSections.includes("effects");
  const showAnimation = !visibleSections || visibleSections.includes("animation");
  const { locale, t } = useI18n();
  const edits = normalizeAnimationEdits(animationEdits);
  const effects = normalizePixelEffects(pixelEffects);
  const hasEdits = !isDefaultAnimationEdits(edits);
  const hasEffects = !isDefaultPixelEffects(effects);
  const showAnimationEditor = rawFrameCount > 1 || hasEdits;

  const activeQuickSurface = getQuickSurfaceChoice(previewSurface);
  const contrastHintTarget: {
    message: string;
    buttonLabel: string;
    targetSurface: PipSurfaceMode;
  } | null =
    effects.outlineMode === "light" && previewSurface !== "checker-dark"
      ? {
          message: "Light outline can blend on light/checkerboard.",
          buttonLabel: "Switch preview to Dark",
          targetSurface: "checker-dark",
        }
      : effects.outlineMode === "dark" && previewSurface === "checker-dark"
      ? {
          message: "Dark outline can blend on dark checkerboard.",
          buttonLabel: "Switch preview to Light",
          targetSurface: "solid-light",
        }
      : null;

  const emitEffects = (
    patch: Partial<PixelEffectSettings>,
    coalesceKey?: string | null
  ) => {
    const merged = normalizePixelEffects({ ...effects, ...patch });
    onPixelEffectsChange?.(
      isDefaultPixelEffects(merged) ? undefined : compactPixelEffects(merged),
      coalesceKey ?? null
    );
  };

  const excluded = edits.excludedFrameIndices.filter(
    (idx) => idx >= 0 && idx < rawFrameCount
  );
  const activeRawCount = Math.max(1, rawFrameCount - excluded.length);
  const canExcludeActive = activeRawCount > 1;
  const activeDelayOverride = edits.frameDelayOverrides?.[activeRawFrameIndex];

  const emitEdits = (
    patch: Partial<AnimationEditSettings>,
    coalesceKey?: string | null
  ) => {
    const merged = normalizeAnimationEdits({
      ...edits,
      ...patch,
    });
    onAnimationEditChange(
      isDefaultAnimationEdits(merged) ? undefined : merged,
      coalesceKey ?? null
    );
  };

  const handleDelayOverrideChange = (rawValue: string) => {
    const nextOverrides: Record<number, number> = {
      ...(edits.frameDelayOverrides ?? {}),
    };
    const trimmed = rawValue.trim();
    if (trimmed === "") {
      delete nextOverrides[activeRawFrameIndex];
    } else {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed <= 0) return;
      nextOverrides[activeRawFrameIndex] = Math.max(
        MIN_FRAME_DELAY_MS,
        Math.round(parsed)
      );
    }
    emitEdits(
      {
        frameDelayOverrides:
          Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      },
      `delay:${activeRawFrameIndex}`
    );
  };

  const handleExcludeActive = () => {
    if (!canExcludeActive) return;
    const nextExcluded = toggleExcludedFrameIndex(
      rawFrameCount,
      excluded,
      activeRawFrameIndex
    );
    emitEdits({ excludedFrameIndices: nextExcluded }, null);
  };

  const handleRestoreFrame = (rawIdx: number) => {
    const nextExcluded = excluded.filter((idx) => idx !== rawIdx);
    emitEdits({ excludedFrameIndices: nextExcluded }, null);
  };

  return (
    <div className="space-y-3">
      {/* Per-Cursor Scaling Filter Override */}
      {showScaling && (
      <InspectorSection
        id="inspector-scaling"
        testId="inspector-section-scaling"
        title="Scaling Filter"
        icon={
          <SlidersHorizontal
            className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]"
            aria-hidden="true"
          />
        }
        summary={
          !sectionsState.scaling
            ? SCALING_OPTIONS.find((o) => o.value === scalingOverride)?.label
            : undefined
        }
        open={sectionsState.scaling}
        onToggle={() => onToggleSection("scaling")}
      >
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="inspector-scaling-override"
            className="text-[11.5px] font-medium text-[var(--ink-secondary)]"
          >
            Per-cursor override
          </label>
          <select
            id="inspector-scaling-override"
            data-testid="inspector-scaling-override"
            value={scalingOverride}
            disabled={!linuxFriendly}
            title={
              linuxFriendly
                ? "Override the theme scaling filter for this cursor only"
                : "Enable Linux-friendly size normalization in Export to use scaling filters"
            }
            onChange={(e) =>
              onScalingOverrideChange(e.target.value as ScalingOverride)
            }
            className="h-8 w-[168px] shrink-0 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-55"
            style={{ borderColor: "var(--border-color)" }}
          >
            {SCALING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </InspectorSection>
      )}

      {/* Dark-Mode Survival Effects (Invert RGB + Auto Outline + Inline Preview Surface) */}
      {showEffects && onPixelEffectsChange && (
        <InspectorSection
          id="inspector-effects"
          testId="inspector-section-effects"
          title="Effects"
          icon={
            <Sparkles
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]"
              aria-hidden="true"
            />
          }
          summary={
            !sectionsState.effects && hasEffects ? "active" : undefined
          }
          open={sectionsState.effects}
          onToggle={() => onToggleSection("effects")}
        >
          <div
            className="space-y-2.5 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-3"
            style={{ borderColor: "var(--border-color)" }}
            data-testid="pixel-effects-controls"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Preview backdrop surface"
                className="inline-flex items-center gap-0.5 rounded-md border-[1.5px] bg-[var(--bg-surface)] p-0.5"
                style={{ borderColor: "var(--border-color)" }}
              >
                {QUICK_SURFACES.map((opt) => {
                  const active = activeQuickSurface === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`effects-surface-${opt.id}`}
                      aria-pressed={active}
                      onClick={() =>
                        onPreviewSurfaceChange(quickSurfaceToPipSurface(opt.id))
                      }
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
                        active
                          ? "bg-[var(--accent)] text-white"
                          : "text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {hasEffects && (
                <button
                  type="button"
                  data-testid="effect-reset"
                  onClick={() => onPixelEffectsChange(undefined, null)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-link)] hover:bg-[var(--accent-soft)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t("fx.reset")}
                </button>
              )}
            </div>

            {/* Built-in Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                  {t("fx.presets")}
                </span>
                {onApplyPixelEffectsToAll && (
                  <button
                    type="button"
                    data-testid="effect-apply-all"
                    onClick={() =>
                      onApplyPixelEffectsToAll(
                        isDefaultPixelEffects(effects)
                          ? undefined
                          : compactPixelEffects(effects)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-link)] hover:bg-[var(--accent-soft)]"
                  >
                    {t("fx.applyAll")}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                {EFFECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`effect-preset-${preset.id}`}
                    onClick={() =>
                      onPixelEffectsChange(
                        compactPixelEffects(preset.settings),
                        null
                      )
                    }
                    className="rounded-md border-[1.5px] border-[var(--border-color)]/45 bg-[var(--bg-surface)] px-1.5 py-1 text-[10.5px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-color)] hover:bg-[var(--accent-soft)]"
                  >
                    {locale === "id" ? preset.labelId : preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="effect-invert-toggle"
                aria-pressed={effects.invertRgb}
                onClick={() =>
                  emitEffects({ invertRgb: !effects.invertRgb }, null)
                }
                className={cn(
                  "neo-btn-sm inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap px-2.5 text-[11.5px] font-semibold",
                  effects.invertRgb
                    ? "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                    : "bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                )}
                title="Invert R/G/B channels before outline while keeping alpha intact"
              >
                Invert RGB
              </button>

              <select
                aria-label="Auto Outline mode"
                data-testid="effect-outline-mode"
                value={effects.outlineMode}
                onChange={(e) => {
                  const mode = e.target.value as OutlineMode;
                  emitEffects(
                    {
                      outlineMode: mode,
                      outlineColor:
                        mode === "dark"
                          ? OUTLINE_DARK_COLOR
                          : mode === "light"
                          ? OUTLINE_LIGHT_COLOR
                          : effects.outlineColor,
                    },
                    null
                  );
                }}
                className="h-8 min-w-0 flex-1 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-color)" }}
              >
                <option value="none">Outline: None</option>
                <option value="light">Outline: Light (#FFF)</option>
                <option value="dark">Outline: Dark (#111)</option>
                <option value="custom">Outline: Custom</option>
              </select>
            </div>

            {contrastHintTarget && (
              <div
                data-testid="effects-contrast-hint"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border-[1.5px] bg-[var(--accent-warn)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--accent-warn-ink)]"
                style={{ borderColor: "var(--border-color)" }}
              >
                <span>{contrastHintTarget.message}</span>
                <button
                  type="button"
                  data-testid="effects-contrast-fix-btn"
                  onClick={() =>
                    onPreviewSurfaceChange(contrastHintTarget.targetSurface)
                  }
                  className="neo-btn-sm shrink-0 bg-[var(--bg-btn-secondary)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  {contrastHintTarget.buttonLabel}
                </button>
              </div>
            )}

            {effects.outlineMode !== "none" && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <div
                  className="inline-flex rounded-md border-[1.5px] bg-[var(--bg-surface)] p-0.5"
                  style={{ borderColor: "var(--border-color)" }}
                  role="group"
                  aria-label="Outline width"
                >
                  {([1, 2] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      data-testid={`effect-outline-width-${w}`}
                      aria-pressed={effects.outlineWidth === w}
                      onClick={() => emitEffects({ outlineWidth: w }, null)}
                      className={cn(
                        "rounded px-2 py-0.5 font-mono font-semibold",
                        effects.outlineWidth === w
                          ? "bg-[var(--accent)] text-white"
                          : "text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {w}px
                    </button>
                  ))}
                </div>

                <div
                  className="inline-flex rounded-md border-[1.5px] bg-[var(--bg-surface)] p-0.5"
                  style={{ borderColor: "var(--border-color)" }}
                  role="group"
                  aria-label="Outline connectivity"
                >
                  {([4, 8] as const).map((conn) => (
                    <button
                      key={conn}
                      type="button"
                      data-testid={`effect-outline-conn-${conn}`}
                      aria-pressed={effects.outlineConnectivity === conn}
                      onClick={() =>
                        emitEffects({ outlineConnectivity: conn }, null)
                      }
                      className={cn(
                        "rounded px-2 py-0.5 font-mono font-semibold",
                        effects.outlineConnectivity === conn
                          ? "bg-[var(--accent)] text-white"
                          : "text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {conn}-way
                    </button>
                  ))}
                </div>

                {effects.outlineMode === "custom" && (
                  <label className="ml-auto inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--ink-primary)]">
                    <input
                      type="color"
                      aria-label="Custom outline color"
                      data-testid="effect-outline-color"
                      value={sanitizeHexColor(
                        effects.outlineColor,
                        OUTLINE_LIGHT_COLOR
                      )}
                      onChange={(e) =>
                        emitEffects(
                          {
                            outlineColor: sanitizeHexColor(
                              e.target.value,
                              OUTLINE_LIGHT_COLOR
                            ),
                          },
                          "outlineColor"
                        )
                      }
                      className="h-6 w-7 cursor-pointer rounded border border-[var(--border-color)] bg-transparent p-0"
                    />
                    <span className="text-[10.5px]">
                      {effects.outlineColor}
                    </span>
                  </label>
                )}
              </div>
            )}

            {effects.outlineMode !== "none" && edits.autoTrim && (
              <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                Outline touching trimmed canvas edges is clipped inside original
                bounds.
              </p>
            )}

            {/* Color Adjustments (Hue, Saturation, Brightness, Tint) */}
            <div
              className="space-y-2 border-t-[1.5px] pt-2.5"
              style={{ borderColor: "var(--border-hairline)" }}
              data-testid="effect-color-controls"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>{t("fx.hue")}</span>
                    <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                      {(effects.hueRotateDeg ?? 0) > 0 ? "+" : ""}
                      {effects.hueRotateDeg ?? 0}°
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="effect-hue-slider"
                    aria-label="Hue rotation in degrees"
                    min={MIN_HUE_ROTATE_DEG}
                    max={MAX_HUE_ROTATE_DEG}
                    step={1}
                    value={effects.hueRotateDeg ?? 0}
                    onChange={(e) =>
                      emitEffects(
                        { hueRotateDeg: Number(e.target.value) },
                        "hueRotateDeg"
                      )
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-hairline)] accent-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>{t("fx.saturation")}</span>
                    <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                      {effects.saturationPct ?? 100}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="effect-saturation-slider"
                    aria-label="Saturation percentage"
                    min={MIN_SATURATION_PCT}
                    max={MAX_SATURATION_PCT}
                    step={1}
                    value={effects.saturationPct ?? 100}
                    onChange={(e) =>
                      emitEffects(
                        { saturationPct: Number(e.target.value) },
                        "saturationPct"
                      )
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-hairline)] accent-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>{t("fx.brightness")}</span>
                    <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                      {effects.brightnessPct ?? 100}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="effect-brightness-slider"
                    aria-label="Brightness percentage"
                    min={MIN_BRIGHTNESS_PCT}
                    max={MAX_BRIGHTNESS_PCT}
                    step={1}
                    value={effects.brightnessPct ?? 100}
                    onChange={(e) =>
                      emitEffects(
                        { brightnessPct: Number(e.target.value) },
                        "brightnessPct"
                      )
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-hairline)] accent-[var(--accent)]"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>{t("fx.tint")}</span>
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="color"
                        data-testid="effect-tint-color"
                        aria-label="Tint color"
                        value={sanitizeHexColor(
                          effects.tintColor,
                          DEFAULT_TINT_COLOR
                        )}
                        onChange={(e) =>
                          emitEffects(
                            {
                              tintColor: sanitizeHexColor(
                                e.target.value,
                                DEFAULT_TINT_COLOR
                              ),
                              tintStrengthPct:
                                (effects.tintStrengthPct ?? 0) > 0
                                  ? effects.tintStrengthPct
                                  : 35,
                            },
                            "tintColor"
                          )
                        }
                        className="h-4 w-5 cursor-pointer rounded border border-[var(--border-color)] bg-transparent p-0"
                      />
                      <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                        {effects.tintStrengthPct ?? 0}%
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    data-testid="effect-tint-slider"
                    aria-label="Tint strength percentage"
                    min={MIN_TINT_STRENGTH_PCT}
                    max={MAX_TINT_STRENGTH_PCT}
                    step={1}
                    value={effects.tintStrengthPct ?? 0}
                    onChange={(e) =>
                      emitEffects(
                        { tintStrengthPct: Number(e.target.value) },
                        "tintStrengthPct"
                      )
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-hairline)] accent-[var(--accent)]"
                  />
                </div>
              </div>
            </div>
          </div>
        </InspectorSection>
      )}

      {/* Animation Micro-Editor (visible for multi-frame cursors or active edits) */}
      {showAnimation && showAnimationEditor && (
        <InspectorSection
          id="inspector-animation"
          testId="inspector-section-animation"
          title="Animation Edits"
          icon={
            <Film
              className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]"
              aria-hidden="true"
            />
          }
          summary={
            !sectionsState.animation
              ? `${edits.speedMultiplier}× · ${edits.loopMode}`
              : undefined
          }
          open={sectionsState.animation}
          onToggle={() => onToggleSection("animation")}
        >
          <div
            className="space-y-3 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-3"
            style={{ borderColor: "var(--border-color)" }}
            data-testid="animation-editor-controls"
          >
            {hasEdits && (
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="anim-reset-edits"
                  onClick={() => onAnimationEditChange(undefined, null)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-link)] hover:bg-[var(--accent-soft)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            )}

            {/* Speed Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                <span>Speed</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                  {edits.speedMultiplier}×
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {ANIMATION_SPEED_PRESETS.map((preset) => {
                  const active = edits.speedMultiplier === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`anim-speed-${preset}`}
                      aria-pressed={active}
                      onClick={() =>
                        emitEdits({ speedMultiplier: preset }, "speed")
                      }
                      className={cn(
                        "rounded-md border-[1.5px] px-1 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors",
                        active
                          ? "border-[var(--border-color)] bg-[var(--accent)] text-white"
                          : "border-[var(--border-color)]/45 bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {preset}×
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Loop Mode */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-[var(--ink-secondary)]">
                Loop
              </span>
              <div className="grid grid-cols-3 gap-1">
                {LOOP_OPTIONS.map((opt) => {
                  const active = edits.loopMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`anim-loop-${opt.value}`}
                      aria-pressed={active}
                      onClick={() => emitEdits({ loopMode: opt.value }, null)}
                      className={cn(
                        "rounded-md border-[1.5px] px-2 py-1 text-[11px] font-semibold transition-colors",
                        active
                          ? "border-[var(--border-color)] bg-[var(--accent)] text-white"
                          : "border-[var(--border-color)]/45 bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-Trim & Onion Skin toggles */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="anim-autotrim-toggle"
                aria-pressed={edits.autoTrim}
                onClick={() => emitEdits({ autoTrim: !edits.autoTrim }, null)}
                className={cn(
                  "neo-btn-sm inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 text-[11.5px] font-semibold",
                  edits.autoTrim
                    ? "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                    : "bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                )}
                title="Trim transparent borders using the union box of all active frames"
              >
                <Scissors className="h-3.5 w-3.5" />
                Auto-Trim
              </button>
              {effectiveFrameCount > 1 && (
                <button
                  type="button"
                  data-testid="anim-onionskin-toggle"
                  aria-pressed={onionSkin}
                  onClick={onToggleOnionSkin}
                  className={cn(
                    "neo-btn-sm inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 text-[11.5px] font-semibold",
                    onionSkin
                      ? "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                      : "bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                  )}
                  title="Show previous (blue) and next (rose) frames behind the paused frame"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Onion skin
                </button>
              )}
            </div>

            {edits.autoTrim && (wasTrimmed || trimSkippedAllTransparent) && (
              <p className="font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
                {trimSkippedAllTransparent
                  ? "All active frames are transparent — Auto-Trim skipped."
                  : `Trimmed to union box ${trimmedDimensionsLabel ?? ""}`.trim()}
              </p>
            )}

            {/* Active Raw Frame Delay Override & Exclude/Restore */}
            {rawFrameCount > 1 && (
              <div
                className="space-y-2 border-t-[1.5px] pt-2.5"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                    Raw #{activeRawFrameIndex + 1}/{rawFrameCount}
                  </span>
                  <span className="font-mono text-[var(--ink-secondary)] tabular-nums">
                    {activeRawCount} active · {effectiveFrameCount} out
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>Delay (ms)</span>
                    <input
                      type="number"
                      data-testid="anim-frame-delay-input"
                      aria-label="Active raw frame delay override in milliseconds"
                      min={MIN_FRAME_DELAY_MS}
                      placeholder={String(activeRawFrameDelayMs)}
                      value={activeDelayOverride ?? ""}
                      onChange={(e) => handleDelayOverrideChange(e.target.value)}
                      className="h-7 w-16 rounded-md border-[1.5px] bg-[var(--bg-surface)] px-1.5 text-center font-mono text-[11px] font-semibold text-[var(--ink-primary)] tabular-nums outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: "var(--border-color)" }}
                    />
                  </label>

                  <button
                    type="button"
                    data-testid="anim-exclude-frame"
                    disabled={!canExcludeActive}
                    onClick={handleExcludeActive}
                    title={
                      canExcludeActive
                        ? `Exclude raw frame #${activeRawFrameIndex + 1} from playback and export`
                        : "At least 1 active frame is required"
                    }
                    className="neo-btn-sm ml-auto inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                  >
                    <EyeOff className="h-3 w-3" />
                    Exclude
                  </button>
                </div>

                {!canExcludeActive && (
                  <p className="text-[11px] font-medium text-[var(--ink-secondary)]">
                    At least 1 active frame is required.
                  </p>
                )}

                {excluded.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                      Excluded:
                    </span>
                    {excluded.map((rawIdx) => (
                      <button
                        key={rawIdx}
                        type="button"
                        data-testid={`anim-restore-frame-${rawIdx}`}
                        onClick={() => handleRestoreFrame(rawIdx)}
                        className="inline-flex items-center gap-1 rounded border-[1.5px] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-link)] hover:bg-[var(--accent-soft)]"
                        style={{ borderColor: "var(--border-color)" }}
                        title={`Restore raw frame #${rawIdx + 1}`}
                      >
                        <Eye className="h-3 w-3" />#{rawIdx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </InspectorSection>
      )}
    </div>
  );
}
