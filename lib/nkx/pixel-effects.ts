import type {
  CursorAnimation,
  CursorFrame,
  OutlineMode,
  PixelEffectSettings,
} from "./types";

export const OUTLINE_LIGHT_COLOR = "#FFFFFF";
export const OUTLINE_DARK_COLOR = "#111318";
export const DEFAULT_TINT_COLOR = "#2B59FF";
/** Minimum alpha required for a pixel to count as foreground when generating outlines. */
export const OUTLINE_ALPHA_THRESHOLD = 16;

export const MIN_HUE_ROTATE_DEG = -180;
export const MAX_HUE_ROTATE_DEG = 180;
export const MIN_SATURATION_PCT = 0;
export const MAX_SATURATION_PCT = 200;
export const MIN_BRIGHTNESS_PCT = 50;
export const MAX_BRIGHTNESS_PCT = 200;
export const MIN_TINT_STRENGTH_PCT = 0;
export const MAX_TINT_STRENGTH_PCT = 100;

export const DEFAULT_PIXEL_EFFECTS: PixelEffectSettings = {
  invertRgb: false,
  outlineMode: "none",
  outlineColor: OUTLINE_LIGHT_COLOR,
  outlineWidth: 1,
  outlineConnectivity: 8,
  hueRotateDeg: 0,
  saturationPct: 100,
  brightnessPct: 100,
  tintColor: DEFAULT_TINT_COLOR,
  tintStrengthPct: 0,
};

export interface EffectPresetDef {
  id: "dark-mode" | "pastel" | "monochrome" | "high-contrast";
  label: string;
  labelId: string;
  settings: PixelEffectSettings;
}

export const EFFECT_PRESETS: ReadonlyArray<EffectPresetDef> = [
  {
    id: "dark-mode",
    label: "Dark Mode",
    labelId: "Mode Gelap",
    settings: {
      invertRgb: false,
      outlineMode: "light",
      outlineColor: OUTLINE_LIGHT_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 8,
      brightnessPct: 110,
    },
  },
  {
    id: "pastel",
    label: "Pastel",
    labelId: "Pastel",
    settings: {
      invertRgb: false,
      outlineMode: "none",
      outlineColor: OUTLINE_LIGHT_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 8,
      saturationPct: 60,
      brightnessPct: 120,
      tintColor: "#FBCFE8",
      tintStrengthPct: 22,
    },
  },
  {
    id: "monochrome",
    label: "Monochrome",
    labelId: "Monokrom",
    settings: {
      invertRgb: false,
      outlineMode: "none",
      outlineColor: OUTLINE_LIGHT_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 8,
      saturationPct: 0,
      brightnessPct: 105,
    },
  },
  {
    id: "high-contrast",
    label: "High Contrast",
    labelId: "Kontras Tinggi",
    settings: {
      invertRgb: false,
      outlineMode: "dark",
      outlineColor: OUTLINE_DARK_COLOR,
      outlineWidth: 2,
      outlineConnectivity: 8,
      saturationPct: 135,
      brightnessPct: 115,
    },
  },
];

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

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

export function hasColorAdjustments(
  raw?: Partial<PixelEffectSettings> | null
): boolean {
  if (!raw) return false;
  const hue = clampInt(raw.hueRotateDeg, MIN_HUE_ROTATE_DEG, MAX_HUE_ROTATE_DEG, 0);
  const sat = clampInt(raw.saturationPct, MIN_SATURATION_PCT, MAX_SATURATION_PCT, 100);
  const bri = clampInt(raw.brightnessPct, MIN_BRIGHTNESS_PCT, MAX_BRIGHTNESS_PCT, 100);
  const tint = clampInt(raw.tintStrengthPct, MIN_TINT_STRENGTH_PCT, MAX_TINT_STRENGTH_PCT, 0);
  return hue !== 0 || sat !== 100 || bri !== 100 || tint > 0;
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
  const hueRotateDeg = clampInt(
    raw.hueRotateDeg,
    MIN_HUE_ROTATE_DEG,
    MAX_HUE_ROTATE_DEG,
    0
  );
  const saturationPct = clampInt(
    raw.saturationPct,
    MIN_SATURATION_PCT,
    MAX_SATURATION_PCT,
    100
  );
  const brightnessPct = clampInt(
    raw.brightnessPct,
    MIN_BRIGHTNESS_PCT,
    MAX_BRIGHTNESS_PCT,
    100
  );
  const tintStrengthPct = clampInt(
    raw.tintStrengthPct,
    MIN_TINT_STRENGTH_PCT,
    MAX_TINT_STRENGTH_PCT,
    0
  );
  const tintColor = sanitizeHexColor(raw.tintColor, DEFAULT_TINT_COLOR);

  return {
    invertRgb: Boolean(raw.invertRgb),
    outlineMode,
    outlineColor,
    outlineWidth,
    outlineConnectivity,
    hueRotateDeg,
    saturationPct,
    brightnessPct,
    tintColor,
    tintStrengthPct,
  };
}

