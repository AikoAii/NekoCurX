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
  linuxFriendly: boolean;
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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sampleRgba(
  img: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number
): [number, number, number, number] {
  const cx = clamp(x, 0, w - 1);
  const cy = clamp(y, 0, h - 1);
  const idx = (cy * w + cx) * 4;
  return [img[idx], img[idx + 1], img[idx + 2], img[idx + 3]];
}

/**
 * Bilinearly scales a CursorFrame to targetSize x targetSize,
 * proportionally scaling hotspot coordinates (matches src/core/types.cpp).
 */
export function scaleFrame(src: CursorFrame, targetSize: number): CursorFrame {
  const scaleX = targetSize / src.width;
  const scaleY = targetSize / src.height;
  const hotspotX = Math.round(src.hotspotX * scaleX);
  const hotspotY = Math.round(src.hotspotY * scaleY);
  const rgbaPixels = new Uint8ClampedArray(targetSize * targetSize * 4);

  for (let y = 0; y < targetSize; y++) {
    for (let x = 0; x < targetSize; x++) {
      const gx = x / scaleX;
      const gy = y / scaleY;
      const gxi = Math.floor(gx);
      const gyi = Math.floor(gy);
      const tx = gx - gxi;
      const ty = gy - gyi;

      const c00 = sampleRgba(src.rgbaPixels, src.width, src.height, gxi, gyi);
      const c10 = sampleRgba(src.rgbaPixels, src.width, src.height, gxi + 1, gyi);
      const c01 = sampleRgba(src.rgbaPixels, src.width, src.height, gxi, gyi + 1);
      const c11 = sampleRgba(src.rgbaPixels, src.width, src.height, gxi + 1, gyi + 1);

      const idx = (y * targetSize + x) * 4;
      for (let c = 0; c < 4; c++) {
        const a = c00[c] * (1 - tx) + c10[c] * tx;
        const b = c01[c] * (1 - tx) + c11[c] * tx;
        rgbaPixels[idx + c] = Math.round(a * (1 - ty) + b * ty);
      }
    }
  }

  return {
    width: targetSize,
    height: targetSize,
    hotspotX,
    hotspotY,
    delayMs: src.delayMs,
    rgbaPixels,
  };
}

/**
 * Returns a normalized copy of a CursorAnimation.
 * When linuxFriendly is true, synthesizes missing standard XCursor sizes
 * (32, 48, 64) by bilinear downscaling from the largest available size.
 * Matches CursorAnimation::normalize in src/core/types.cpp.
 */
export function normalizeCursorAnimation(
  animation: CursorAnimation,
  linuxFriendly: boolean
): CursorAnimation {
  const sizes: CursorSize[] = animation.sizes.map((cs) => ({
    nominalSize: cs.frames.length > 0 ? cs.frames[0].width : cs.nominalSize,
    frames: cs.frames.slice(),
  }));

  if (!linuxFriendly || sizes.length === 0) {
    sizes.sort((a, b) => a.nominalSize - b.nominalSize);
    return { ...animation, sizes };
  }

  let maxSize = 0;
  let bestSource: CursorSize | null = null;
  const currentSizes = new Set<number>();

  for (const cs of sizes) {
    currentSizes.add(cs.nominalSize);
    if (cs.nominalSize > maxSize) {
      maxSize = cs.nominalSize;
      bestSource = cs;
    }
  }

  if (!bestSource) {
    return { ...animation, sizes };
  }

  let desiredSizes: number[] = [];
  if (maxSize >= 128) {
    desiredSizes = [32, 48, 64];
  } else if (maxSize >= 64) {
    desiredSizes = [32, 48];
  } else if (maxSize >= 48) {
    desiredSizes = [32];
  }

  for (const ds of desiredSizes) {
    if (!currentSizes.has(ds)) {
      sizes.push({
        nominalSize: ds,
        frames: bestSource.frames.map((frame) => scaleFrame(frame, ds)),
      });
    }
  }

  sizes.sort((a, b) => a.nominalSize - b.nominalSize);
  return { ...animation, sizes };
}
