import type { CursorFrame } from "./types";

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function pixelsEqual(
  buf: Uint8ClampedArray,
  idxA: number,
  idxB: number
): boolean {
  const aAlpha = buf[idxA + 3];
  const bAlpha = buf[idxB + 3];
  if (aAlpha === 0 && bAlpha === 0) return true;
  return (
    aAlpha === bAlpha &&
    buf[idxA] === buf[idxB] &&
    buf[idxA + 1] === buf[idxB + 1] &&
    buf[idxA + 2] === buf[idxB + 2]
  );
}

function writePixel(
  dst: Uint8ClampedArray,
  dstIdx: number,
  src: Uint8ClampedArray,
  srcIdx: number
): void {
  if (src[srcIdx + 3] === 0) {
    dst[dstIdx] = 0;
    dst[dstIdx + 1] = 0;
    dst[dstIdx + 2] = 0;
    dst[dstIdx + 3] = 0;
    return;
  }
  dst[dstIdx] = src[srcIdx];
  dst[dstIdx + 1] = src[srcIdx + 1];
  dst[dstIdx + 2] = src[srcIdx + 2];
  dst[dstIdx + 3] = src[srcIdx + 3];
}

/**
 * Pads a non-square frame transparently to a square canvas using deterministic
 * integer offsets and shifts the hotspot accordingly.
 */
export function padFrameToSquare(frame: CursorFrame): CursorFrame {
  const w = frame.width;
  const h = frame.height;
  if (w <= 0 || h <= 0) {
    return {
      width: w,
      height: h,
      hotspotX: frame.hotspotX,
      hotspotY: frame.hotspotY,
      delayMs: frame.delayMs,
      rgbaPixels: new Uint8ClampedArray(frame.rgbaPixels),
    };
  }

  if (w === h) {
    return {
      width: w,
      height: h,
      hotspotX: clamp(Math.round(frame.hotspotX), 0, Math.max(0, w - 1)),
      hotspotY: clamp(Math.round(frame.hotspotY), 0, Math.max(0, h - 1)),
      delayMs: frame.delayMs,
      rgbaPixels: new Uint8ClampedArray(frame.rgbaPixels),
    };
  }

  const side = Math.max(w, h);
  const offsetX = Math.floor((side - w) / 2);
  const offsetY = Math.floor((side - h) / 2);
  const out = new Uint8ClampedArray(side * side * 4);
  const src = frame.rgbaPixels;
  const rowBytes = w * 4;

  for (let y = 0; y < h; y++) {
    const srcStart = y * rowBytes;
    const dstStart = ((y + offsetY) * side + offsetX) * 4;
    out.set(src.subarray(srcStart, srcStart + rowBytes), dstStart);
  }

  return {
    width: side,
    height: side,
    hotspotX: clamp(Math.round(frame.hotspotX + offsetX), 0, side - 1),
    hotspotY: clamp(Math.round(frame.hotspotY + offsetY), 0, side - 1),
    delayMs: frame.delayMs,
    rgbaPixels: out,
  };
}

/**
 * Pure TypeScript EPX / AdvMAME2x (Scale2x) pixel-art 2× upscaler.
 * Doubles width, height, and hotspot coordinates while keeping edges sharp and
 * treating any fully transparent pixels (alpha === 0) as equal.
 */
export function scale2x(frame: CursorFrame): CursorFrame {
  const sw = frame.width;
  const sh = frame.height;
  if (sw <= 0 || sh <= 0) {
    return {
      width: sw,
      height: sh,
      hotspotX: frame.hotspotX,
      hotspotY: frame.hotspotY,
      delayMs: frame.delayMs,
      rgbaPixels: new Uint8ClampedArray(frame.rgbaPixels),
    };
  }

  const dw = sw * 2;
  const dh = sh * 2;
  const src = frame.rgbaPixels;
  const out = new Uint8ClampedArray(dw * dh * 4);

  for (let y = 0; y < sh; y++) {
    const yUp = y > 0 ? y - 1 : 0;
    const yDown = y < sh - 1 ? y + 1 : sh - 1;
    const dstRow0 = y * 2 * dw;
    const dstRow1 = dstRow0 + dw;

    for (let x = 0; x < sw; x++) {
      const xLeft = x > 0 ? x - 1 : 0;
      const xRight = x < sw - 1 ? x + 1 : sw - 1;

      const idxP = (y * sw + x) * 4;
      const idxA = (yUp * sw + x) * 4; // top
      const idxB = (y * sw + xRight) * 4; // right
      const idxC = (y * sw + xLeft) * 4; // left
      const idxD = (yDown * sw + x) * 4; // bottom

      let p1 = idxP;
      let p2 = idxP;
      let p3 = idxP;
      let p4 = idxP;

      if (!pixelsEqual(src, idxA, idxD) && !pixelsEqual(src, idxC, idxB)) {
        if (pixelsEqual(src, idxC, idxA)) p1 = idxC;
        if (pixelsEqual(src, idxA, idxB)) p2 = idxB;
        if (pixelsEqual(src, idxC, idxD)) p3 = idxC;
        if (pixelsEqual(src, idxD, idxB)) p4 = idxB;
      }

      const d0 = (dstRow0 + x * 2) * 4;
      const d1 = d0 + 4;
      const d2 = (dstRow1 + x * 2) * 4;
      const d3 = d2 + 4;

      writePixel(out, d0, src, p1);
      writePixel(out, d1, src, p2);
      writePixel(out, d2, src, p3);
      writePixel(out, d3, src, p4);
    }
  }

  return {
    width: dw,
    height: dh,
    hotspotX: clamp(Math.round(frame.hotspotX * 2), 0, Math.max(0, dw - 1)),
    hotspotY: clamp(Math.round(frame.hotspotY * 2), 0, Math.max(0, dh - 1)),
    delayMs: frame.delayMs,
    rgbaPixels: out,
  };
}

/**
 * Mirrors a frame horizontally (for left-handed cursors) and recalculates
 * hotspotX = width - 1 - hotspotX clamped within frame bounds.
 */
export function mirrorFrameHorizontal(frame: CursorFrame): CursorFrame {
  const w = frame.width;
  const h = frame.height;
  if (w <= 0 || h <= 0) {
    return {
      width: w,
      height: h,
      hotspotX: 0,
      hotspotY: 0,
      delayMs: frame.delayMs,
      rgbaPixels: new Uint8ClampedArray(frame.rgbaPixels),
    };
  }

  const src = frame.rgbaPixels;
  const out = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    const rowStart = y * w;
    for (let x = 0; x < w; x++) {
      const si = (rowStart + x) * 4;
      const di = (rowStart + (w - 1 - x)) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = src[si + 3];
    }
  }

  return {
    width: w,
    height: h,
    hotspotX: clamp(w - 1 - Math.round(frame.hotspotX), 0, w - 1),
    hotspotY: clamp(Math.round(frame.hotspotY), 0, h - 1),
    delayMs: frame.delayMs,
    rgbaPixels: out,
  };
}

/**
 * Maps an XCursor role name for left-handed mirrored export.
 * Only diagonal resize cursors swap roles so desktop environments still apply
 * left-handed pointers across every standard role name.
 */
export function mapRoleForHandedness(
  role: string,
  mirrorLeftHanded: boolean
): string {
  if (!mirrorLeftHanded) return role;
  if (role === "fd_double_arrow") return "bd_double_arrow";
  if (role === "bd_double_arrow") return "fd_double_arrow";
  return role;
}