/**
 * Strips default optional color adjustment fields when serializing settings JSON
 * so older files and untouched cursors remain compact and backwards compatible.
 */
export function compactPixelEffects(
  raw: PixelEffectSettings
): PixelEffectSettings {
  const norm = normalizePixelEffects(raw);
  const out: PixelEffectSettings = {
    invertRgb: norm.invertRgb,
    outlineMode: norm.outlineMode,
    outlineColor: norm.outlineColor,
    outlineWidth: norm.outlineWidth,
    outlineConnectivity: norm.outlineConnectivity,
  };
  if (norm.hueRotateDeg && norm.hueRotateDeg !== 0) {
    out.hueRotateDeg = norm.hueRotateDeg;
  }
  if (norm.saturationPct !== undefined && norm.saturationPct !== 100) {
    out.saturationPct = norm.saturationPct;
  }
  if (norm.brightnessPct !== undefined && norm.brightnessPct !== 100) {
    out.brightnessPct = norm.brightnessPct;
  }
  if (norm.tintStrengthPct && norm.tintStrengthPct > 0) {
    out.tintColor = norm.tintColor;
    out.tintStrengthPct = norm.tintStrengthPct;
  }
  return out;
}

export function isDefaultPixelEffects(
  raw?: Partial<PixelEffectSettings> | null
): boolean {
  if (!raw) return true;
  return (
    !raw.invertRgb &&
    sanitizeOutlineMode(raw.outlineMode) === "none" &&
    !hasColorAdjustments(raw)
  );
}

export function clonePixelEffects(
  raw?: PixelEffectSettings | null
): PixelEffectSettings | undefined {
  if (!raw || isDefaultPixelEffects(raw)) return undefined;
  return compactPixelEffects(raw);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  return [h / 6, s, l];
}

function hueToChannel(p: number, q: number, t: number): number {
  let wrapped = t;
  if (wrapped < 0) wrapped += 1;
  if (wrapped > 1) wrapped -= 1;
  if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
  if (wrapped < 0.5) return q;
  if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    return [l, l, l];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hueToChannel(p, q, h + 1 / 3),
    hueToChannel(p, q, h),
    hueToChannel(p, q, h - 1 / 3),
  ];
}

/**
 * Applies `invertRgb` first, then color adjustments (hue, saturation,
 * brightness, tint), then `outline` (strictly clipped inside the original
 * canvas bounds) so a user-requested outline color is never shifted.
 *
 * - Never mutates the input frame or its pixel buffer.
 * - Preserves original alpha channel and zeros dirty RGB on alpha === 0 pixels.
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

  // 2. Color adjustments (Hue, Saturation, Brightness, Tint)
  const hueDeg = effects.hueRotateDeg ?? 0;
  const satScale = (effects.saturationPct ?? 100) / 100;
  const briScale = (effects.brightnessPct ?? 100) / 100;
  const tintAmount = (effects.tintStrengthPct ?? 0) / 100;

  if (hueDeg !== 0 || satScale !== 1 || briScale !== 1 || tintAmount > 0) {
    const hueShift = hueDeg / 360;
    const [tr, tg, tb] =
      tintAmount > 0
        ? hexToRgbTuple(effects.tintColor ?? DEFAULT_TINT_COLOR)
        : [0, 0, 0];
    const tintInv = 1 - tintAmount;

    for (let i = 0; i < totalPixels * 4; i += 4) {
      const a = working[i + 3];
      if (a === 0) {
        working[i] = 0;
        working[i + 1] = 0;
        working[i + 2] = 0;
        continue;
      }

      let r = working[i] / 255;
      let g = working[i + 1] / 255;
      let b = working[i + 2] / 255;

      if (hueShift !== 0 || satScale !== 1) {
        const [h, s, l] = rgbToHsl(r, g, b);
        const nextH = (h + hueShift + 1) % 1;
        const nextS = Math.max(0, Math.min(1, s * satScale));
        [r, g, b] = hslToRgb(nextH, nextS, l);
      }

      if (briScale !== 1) {
        r = Math.min(1, Math.max(0, r * briScale));
        g = Math.min(1, Math.max(0, g * briScale));
        b = Math.min(1, Math.max(0, b * briScale));
      }

      let r255 = r * 255;
      let g255 = g * 255;
      let b255 = b * 255;

      if (tintAmount > 0) {
        r255 = r255 * tintInv + tr * tintAmount;
        g255 = g255 * tintInv + tg * tintAmount;
        b255 = b255 * tintInv + tb * tintAmount;
      }

      working[i] = Math.round(r255);
      working[i + 1] = Math.round(g255);
      working[i + 2] = Math.round(b255);
    }
  }

  // 3. Morphological outline clipped strictly inside original canvas bounds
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
