import { describe, expect, it } from "vitest";
import {
  DEFAULT_PIXEL_EFFECTS,
  OUTLINE_DARK_COLOR,
  OUTLINE_LIGHT_COLOR,
  applyPixelEffectsToAnimation,
  applyPixelEffectsToFrame,
  hexToRgbTuple,
  isDefaultPixelEffects,
  normalizePixelEffects,
  sanitizeHexColor,
} from "@/lib/nkx/pixel-effects";
import type { CursorFrame } from "@/lib/nkx/types";

function makeFrame(width: number, height: number): CursorFrame {
  return {
    width,
    height,
    hotspotX: 2,
    hotspotY: 3,
    delayMs: 60,
    rgbaPixels: new Uint8ClampedArray(width * height * 4),
  };
}

function setPixel(
  frame: CursorFrame,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a: number
) {
  const i = (y * frame.width + x) * 4;
  frame.rgbaPixels[i] = r;
  frame.rgbaPixels[i + 1] = g;
  frame.rgbaPixels[i + 2] = b;
  frame.rgbaPixels[i + 3] = a;
}

function getPixel(
  frame: CursorFrame,
  x: number,
  y: number
): [number, number, number, number] {
  const i = (y * frame.width + x) * 4;
  return [
    frame.rgbaPixels[i],
    frame.rgbaPixels[i + 1],
    frame.rgbaPixels[i + 2],
    frame.rgbaPixels[i + 3],
  ];
}

