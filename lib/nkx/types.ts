export const MIN_FRAME_DELAY_MS = 16;

export type ScaleAlgorithm = "bilinear" | "nearest" | "bicubic";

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
  animation?: CursorAnimation;
  /** Original raw sizes before normalization */
  rawSizes?: number[];
  /** Auto-detected Linux XCursor name (undefined = unmapped/extra) */
  detectedRole?: string;
  /** User-selected or detected role ("extras" if unmapped) */
  assignedRole: string;
  /** Whether mapped via install.inf, filename heuristic, or manual override */
  matchSource: "inf" | "filename" | "manual" | "unmapped";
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
  zipBlob: Blob;
  generatedFiles: Array<{
    path: string;
    bytes: number;
    kind: "xcursor" | "extra" | "meta";
  }>;
}

export { scaleFrame, normalizeCursorAnimation } from "./scaler";

