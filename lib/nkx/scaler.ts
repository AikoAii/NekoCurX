import type { CursorAnimation, CursorFrame, CursorSize, ScaleAlgorithm } from "./types";

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clampByte(v: number): number {
  return clamp(Math.round(v), 0, 255);
}

function samplePremul(
  img: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number
): [number, number, number, number] {
  const cx = clamp(x, 0, w - 1);
  const cy = clamp(y, 0, h - 1);
  const idx = (cy * w + cx) * 4;
  const a = img[idx + 3];
  if (a === 0) return [0, 0, 0, 0];
  if (a === 255) return [img[idx], img[idx + 1], img[idx + 2], 255];
  const alphaNorm = a / 255;
  return [
    img[idx] * alphaNorm,
    img[idx + 1] * alphaNorm,
    img[idx + 2] * alphaNorm,
    a,
  ];
}

function unpremultiplyToOutput(
  out: Uint8ClampedArray,
  outIdx: number,
  pr: number,
  pg: number,
  pb: number,
  a: number
): void {
  const clampedA = clamp(a, 0, 255);
  const outA = clampByte(clampedA);
  if (outA === 0) {
    out[outIdx] = 0;
    out[outIdx + 1] = 0;
    out[outIdx + 2] = 0;
    out[outIdx + 3] = 0;
    return;
  }
  const alphaNorm = clampedA / 255;
  out[outIdx] = clampByte(clamp(pr, 0, clampedA) / alphaNorm);
  out[outIdx + 1] = clampByte(clamp(pg, 0, clampedA) / alphaNorm);
  out[outIdx + 2] = clampByte(clamp(pb, 0, clampedA) / alphaNorm);
  out[outIdx + 3] = outA;
}

/** Catmull-Rom cubic interpolation kernel (a = -0.5). */
function cubicWeight(distance: number): number {
  const t = Math.abs(distance);
  if (t >= 2) return 0;
  if (t <= 1) {
    return 1.5 * t * t * t - 2.5 * t * t + 1;
  }
  return -0.5 * t * t * t + 2.5 * t * t - 4 * t + 2;
}

/**
 * Scales a CursorFrame to targetSize x targetSize using the requested algorithm.
 * - `nearest`: crisp pixel-art sampling preserving original RGBA values.
 * - `bilinear`: premultiplied-alpha linear filtering (no dark transparent edge halos).
 * - `bicubic`: premultiplied-alpha Catmull-Rom filtering with overshoot clamping.
 */