describe("pixel-effects", () => {
  it("normalizes defaults and sanitizes hex colors safely", () => {
    expect(isDefaultPixelEffects(DEFAULT_PIXEL_EFFECTS)).toBe(true);
    expect(sanitizeHexColor(" #abc ", "#ffffff")).toBe("#AABBCC");
    expect(sanitizeHexColor("not-a-color", "#123456")).toBe("#123456");
    expect(hexToRgbTuple("#111318")).toEqual([17, 19, 24]);

    const normalized = normalizePixelEffects({
      outlineMode: "dark",
      outlineWidth: 2,
      outlineConnectivity: 4,
    });
    expect(normalized.outlineMode).toBe("dark");
    expect(normalized.outlineColor).toBe(OUTLINE_DARK_COLOR);
    expect(normalized.outlineWidth).toBe(2);
    expect(normalized.outlineConnectivity).toBe(4);
    expect(isDefaultPixelEffects(normalized)).toBe(false);
  });

  it("inverts RGB while keeping alpha intact and zeroing dirty RGB on transparent pixels", () => {
    const frame = makeFrame(4, 4);
    const originalRef = frame.rgbaPixels;
    setPixel(frame, 1, 1, 10, 100, 200, 255);
    setPixel(frame, 2, 1, 20, 50, 80, 128);
    // Transparent pixel with dirty non-zero RGB
    setPixel(frame, 0, 0, 240, 120, 60, 0);

    const out = applyPixelEffectsToFrame(frame, {
      ...DEFAULT_PIXEL_EFFECTS,
      invertRgb: true,
    });

    expect(out).not.toBe(frame);
    expect(out.rgbaPixels).not.toBe(originalRef);
    expect(getPixel(out, 1, 1)).toEqual([245, 155, 55, 255]);
    expect(getPixel(out, 2, 1)).toEqual([235, 205, 175, 128]);
    expect(getPixel(out, 0, 0)).toEqual([0, 0, 0, 0]);
    // Original buffer untouched
    expect(getPixel(frame, 1, 1)).toEqual([10, 100, 200, 255]);
    expect(getPixel(frame, 0, 0)).toEqual([240, 120, 60, 0]);
  });

  it("runs invertRgb BEFORE outline so a requested light outline stays #FFFFFF", () => {
    const frame = makeFrame(5, 5);
    setPixel(frame, 2, 2, 0, 0, 0, 255);

    const out = applyPixelEffectsToFrame(frame, {
      invertRgb: true,
      outlineMode: "light",
      outlineColor: OUTLINE_LIGHT_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 4,
    });

    // Core pixel inverted from black to white
    expect(getPixel(out, 2, 2)).toEqual([255, 255, 255, 255]);
    // 4-way neighbors receive white outline (NOT inverted to black)
    expect(getPixel(out, 2, 1)).toEqual([255, 255, 255, 255]);
    expect(getPixel(out, 1, 2)).toEqual([255, 255, 255, 255]);
    // Diagonal neighbor remains transparent under 4-way connectivity
    expect(getPixel(out, 1, 1)).toEqual([0, 0, 0, 0]);
  });

  it("supports 8-way connectivity, 2px outline width, and clips strictly inside original bounds", () => {
    const frame = makeFrame(5, 5);
    // Corner pixel at (0,0) ensures clipping is tested at edges
    setPixel(frame, 0, 0, 30, 40, 50, 255);

    const out8 = applyPixelEffectsToFrame(frame, {
      invertRgb: false,
      outlineMode: "custom",
      outlineColor: "#ff0055",
      outlineWidth: 2,
      outlineConnectivity: 8,
    });

    expect(out8.width).toBe(5);
    expect(out8.height).toBe(5);
    expect(out8.hotspotX).toBe(frame.hotspotX);
    expect(out8.hotspotY).toBe(frame.hotspotY);
    // Original opaque pixel untouched (no halo overwrite)
    expect(getPixel(out8, 0, 0)).toEqual([30, 40, 50, 255]);
    // Distance 1 and 2 diagonals filled with outline color
    expect(getPixel(out8, 1, 1)).toEqual([255, 0, 85, 255]);
    expect(getPixel(out8, 2, 2)).toEqual([255, 0, 85, 255]);
    // Distance 3 untouched
    expect(getPixel(out8, 3, 3)).toEqual([0, 0, 0, 0]);
  });

  it("composites foreground semi-transparent pixels over outline without destroying them", () => {
    const frame = makeFrame(5, 5);
    setPixel(frame, 2, 2, 200, 0, 0, 255);
    setPixel(frame, 3, 2, 0, 200, 0, 128);

    const out = applyPixelEffectsToFrame(frame, {
      invertRgb: false,
      outlineMode: "dark",
      outlineColor: OUTLINE_DARK_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 4,
    });

    // Semi-transparent pixel at (3,2) is adjacent to solid (2,2); foreground must composite over dark outline
    const [r, g, b, a] = getPixel(out, 3, 2);
    expect(a).toBe(255);
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });

  it("returns the same animation reference when effects are default (no-op fast path)", () => {
    const anim = {
      sourceFormat: "CUR" as const,
      sizes: [{ nominalSize: 5, frames: [makeFrame(5, 5)] }],
    };
    expect(applyPixelEffectsToAnimation(anim, undefined)).toBe(anim);
    expect(applyPixelEffectsToAnimation(anim, DEFAULT_PIXEL_EFFECTS)).toBe(anim);
  });

  it("rotates hue, adjusts saturation/brightness, and applies tint while keeping outline exact", () => {
    const frame = makeFrame(5, 5);
    // Pure red pixel at center
    setPixel(frame, 2, 2, 255, 0, 0, 255);
    // Transparent dirty pixel
    setPixel(frame, 0, 0, 200, 100, 50, 0);

    // Hue +120 deg shifts red -> green
    const hued = applyPixelEffectsToFrame(frame, {
      ...DEFAULT_PIXEL_EFFECTS,
      hueRotateDeg: 120,
    });
    const [hr, hg, hb, ha] = getPixel(hued, 2, 2);
    expect(hg).toBeGreaterThan(240);
    expect(hr).toBeLessThan(10);
    expect(hb).toBeLessThan(10);
    expect(ha).toBe(255);
    expect(getPixel(hued, 0, 0)).toEqual([0, 0, 0, 0]);

    // Saturation 0% -> grayscale
    const gray = applyPixelEffectsToFrame(frame, {
      ...DEFAULT_PIXEL_EFFECTS,
      saturationPct: 0,
    });
    expect(getPixel(gray, 2, 2)).toEqual([128, 128, 128, 255]);

    // Brightness 50% -> halves channels
    const dark = applyPixelEffectsToFrame(frame, {
      ...DEFAULT_PIXEL_EFFECTS,
      brightnessPct: 50,
    });
    expect(getPixel(dark, 2, 2)).toEqual([128, 0, 0, 255]);

    // Tint 50% blue over pure red + white outline stays pure white
    const tinted = applyPixelEffectsToFrame(frame, {
      invertRgb: false,
      outlineMode: "light",
      outlineColor: OUTLINE_LIGHT_COLOR,
      outlineWidth: 1,
      outlineConnectivity: 4,
      tintColor: "#0000FF",
      tintStrengthPct: 50,
    });
    expect(getPixel(tinted, 2, 2)).toEqual([128, 0, 128, 255]);
    expect(getPixel(tinted, 2, 1)).toEqual([255, 255, 255, 255]);
  });
});
