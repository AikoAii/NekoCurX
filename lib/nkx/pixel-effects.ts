import type {
  CursorAnimation,
  CursorFrame,
  OutlineMode,
  PixelEffectSettings,
} from "./types";

export const OUTLINE_LIGHT_COLOR = "#FFFFFF";
export const OUTLINE_DARK_COLOR = "#111318";
/** Minimum alpha required for a pixel to count as foreground when generating outlines. */
export const OUTLINE_ALPHA_THRESHOLD = 16;

export const DEFAULT_PIXEL_EFFECTS: PixelEffectSettings = {
  invertRgb: false,
  outlineMode: "none",
  outlineColor: OUTLINE_LIGHT_COLOR,
  outlineWidth: 1,
  outlineConnectivity: 8,
};

/**
 * Validates and normalizes a 3- or 6-digit hex color string to uppercase `#RRGGBB`.
 */
export function sanitizeHexColor(
  raw?: string,
  fallback: string = OUTLINE_LIGHT_COLOR
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const safe = sanitizeHexColor(hex, OUTLINE_LIGHT_COLOR);
  return [
    Number.parseInt(safe.slice(1, 3), 16),
    Number.parseInt(safe.slice(3, 5), 16),
    Number.parseInt(safe.slice(5, 7), 16),
  ];
}

export function sanitizeOutlineMode(raw?: unknown): OutlineMode {
  if (raw === "light" || raw === "dark" || raw === "custom") {
    return raw;
  }
  return "none";
}

export function resolveOutlineColor(
  mode: OutlineMode,
  customColor?: string
): string {
  if (mode === "light") return OUTLINE_LIGHT_COLOR;
  if (mode === "dark") return OUTLINE_DARK_COLOR;
  return sanitizeHexColor(customColor, OUTLINE_LIGHT_COLOR);
}

export function normalizePixelEffects(
  raw?: Partial<PixelEffectSettings> | null
): PixelEffectSettings {
  if (!raw) {
    return { ...DEFAULT_PIXEL_EFFECTS };
  }
  const outlineMode = sanitizeOutlineMode(raw.outlineMode);
  const outlineColor =
    outlineMode === "light"
      ? OUTLINE_LIGHT_COLOR
      : outlineMode === "dark"
      ? OUTLINE_DARK_COLOR
      : sanitizeHexColor(raw.outlineColor, OUTLINE_LIGHT_COLOR);
  const outlineWidth: 1 | 2 = raw.outlineWidth === 2 ? 2 : 1;
  const outlineConnectivity: 4 | 8 = raw.outlineConnectivity === 4 ? 4 : 8;

  return {
    invertRgb: Boolean(raw.invertRgb),
    outlineMode,
    outlineColor,
    outlineWidth,
    outlineConnectivity,
  };
}

export function isDefaultPixelEffects(
  raw?: Partial<PixelEffectSettings> | null
): boolean {
  if (!raw) return true;
  return !raw.invertRgb && sanitizeOutlineMode(raw.outlineMode) === "none";
}

export function clonePixelEffects(
  raw?: PixelEffectSettings | null
): PixelEffectSettings | undefined {
  if (!raw || isDefaultPixelEffects(raw)) return undefined;
  return normalizePixelEffects(raw);
}

/**
 * Applies `invertRgb` first, then `outline` (strictly clipped inside the
 * original canvas bounds) so a user-requested light outline never gets inverted.
 *
 * - Never mutates the input frame or its pixel buffer.
 * - Preserves original alpha channel and zeros dirty RGB on alpha === 0 pixels
 *   when inverting so transparent pixels never bleed color halos.
 * - Never overwrites opaque foreground pixels; anti-aliased edge pixels are
 *   composited over the outline so edges remain smooth.
 */
export function applyPixelEffectsToFrame(
  frame: CursorFrame,
  rawEffects?: Partial<PixelEffectSettings> | null
): CursorFrame {
  if (isDefaultPixelEffects(rawEffects)) {
    return frame;
  }

  const effects = normalizePixelEffects(rawEffects);
  const { width, height, rgbaPixels } = frame;
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || rgbaPixels.length < totalPixels * 4) {
    return frame;
  }

  const working = new Uint8ClampedArray(rgbaPixels.length);
  working.set(rgbaPixels);

  // 1. Invert RGB first while preserving alpha and clearing dirty RGB at alpha=0
  if (effects.invertRgb) {
    for (let i = 0; i < totalPixels * 4; i += 4) {
      const a = working[i + 3];
      if (a === 0) {
        working[i] = 0;
        working[i + 1] = 0;
        working[i + 2] = 0;
      } else {
        working[i] = 255 - working[i];
        working[i + 1] = 255 - working[i + 1];
        working[i + 2] = 255 - working[i + 2];
      }
    }
  }

  // 2. Morphological outline clipped strictly inside original canvas bounds
  if (effects.outlineMode !== "none") {
    const [or, og, ob] = hexToRgbTuple(
      resolveOutlineColor(effects.outlineMode, effects.outlineColor)
    );

    let mask = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      if (working[p * 4 + 3] >= OUTLINE_ALPHA_THRESHOLD) {
        mask[p] = 1;
      }
    }

    const offsets: ReadonlyArray<[number, number]> =
      effects.outlineConnectivity === 4
        ? [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]
        : [
            [-1, -1],
            [0, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ];

    for (let pass = 0; pass < effects.outlineWidth; pass++) {
      const next = new Uint8Array(mask);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          if (mask[idx]) continue;
          for (let k = 0; k < offsets.length; k++) {
            const nx = x + offsets[k][0];
            const ny = y + offsets[k][1];
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              if (mask[ny * width + nx]) {
                next[idx] = 1;
                break;
              }
            }
          }
        }
      }
      mask = next;
    }

    // Composite outline strictly behind original foreground pixels
    for (let p = 0; p < totalPixels; p++) {
      if (!mask[p]) continue;
      const i = p * 4;
      const a = working[i + 3];
      if (a === 255) {
        continue;
      }
      if (a === 0) {
        working[i] = or;
        working[i + 1] = og;
        working[i + 2] = ob;
        working[i + 3] = 255;
      } else {
        // Straight-alpha composite: foreground OVER opaque outline
        const alpha = a / 255;
        const inv = 1 - alpha;
        working[i] = Math.round(working[i] * alpha + or * inv);
        working[i + 1] = Math.round(working[i + 1] * alpha + og * inv);
        working[i + 2] = Math.round(working[i + 2] * alpha + ob * inv);
        working[i + 3] = 255;
      }
    }
  }

  return {
    width,
    height,
    hotspotX: frame.hotspotX,
    hotspotY: frame.hotspotY,
    delayMs: frame.delayMs,
    rgbaPixels: working,
  };
}

/**
 * Applies pixel effects across every size and frame of a CursorAnimation
 * without mutating source objects or buffers.
 */
export function applyPixelEffectsToAnimation(
  animation: CursorAnimation,
  rawEffects?: Partial<PixelEffectSettings> | null
): CursorAnimation {
  if (isDefaultPixelEffects(rawEffects)) {
    return animation;
  }
  return {
    ...animation,
    sizes: animation.sizes.map((cs) => ({
      ...cs,
      frames: cs.frames.map((frame) =>
        applyPixelEffectsToFrame(frame, rawEffects)
      ),
    })),
  };
}
