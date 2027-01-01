import { NkxError } from "./errors";
import type { CursorFrame } from "./types";

export type PngDecoder = (
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number
) => Promise<CursorFrame>;

export interface DecodeIconOptions {
  pngDecoder?: PngDecoder;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPng(data: Uint8Array): boolean {
  if (data.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (data[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
}

function createView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * Default browser-native PNG decoder adapter.
 * Ensures ImageBitmap resources are always closed via try/finally.
 */
export const browserPngDecoder: PngDecoder = async (
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number
): Promise<CursorFrame> => {
  if (typeof createImageBitmap !== "function") {
    throw new NkxError(
      "UNSUPPORTED_FORMAT",
      "PNG-encoded cursor frames require a browser ImageBitmap API or custom pngDecoder adapter"
    );
  }

  const copy = new Uint8Array(data);
  const blob = new Blob([copy], { type: "image/png" });
  const bitmap = await createImageBitmap(blob);

  try {
    const w = bitmap.width;
    const h = bitmap.height;
    let rgba: Uint8ClampedArray;

    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new NkxError(
          "INTERNAL_ERROR",
          "Unable to initialize OffscreenCanvas 2D context for PNG frame decoding"
        );
      }
      ctx.drawImage(bitmap, 0, 0);
      rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
    } else if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new NkxError(
          "INTERNAL_ERROR",
          "Unable to initialize canvas 2D context for PNG frame decoding"
        );
      }
      ctx.drawImage(bitmap, 0, 0);
      rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
    } else {
      throw new NkxError(
        "UNSUPPORTED_FORMAT",
        "No 2D canvas implementation available for PNG frame decoding"
      );
    }

    return {
      width: w,
      height: h,
      hotspotX,
      hotspotY,
      delayMs: 0,
      rgbaPixels: rgba,
    };
  } finally {
    bitmap.close();
  }
};

function getAndMaskAlpha(
  andMask: Uint8Array | null,
  w: number,
  h: number,
  x: number,
  y: number,
  isTopDown: boolean
): number {
  if (!andMask || andMask.length === 0) return 255;
  const andRowBytes = Math.ceil(w / 32) * 4;
  const maskY = isTopDown ? y : h - 1 - y;
  const byteIdx = maskY * andRowBytes + Math.floor(x / 8);
  if (byteIdx >= andMask.length) return 255;
  const bit = (andMask[byteIdx] >> (7 - (x % 8))) & 1;
  return bit ? 0 : 255;
}

function decodeBmp32(
  pixelData: Uint8Array,
  w: number,
  h: number,
  andMask: Uint8Array | null,
  isTopDown: boolean
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = w * 4;
  let hasAnyNonZeroAlpha = false;

  for (let y = 0; y < h; y++) {
    const srcRow = (isTopDown ? y : h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      const b = pixelData[si];
      const g = pixelData[si + 1];
      const r = pixelData[si + 2];
      const a = pixelData[si + 3];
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
        rgba[dstRow + x * 4 + 3] = getAndMaskAlpha(andMask, w, h, x, y, isTopDown);
      }
    }
  }

  return rgba;
}

