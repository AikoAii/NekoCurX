export const MIN_FRAME_DELAY_MS = 16;

export const TARGET_CURSOR_SIZES = [24, 32, 48, 64, 96] as const;
export type TargetCursorSize = (typeof TARGET_CURSOR_SIZES)[number];
export const DEFAULT_TARGET_SIZES: TargetCursorSize[] = [24, 32, 48, 64];

export type DownscaleAlgorithm = "bilinear" | "nearest" | "bicubic";
export type ScaleAlgorithm = DownscaleAlgorithm | "scale2x";
export type FitMode = "pad" | "stretch";
export type SizeOrigin = "original" | "downscaled" | "upscaled";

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
  sourceFormat: "ANI" | "CUR";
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
  /** Whether mapped via install.inf, exact filename, token suggestion, or manual override */
  matchSource: "inf" | "filename" | "suggested" | "manual" | "unmapped";
  /** Human-readable reason when mapped via Layer-3 token/keyword matching */
  matchReason?: string;
  /** True if placed into extras/ instead of cursors/ */
  isExtra: boolean;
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

