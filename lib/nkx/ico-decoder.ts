import type { CursorFrame } from "./types";

function readU16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readI32LE(bytes: Uint8Array, offset: number): number {
  return readU32LE(bytes, offset) | 0;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPng(data: Uint8Array): boolean {
  if (data.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (data[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
}

async function decodePngFrame(
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number
): Promise<CursorFrame> {
  const buffer = data.slice().buffer as ArrayBuffer;
  const blob = new Blob([buffer], { type: "image/png" });
  const bitmap = await createImageBitmap(blob);
  const w = bitmap.width;
  const h = bitmap.height;

  let rgba: Uint8ClampedArray;
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to initialize 2D context for PNG frame decoding");
    ctx.drawImage(bitmap, 0, 0);
    rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to initialize 2D context for PNG frame decoding");
    ctx.drawImage(bitmap, 0, 0);
    rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
  }
  bitmap.close();

  return {
    width: w,
    height: h,
    hotspotX,
    hotspotY,
    delayMs: 0,
    rgbaPixels: rgba,
  };
}

function getAndMaskAlpha(
  andMask: Uint8Array | null,
  w: number,
  h: number,
  x: number,
  y: number
): number {
  if (!andMask || andMask.length === 0) return 255;
  const andRowBytes = Math.ceil(w / 32) * 4;
  const maskY = h - 1 - y;
  const byteIdx = maskY * andRowBytes + Math.floor(x / 8);
  if (byteIdx >= andMask.length) return 255;
  const bit = (andMask[byteIdx] >> (7 - (x % 8))) & 1;
  return bit ? 0 : 255;
}

function decodeBmp32(
  pixelData: Uint8Array,
  w: number,
  h: number,
  andMask: Uint8Array | null
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = w * 4;
  let hasAnyNonZeroAlpha = false;

  for (let y = 0; y < h; y++) {
    const srcRow = (h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      const b = pixelData[si] ?? 0;
      const g = pixelData[si + 1] ?? 0;
      const r = pixelData[si + 2] ?? 0;
      const a = pixelData[si + 3] ?? 0;
      if (a > 0) hasAnyNonZeroAlpha = true;
      rgba[di] = r;
      rgba[di + 1] = g;
      rgba[di + 2] = b;
      rgba[di + 3] = a;
    }
  }

  // Fallback for legacy 32-bit BMP cursors whose alpha channel is all 0 and rely on AND mask
  if (!hasAnyNonZeroAlpha && andMask && andMask.length > 0) {
    for (let y = 0; y < h; y++) {
      const dstRow = y * w * 4;
      for (let x = 0; x < w; x++) {
        rgba[dstRow + x * 4 + 3] = getAndMaskAlpha(andMask, w, h, x, y);
      }
    }
  }

  return rgba;
}

function decodeBmp24(
  pixelData: Uint8Array,
  w: number,
  h: number,
  andMask: Uint8Array | null
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = Math.ceil((w * 3) / 4) * 4;

  for (let y = 0; y < h; y++) {
    const srcRow = (h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      const si = srcRow + x * 3;
      const di = dstRow + x * 4;
      rgba[di] = pixelData[si + 2] ?? 0;
      rgba[di + 1] = pixelData[si + 1] ?? 0;
      rgba[di + 2] = pixelData[si] ?? 0;
      rgba[di + 3] = getAndMaskAlpha(andMask, w, h, x, y);
    }
  }
  return rgba;
}

function decodeBmpIndexed(
  palette: Uint8Array,
  paletteCount: number,
  pixelData: Uint8Array,
  w: number,
  h: number,
  bitCount: number,
  andMask: Uint8Array | null
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = Math.ceil((w * bitCount) / 32) * 4;

  for (let y = 0; y < h; y++) {
    const srcRow = (h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      let idx = 0;
      if (bitCount === 8) {
        idx = pixelData[srcRow + x] ?? 0;
      } else if (bitCount === 4) {
        const byte = pixelData[srcRow + Math.floor(x / 2)] ?? 0;
        idx = x % 2 === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
      } else if (bitCount === 1) {
        const byte = pixelData[srcRow + Math.floor(x / 8)] ?? 0;
        idx = (byte >> (7 - (x % 8))) & 0x01;
      }

      const di = dstRow + x * 4;
      if (idx < paletteCount && idx * 4 + 2 < palette.length) {
        rgba[di] = palette[idx * 4 + 2];
        rgba[di + 1] = palette[idx * 4 + 1];
        rgba[di + 2] = palette[idx * 4];
      }
      rgba[di + 3] = getAndMaskAlpha(andMask, w, h, x, y);
    }
  }
  return rgba;
}

async function decodeSingleImage(
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number
): Promise<CursorFrame> {
  if (isPng(data)) {
    return decodePngFrame(data, hotspotX, hotspotY);
  }

  if (data.length < 40) {
    throw new Error("BMP DIB header too small");
  }

  const headerSize = readU32LE(data, 0);
  const width = readI32LE(data, 4);
  const rawHeight = readI32LE(data, 8);
  const bitCount = readU16LE(data, 14);
  const colorsUsed = readU32LE(data, 32);

  const w = Math.abs(width);
  // ICO/CUR BMP height is doubled (XOR mask + AND mask)
  const h = Math.floor(Math.abs(rawHeight) / 2);

  if (w === 0 || h === 0 || w > 1024 || h > 1024) {
    throw new Error(`Invalid BMP dimensions (${w}x${h})`);
  }

  const dibOffset = Math.max(40, headerSize);
  let paletteCount = 0;
  let paletteSize = 0;
  if (bitCount <= 8) {
    paletteCount = colorsUsed > 0 ? colorsUsed : 1 << bitCount;
    paletteSize = paletteCount * 4;
  }

  const palette = data.subarray(dibOffset, dibOffset + paletteSize);
  const pixelOffset = dibOffset + paletteSize;
  const pixelData = data.subarray(pixelOffset);

  const andRowBytes = Math.ceil(w / 32) * 4;
  const andSize = andRowBytes * h;

  let rgba: Uint8ClampedArray;

  if (bitCount === 32) {
    const xorSize = w * h * 4;
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmp32(pixelData, w, h, andMask);
  } else if (bitCount === 24) {
    const xorRowBytes = Math.ceil((w * 3) / 4) * 4;
    const xorSize = xorRowBytes * h;
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmp24(pixelData, w, h, andMask);
  } else if (bitCount === 8 || bitCount === 4 || bitCount === 1) {
    const xorRowBytes = Math.ceil((w * bitCount) / 32) * 4;
    const xorSize = xorRowBytes * h;
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmpIndexed(palette, paletteCount, pixelData, w, h, bitCount, andMask);
  } else {
    throw new Error(`Unsupported BMP bit depth: ${bitCount}`);
  }

  return {
    width: w,
    height: h,
    hotspotX,
    hotspotY,
    delayMs: 0,
    rgbaPixels: rgba,
  };
}

/**
 * Decodes an ICO or CUR binary blob into one or more CursorFrames.
 * Matches src/ani/ico_decoder.cpp, with added browser-native PNG & 1/4-bit BMP support.
 */
export async function decodeIconData(data: Uint8Array): Promise<CursorFrame[]> {
  if (data.length < 6) {
    throw new Error("Data too small for ICO/CUR header");
  }

  const reserved = readU16LE(data, 0);
  const type = readU16LE(data, 2); // 1 = ICO, 2 = CUR
  const count = readU16LE(data, 4);

  if (reserved !== 0 || (type !== 1 && type !== 2)) {
    throw new Error(`Invalid ICO/CUR header (reserved=${reserved}, type=${type})`);
  }

  const isCur = type === 2;
  const frames: CursorFrame[] = [];
  let lastError: Error | null = null;

  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    if (entryOffset + 16 > data.length) break;

    const hotspotX = isCur ? readU16LE(data, entryOffset + 4) : 0;
    const hotspotY = isCur ? readU16LE(data, entryOffset + 6) : 0;
    const bytesInRes = readU32LE(data, entryOffset + 8);
    const imageOffset = readU32LE(data, entryOffset + 12);

    if (imageOffset + bytesInRes > data.length || bytesInRes === 0) {
      continue;
    }

    const imageData = data.subarray(imageOffset, imageOffset + bytesInRes);
    try {
      const frame = await decodeSingleImage(imageData, hotspotX, hotspotY);
      frames.push(frame);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  if (frames.length === 0) {
    throw new Error(
      lastError
        ? `No decodable frames found in ICO/CUR (${lastError.message})`
        : "No decodable frames found in ICO/CUR"
    );
  }

  return frames;
}