function decodeBmp24(
  pixelData: Uint8Array,
  w: number,
  h: number,
  andMask: Uint8Array | null,
  isTopDown: boolean
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = Math.ceil((w * 3) / 4) * 4;

  for (let y = 0; y < h; y++) {
    const srcRow = (isTopDown ? y : h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      const si = srcRow + x * 3;
      const di = dstRow + x * 4;
      rgba[di] = pixelData[si + 2];
      rgba[di + 1] = pixelData[si + 1];
      rgba[di + 2] = pixelData[si];
      rgba[di + 3] = getAndMaskAlpha(andMask, w, h, x, y, isTopDown);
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
  andMask: Uint8Array | null,
  isTopDown: boolean
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rowBytes = Math.ceil((w * bitCount) / 32) * 4;

  for (let y = 0; y < h; y++) {
    const srcRow = (isTopDown ? y : h - 1 - y) * rowBytes;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      let idx = 0;
      if (bitCount === 8) {
        idx = pixelData[srcRow + x];
      } else if (bitCount === 4) {
        const byte = pixelData[srcRow + Math.floor(x / 2)];
        idx = x % 2 === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
      } else if (bitCount === 1) {
        const byte = pixelData[srcRow + Math.floor(x / 8)];
        idx = (byte >> (7 - (x % 8))) & 0x01;
      }

      const di = dstRow + x * 4;
      if (idx < paletteCount && idx * 4 + 2 < palette.length) {
        rgba[di] = palette[idx * 4 + 2];
        rgba[di + 1] = palette[idx * 4 + 1];
        rgba[di + 2] = palette[idx * 4];
      }
      rgba[di + 3] = getAndMaskAlpha(andMask, w, h, x, y, isTopDown);
    }
  }
  return rgba;
}

async function decodeSingleImage(
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number,
  expectedWidth: number,
  expectedHeight: number,
  pngDecoder: PngDecoder
): Promise<CursorFrame> {
  if (isPng(data)) {
    return pngDecoder(data, hotspotX, hotspotY);
  }

  if (data.length < 40) {
    throw new NkxError("INVALID_ICON_DATA", "BMP DIB header too small");
  }

  const view = createView(data);
  const headerSize = view.getUint32(0, true);
  if (headerSize < 40 || headerSize > data.length) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      `Invalid BMP DIB header size (${headerSize})`
    );
  }

  const rawWidth = view.getInt32(4, true);
  const rawHeight = view.getInt32(8, true);
  const bitCount = view.getUint16(14, true);
  const compression = view.getUint32(16, true);
  const colorsUsed = view.getUint32(32, true);

  // BI_RGB (0) is standard for ICO/CUR BMP payloads.
  if (compression !== 0) {
    throw new NkxError(
      "UNSUPPORTED_FORMAT",
      `Unsupported BMP compression mode: ${compression}`
    );
  }

  const isTopDown = rawHeight < 0;
  const w = Math.abs(rawWidth) || expectedWidth;
  // ICO/CUR BMP height is doubled (XOR mask + AND mask)
  const h = Math.floor(Math.abs(rawHeight) / 2) || expectedHeight;

  if (w <= 0 || h <= 0 || w > 1024 || h > 1024) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      `Invalid BMP dimensions (${w}x${h})`
    );
  }

  let paletteCount = 0;
  let paletteSize = 0;
  if (bitCount === 1 || bitCount === 4 || bitCount === 8) {
    const maxPalette = 1 << bitCount;
    paletteCount =
      colorsUsed > 0 ? Math.min(colorsUsed, maxPalette) : maxPalette;
    paletteSize = paletteCount * 4;
    if (headerSize + paletteSize > data.length) {
      throw new NkxError(
        "INVALID_ICON_DATA",
        "BMP color palette truncated"
      );
    }
  }

  const palette = data.subarray(headerSize, headerSize + paletteSize);
  const pixelData = data.subarray(headerSize + paletteSize);
  const andRowBytes = Math.ceil(w / 32) * 4;
  const andSize = andRowBytes * h;

  let rgba: Uint8ClampedArray;

  if (bitCount === 32) {
    const xorSize = w * h * 4;
    if (pixelData.length < xorSize) {
      throw new NkxError(
        "INVALID_ICON_DATA",
        `32-bit BMP pixel data truncated (expected ${xorSize}, got ${pixelData.length})`
      );
    }
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmp32(pixelData, w, h, andMask, isTopDown);
  } else if (bitCount === 24) {
    const xorRowBytes = Math.ceil((w * 3) / 4) * 4;
    const xorSize = xorRowBytes * h;
    if (pixelData.length < xorSize) {
      throw new NkxError(
        "INVALID_ICON_DATA",
        `24-bit BMP pixel data truncated (expected ${xorSize}, got ${pixelData.length})`
      );
    }
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmp24(pixelData, w, h, andMask, isTopDown);
  } else if (bitCount === 8 || bitCount === 4 || bitCount === 1) {
    const xorRowBytes = Math.ceil((w * bitCount) / 32) * 4;
    const xorSize = xorRowBytes * h;
    if (pixelData.length < xorSize) {
      throw new NkxError(
        "INVALID_ICON_DATA",
        `${bitCount}-bit BMP pixel data truncated (expected ${xorSize}, got ${pixelData.length})`
      );
    }
    const andMask =
      pixelData.length >= xorSize + andSize
        ? pixelData.subarray(xorSize, xorSize + andSize)
        : null;
    rgba = decodeBmpIndexed(
      palette,
      paletteCount,
      pixelData,
      w,
      h,
      bitCount,
      andMask,
      isTopDown
    );
  } else {
    throw new NkxError(
      "UNSUPPORTED_FORMAT",
      `Unsupported BMP bit depth: ${bitCount}`
    );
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
 * Supports injectable pngDecoder for Node.js unit testing.
 */
export async function decodeIconData(
  data: Uint8Array,
  options: DecodeIconOptions = {}
): Promise<CursorFrame[]> {
  if (data.length < 6) {
    throw new NkxError("INVALID_ICON_DATA", "Data too small for ICO/CUR header");
  }

  const view = createView(data);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true); // 1 = ICO, 2 = CUR
  const count = view.getUint16(4, true);

  if (reserved !== 0 || (type !== 1 && type !== 2)) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      `Invalid ICO/CUR header (reserved=${reserved}, type=${type})`
    );
  }

  const MAX_TOTAL_ICON_DECODED_BYTES = 64 * 1024 * 1024; // 64 MB
  const isCur = type === 2;
  const pngDecoder = options.pngDecoder ?? browserPngDecoder;
  const frames: CursorFrame[] = [];
  let totalDecodedBytes = 0;
  let lastError: Error | null = null;

  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    if (entryOffset + 16 > data.length) break;

    const entryWidthByte = data[entryOffset];
    const entryHeightByte = data[entryOffset + 1];
    // Per ICO/CUR specification, 0 denotes 256px
    const expectedWidth = entryWidthByte === 0 ? 256 : entryWidthByte;
    const expectedHeight = entryHeightByte === 0 ? 256 : entryHeightByte;

    const hotspotX = isCur ? view.getUint16(entryOffset + 4, true) : 0;
    const hotspotY = isCur ? view.getUint16(entryOffset + 6, true) : 0;
    const bytesInRes = view.getUint32(entryOffset + 8, true);
    const imageOffset = view.getUint32(entryOffset + 12, true);

    if (imageOffset + bytesInRes > data.length || bytesInRes === 0) {
      continue;
    }

    const imageData = data.subarray(imageOffset, imageOffset + bytesInRes);
    try {
      const frame = await decodeSingleImage(
        imageData,
        hotspotX,
        hotspotY,
        expectedWidth,
        expectedHeight,
        pngDecoder
      );
      totalDecodedBytes += frame.rgbaPixels.byteLength;
      if (totalDecodedBytes > MAX_TOTAL_ICON_DECODED_BYTES) {
        throw new NkxError(
          "INVALID_ICON_DATA",
          "ICO/CUR decoded pixel data exceeds the 64 MB safety limit"
        );
      }
      frames.push(frame);
    } catch (err) {
      if (
        err instanceof NkxError &&
        err.code === "INVALID_ICON_DATA" &&
        err.message.includes("safety limit")
      ) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  if (frames.length === 0) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      lastError
        ? `No decodable frames found in ICO/CUR (${lastError.message})`
        : "No decodable frames found in ICO/CUR"
    );
  }

  return frames;
}
