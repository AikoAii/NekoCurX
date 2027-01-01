export const MIN_FRAME_DELAY_MS = 16;

export const TARGET_CURSOR_SIZES = [24, 32, 48, 64, 96] as const;
export type TargetCursorSize = (typeof TARGET_CURSOR_SIZES)[number];
export const DEFAULT_TARGET_SIZES: TargetCursorSize[] = [24, 32, 48, 64];

export type DownscaleAlgorithm = "bilinear" | "nearest" | "bicubic";
export type ScaleAlgorithm = DownscaleAlgorithm | "scale2x";
export type ScalingOverride = "follow" | ScaleAlgorithm;
export type LoopMode = "normal" | "reverse" | "ping-pong";
export type FitMode = "pad" | "stretch";
export type SizeOrigin = "original" | "downscaled" | "upscaled";

export interface AnimationEditSettings {
  /** Playback speed multiplier (default 1, clamped 0.25..4) */
  speedMultiplier: number;
  /** Effective frame order mode (default "normal") */
  loopMode: LoopMode;
  /** Excluded frame indices always referencing raw source frame order (0-based) */
  excludedFrameIndices: number[];
  /** Optional per-raw-frame delay overrides in milliseconds (min 16ms enforced when animated) */
  frameDelayOverrides?: Record<number, number>;
  /** Trim transparent outer padding using a shared union bounding box across active frames */
  autoTrim: boolean;
}

export type OutlineMode = "none" | "light" | "dark" | "custom";

export interface PixelEffectSettings {
  /** Invert R/G/B while preserving original alpha channel (runs BEFORE color adjustments and outline) */
  invertRgb: boolean;
  /** Outline preset mode (default "none") */
  outlineMode: OutlineMode;
  /** Valid 6-digit hex color used when outlineMode !== "none" */
  outlineColor: string;
  /** Outline stroke width in effective pixels (clipped inside canvas bounds) */
  outlineWidth: 1 | 2;
  /** Neighbor connectivity for outline dilation */
  outlineConnectivity: 4 | 8;
  /** Hue rotation in degrees (-180..180, default 0) */
  hueRotateDeg?: number;
  /** Saturation percentage (0..200, default 100) */
  saturationPct?: number;
  /** Brightness percentage (50..200, default 100) */
  brightnessPct?: number;
  /** Optional tint hex color (#RRGGBB) */
  tintColor?: string;
  /** Tint blend strength percentage (0..100, default 0) */
  tintStrengthPct?: number;
}

export interface CursorFrame {
  width: number;
  height: number;
  hotspotX: number;
  hotspotY: number;
  delayMs: number;
  /** RGBA, row-major, top-to-bottom */
  rgbaPixels: Uint8ClampedArray;
}

export interface CursorSize {
  nominalSize: number;
  frames: CursorFrame[];
  /** Indicates whether this size came from the source file or was synthesized */
  origin?: SizeOrigin;
}

export interface CursorAnimation {
  sizes: CursorSize[];
  sourceFormat: "ANI" | "CUR" | "PNG" | "GIF" | "WEBP" | "XCUR";
  jifRate?: number;
  numSteps?: number;
  hasSequence?: boolean;
  hasCustomRates?: boolean;
}

export interface CompatAliasEntry {
  windows_names: string[];
  symlinks: string[];
}

export type CompatAliasesMap = Record<string, CompatAliasEntry>;

export interface LoadedCursorItem {
  id: string;
  fileName: string;
  relativePath: string;
  fileSize: number;
  status: "parsed" | "error";
  errorMessage?: string;
  errorCode?: string;
  /** First <=16 bytes of failed file formatted as uppercase hex pairs for offline diagnostics */
  diagnosticHeaderHex?: string;
  animation?: CursorAnimation;
  /** Original raw sizes before normalization */
  rawSizes?: number[];
  /** Auto-detected Linux XCursor name (undefined = unmapped/extra) */
  detectedRole?: string;
  /** User-selected or detected role ("extras" if unmapped) */
  assignedRole: string;
  /** Whether mapped via install.inf, exact filename, token suggestion, manual override, or opt-in fallback */
  matchSource: "inf" | "filename" | "suggested" | "manual" | "fallback" | "unmapped";
  /** Human-readable reason when mapped via Layer-3 token/keyword matching or auto-fill fallback */
  matchReason?: string;
  /** True if placed into extras/ instead of cursors/ */
  isExtra: boolean;
  /** Non-destructive animation micro-editor settings */
  animationEdits?: AnimationEditSettings;
  /** Per-cursor scaling filter override ("follow" defers to theme export options) */
  scalingOverride?: ScalingOverride;
  /** Non-destructive dark-mode survival pixel effects (invert RGB + auto outline) */
  pixelEffects?: PixelEffectSettings;
  /** True when synthesized or borrowed via opt-in Fill missing roles */
  isGeneratedFallback?: boolean;
  /** Provenance label shown for fallback items (e.g. "Borrowed from left_ptr" or "Procedural fallback") */
  fallbackSourceLabel?: string;
}

export interface ThemeBuildOptions {
  themeName: string;
  comment: string;
  author: string;
  inherits?: string;
  linuxFriendly: boolean;
  scaleAlgorithm?: ScaleAlgorithm;
  targetSizes?: TargetCursorSize[];
  fitMode?: FitMode;
  allowUpscaling?: boolean;
  upscaleAlgorithm?: ScaleAlgorithm;
  downscaleAlgorithm?: DownscaleAlgorithm;
  mirrorLeftHanded?: boolean;
  /** Logical assignedRole -> winning item id for duplicate role resolution */
  primaryByRole?: Record<string, string>;
}

export interface BuiltThemeSummary {
  themeName: string;
  comment: string;
  author: string;
  cursorCount: number;
  extraCount: number;
  symlinkCount: number;
  cursors: string[];
  extras: string[];
  totalBytes: number;
  indexThemeContent: string;
  metadataJsonContent: string;
  installScriptContent: string;
  uninstallScriptContent?: string;
  zipBlob: Blob;
  generatedFiles: Array<{
    path: string;
    bytes: number;
    kind: "xcursor" | "extra" | "meta";
  }>;
}

export { scaleFrame, normalizeCursorAnimation } from "./scaler";