export function scaleFrame(
  src: CursorFrame,
  targetSize: number,
  algorithm: ScaleAlgorithm = "bilinear"
): CursorFrame {
  const safeTarget = Math.max(1, Math.round(targetSize));
  const scaleX = safeTarget / src.width;
  const scaleY = safeTarget / src.height;
  const hotspotX = clamp(
    Math.round(src.hotspotX * scaleX),
    0,
    Math.max(0, safeTarget - 1)
  );
  const hotspotY = clamp(
    Math.round(src.hotspotY * scaleY),
    0,
    Math.max(0, safeTarget - 1)
  );

  if (src.width === safeTarget && src.height === safeTarget) {
    return {
      width: safeTarget,
      height: safeTarget,
      hotspotX,
      hotspotY,
      delayMs: src.delayMs,
      rgbaPixels: new Uint8ClampedArray(src.rgbaPixels),
    };
  }

  const rgbaPixels = new Uint8ClampedArray(safeTarget * safeTarget * 4);
  const srcBuf = src.rgbaPixels;
  const sw = src.width;
  const sh = src.height;

  if (algorithm === "nearest") {
    for (let y = 0; y < safeTarget; y++) {
      const sy = clamp(Math.floor((y + 0.5) / scaleY), 0, sh - 1);
      for (let x = 0; x < safeTarget; x++) {
        const sx = clamp(Math.floor((x + 0.5) / scaleX), 0, sw - 1);
        const si = (sy * sw + sx) * 4;
        const di = (y * safeTarget + x) * 4;
        rgbaPixels[di] = srcBuf[si];
        rgbaPixels[di + 1] = srcBuf[si + 1];
        rgbaPixels[di + 2] = srcBuf[si + 2];
        rgbaPixels[di + 3] = srcBuf[si + 3];
      }
    }
  } else if (algorithm === "bicubic") {
    for (let y = 0; y < safeTarget; y++) {
      const gy = (y + 0.5) / scaleY - 0.5;
      const gyi = Math.floor(gy);
      const wy = [
        cubicWeight(gy - (gyi - 1)),
        cubicWeight(gy - gyi),
        cubicWeight(gy - (gyi + 1)),
        cubicWeight(gy - (gyi + 2)),
      ];

      for (let x = 0; x < safeTarget; x++) {
        const gx = (x + 0.5) / scaleX - 0.5;
        const gxi = Math.floor(gx);
        const wx = [
          cubicWeight(gx - (gxi - 1)),
          cubicWeight(gx - gxi),
          cubicWeight(gx - (gxi + 1)),
          cubicWeight(gx - (gxi + 2)),
        ];

        let pr = 0;
        let pg = 0;
        let pb = 0;
        let a = 0;

        for (let dy = -1; dy <= 2; dy++) {
          const rowWeight = wy[dy + 1];
          for (let dx = -1; dx <= 2; dx++) {
            const w = rowWeight * wx[dx + 1];
            const px = samplePremul(srcBuf, sw, sh, gxi + dx, gyi + dy);
            pr += px[0] * w;
            pg += px[1] * w;
            pb += px[2] * w;
            a += px[3] * w;
          }
        }

        unpremultiplyToOutput(
          rgbaPixels,
          (y * safeTarget + x) * 4,
          pr,
          pg,
          pb,
          a
        );
      }
    }
  } else {
    // bilinear (premultiplied alpha)
    for (let y = 0; y < safeTarget; y++) {
      const gy = clamp((y + 0.5) / scaleY - 0.5, 0, Math.max(0, sh - 1));
      const gyi = Math.floor(gy);
      const ty = gy - gyi;
      const ity = 1 - ty;

      for (let x = 0; x < safeTarget; x++) {
        const gx = clamp((x + 0.5) / scaleX - 0.5, 0, Math.max(0, sw - 1));
        const gxi = Math.floor(gx);
        const tx = gx - gxi;
        const itx = 1 - tx;

        const c00 = samplePremul(srcBuf, sw, sh, gxi, gyi);
        const c10 = samplePremul(srcBuf, sw, sh, gxi + 1, gyi);
        const c01 = samplePremul(srcBuf, sw, sh, gxi, gyi + 1);
        const c11 = samplePremul(srcBuf, sw, sh, gxi + 1, gyi + 1);

        const w00 = itx * ity;
        const w10 = tx * ity;
        const w01 = itx * ty;
        const w11 = tx * ty;

        const pr = c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11;
        const pg = c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11;
        const pb = c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11;
        const a = c00[3] * w00 + c10[3] * w10 + c01[3] * w01 + c11[3] * w11;

        unpremultiplyToOutput(
          rgbaPixels,
          (y * safeTarget + x) * 4,
          pr,
          pg,
          pb,
          a
        );
      }
    }
  }

  return {
    width: safeTarget,
    height: safeTarget,
    hotspotX,
    hotspotY,
    delayMs: src.delayMs,
    rgbaPixels,
  };
}

/**
 * Returns a normalized copy of a CursorAnimation.
 * When linuxFriendly is true, synthesizes missing standard XCursor sizes
 * (32, 48, 64) by downscaling from the largest available size.
 */
export function normalizeCursorAnimation(
  animation: CursorAnimation,
  linuxFriendly: boolean,
  algorithm: ScaleAlgorithm = "bilinear"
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
        frames: bestSource.frames.map((frame) => scaleFrame(frame, ds, algorithm)),
      });
    }
  }

  sizes.sort((a, b) => a.nominalSize - b.nominalSize);
  return { ...animation, sizes };
}
